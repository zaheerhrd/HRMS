import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
import { Location } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { SharedStandardsBanner } from './SharedStandardsBanner.tsx';
import {
  GeoCityOption,
  GeoProvinceOption,
  getCityOptions,
  getCountryOptions,
  getProvinceOptions,
  resolveLocationOnCityChange,
  resolveLocationOnCountryChange,
  resolveLocationOnProvinceChange,
} from '../../utils/geoCascade.ts';

export const LocationMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<Location | null>(null);

  const [geoProvinces, setGeoProvinces] = useState<GeoProvinceOption[]>([]);
  const [geoCities, setGeoCities] = useState<GeoCityOption[]>([]);
  const [geoLoading, setGeoLoading] = useState(false);

  const fetchGeographyMasters = useCallback(async () => {
    try {
      setGeoLoading(true);
      const res = await authFetch('/api/demographics/lookups');
      if (res.ok) {
        const data = await res.json();
        setGeoProvinces(Array.isArray(data.provinces) ? data.provinces : []);
        setGeoCities(Array.isArray(data.cities) ? data.cities : []);
        return;
      }
      const [provRes, cityRes] = await Promise.all([
        authFetch('/api/provinces'),
        authFetch('/api/cities'),
      ]);
      if (provRes.ok) setGeoProvinces(await provRes.json());
      if (cityRes.ok) setGeoCities(await cityRes.json());
    } catch (err) {
      console.error('Failed to load geography masters:', err);
    } finally {
      setGeoLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    fetchGeographyMasters();
  }, [fetchGeographyMasters]);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    location: Location | null;
    targetStatus: 'ACTIVE' | 'INACTIVE';
  }>({ isOpen: false, location: null, targetStatus: 'INACTIVE' });

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    locationCode: '',
    locationName: '',
    locationType: 'Branch' as Location['locationType'],
    address: '',
    city: '',
    province: '',
    country: 'Pakistan',
    phone: '',
    email: '',
    status: 'ACTIVE' as Location['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const countryOptions = useMemo(
    () => getCountryOptions(geoProvinces, geoCities, formData.country),
    [geoProvinces, geoCities, formData.country]
  );

  const provinceOptions = useMemo(
    () => getProvinceOptions(geoProvinces, formData.country, formData.province),
    [geoProvinces, formData.country, formData.province]
  );

  const cityOptions = useMemo(
    () => getCityOptions(geoCities, geoProvinces, formData.country, formData.province, formData.city),
    [geoCities, geoProvinces, formData.country, formData.province, formData.city]
  );

  const fetchLocations = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/locations?companyId=${selectedCompanyId}`
        : '/api/locations';
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setLocations(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLocations();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const resetForm = () => {
    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      locationCode: '',
      locationName: '',
      locationType: 'Branch',
      address: '',
      city: '',
      province: '',
      country: 'Pakistan',
      phone: '',
      email: '',
      status: 'ACTIVE',
      effectiveFrom: new Date().toISOString().split('T')[0],
      effectiveTo: '',
    });
    setFormError('');
  };

  const handleAddNew = () => {
    resetForm();
    setSelectedRecord(null);
    setModalMode('create');
    fetchGeographyMasters();
    setIsModalOpen(true);
  };

  const handleEdit = (loc: Location) => {
    resetForm();
    setSelectedRecord(loc);
    setFormData({
      companyId: loc.companyId || '',
      locationCode: loc.locationCode,
      locationName: loc.locationName,
      locationType: loc.locationType,
      address: loc.address,
      city: loc.city,
      province: loc.province,
      country: loc.country,
      phone: loc.phone || '',
      email: loc.email || '',
      status: loc.status,
      effectiveFrom: loc.effectiveFrom ? loc.effectiveFrom.split('T')[0] : '',
      effectiveTo: loc.effectiveTo ? loc.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    fetchGeographyMasters();
    setIsModalOpen(true);
  };

  const handleView = (loc: Location) => {
    handleEdit(loc);
    setModalMode('view');
  };

  const handleToggleStatus = (loc: Location) => {
    const nextStatus = loc.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setConfirmState({
      isOpen: true,
      location: loc,
      targetStatus: nextStatus,
    });
  };

  const confirmToggleStatus = async () => {
    if (!confirmState.location) return;
    try {
      const res = await authFetch(`/api/locations/${confirmState.location.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: confirmState.targetStatus }),
      });
      if (res.ok) {
        await fetchLocations();
        setConfirmState({ isOpen: false, location: null, targetStatus: 'INACTIVE' });
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update status');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (
      !formData.locationName.trim() ||
      !formData.address.trim() ||
      !formData.city.trim() ||
      !formData.province.trim()
    ) {
      setFormError('Please fill in Location Name, Address, City, and Province.');
      return;
    }

    const autoCode = selectedRecord?.locationCode || formData.locationCode.trim() ||
      ('LOC_' + formData.locationName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

    const payload = {
      ...formData,
      companyId: formData.companyId || null,
      locationCode: autoCode.toUpperCase(),
      locationName: formData.locationName.trim(),
      address: formData.address.trim(),
      city: formData.city.trim(),
      province: formData.province.trim(),
      phone: formData.phone.trim() || null,
      email: formData.email.trim() || null,
      effectiveTo: formData.effectiveTo.trim() || null,
    };

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/locations', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/locations/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      if (res && res.ok) {
        await fetchLocations();
        setIsModalOpen(false);
      } else if (res) {
        const err = await res.json();
        setFormError(err.error || 'Operation failed');
      }
    } catch (err: any) {
      setFormError(err.message || 'An unexpected error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: Column<Location>[] = [
    {
      key: 'locationName',
      header: 'Location / Plant Name',
      render: (l) => (
        <div>
          <div className="font-semibold text-slate-900">
            {l.locationName}
          </div>
          <div className="text-xs text-slate-500">{l.companyName || '🌐 All Companies (Shared Standard)'}</div>
        </div>
      ),
    },
    {
      key: 'locationType',
      header: 'Type',
      render: (l) => (
        <span className="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
          {l.locationType}
        </span>
      ),
      width: '140px',
    },
    {
      key: 'city',
      header: 'City / Province',
      render: (l) => (
        <span className="text-slate-700">
          {l.city}, {l.province}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
    },
  ];

  return (
    <div className="space-y-6">
      <SharedStandardsBanner onStandardsUpdated={fetchLocations} entityName="Branches & Plants" />

      <DataTable
        title="Plants, Branches & Physical Locations"
        subtitle="Manage factories, operating plants, commercial branches, warehouses, and regional offices."
        data={locations}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Location"
        onView={handleView}
        onEdit={handleEdit}
        onToggleStatus={handleToggleStatus}
        loading={loading}
        onRefresh={fetchLocations}
        searchPlaceholder="Search locations by name, code, type, city..."
      />

      {/* Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Add Operational Location'
            : modalMode === 'edit'
            ? `Edit Location: ${selectedRecord?.locationName}`
            : `Location Details: ${selectedRecord?.locationName}`
        }
        subtitle="Select a specific legal entity or share this facility as a standard across all companies."
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company Scope
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.companyId || ''}
                onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">🌐 All Companies (Shared Standard)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Location Type <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.locationType}
                onChange={(e) => setFormData({ ...formData, locationType: e.target.value as any })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              >
                <option value="Head Office">Head Office</option>
                <option value="Plant">Plant</option>
                <option value="Branch">Branch</option>
                <option value="Warehouse">Warehouse</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Location / Facility Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.locationName}
                onChange={(e) => setFormData({ ...formData, locationName: e.target.value })}
                placeholder="e.g. Port Qasim Plant Complex"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Physical Address <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                disabled={modalMode === 'view'}
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Plot/Street address..."
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Country</label>
                  {modalMode !== 'view' && (
                    <button
                      type="button"
                      onClick={fetchGeographyMasters}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                      title="Reload Provinces & Cities from Geography Master"
                    >
                      <RefreshCw className={`w-3 h-3 ${geoLoading ? 'animate-spin' : ''}`} />
                      Sync
                    </button>
                  )}
                </div>
                <select
                  disabled={modalMode === 'view'}
                  value={formData.country}
                  onChange={(e) => {
                    const next = resolveLocationOnCountryChange(
                      e.target.value,
                      geoProvinces,
                      geoCities,
                      formData.province,
                      formData.city
                    );
                    setFormData({ ...formData, ...next });
                  }}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                >
                  {countryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Province <span className="text-rose-500">*</span>
                </label>
                <select
                  disabled={modalMode === 'view'}
                  value={formData.province}
                  onChange={(e) => {
                    const next = resolveLocationOnProvinceChange(
                      e.target.value,
                      geoProvinces,
                      geoCities,
                      formData.city,
                      formData.country
                    );
                    setFormData({ ...formData, ...next });
                  }}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                  required
                >
                  <option value="">-- Select Province --</option>
                  {provinceOptions.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}{p.isLegacy ? ' (Saved)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  City <span className="text-rose-500">*</span>
                </label>
                <select
                  disabled={modalMode === 'view'}
                  value={formData.city}
                  onChange={(e) => {
                    const next = resolveLocationOnCityChange(
                      e.target.value,
                      geoCities,
                      geoProvinces,
                      formData.province,
                      formData.country
                    );
                    setFormData({ ...formData, ...next });
                  }}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                  required
                >
                  <option value="">
                    {formData.province ? `-- Select City in ${formData.province} --` : '-- Select City --'}
                  </option>
                  {cityOptions.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}{!formData.province && c.provinceName ? ` (${c.provinceName})` : ''}{c.isLegacy ? ' (Saved)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+92 21 111-222-333"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                disabled={modalMode === 'view'}
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="facility@company.com"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              {modalMode === 'view' ? 'Close' : 'Cancel'}
            </button>
            {modalMode !== 'view' && (
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50"
              >
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Location' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        onConfirm={confirmToggleStatus}
        title={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate Location' : 'Activate Location'}
        message={`Are you sure you want to mark location "${confirmState.location?.locationName}" as ${confirmState.targetStatus}?`}
        confirmText={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmState.targetStatus === 'INACTIVE' ? 'warning' : 'primary'}
      />
    </div>
  );
};
