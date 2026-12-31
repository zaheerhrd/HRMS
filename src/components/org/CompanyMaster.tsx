import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
import { Company } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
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

export const CompanyMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, refreshCompanies, loading } = useCompany();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<Company | null>(null);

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

  // Confirmation modal state
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    company: Company | null;
    targetStatus: 'ACTIVE' | 'INACTIVE';
  }>({ isOpen: false, company: null, targetStatus: 'INACTIVE' });

  // Form State
  const [formData, setFormData] = useState({
    companyCode: '',
    companyName: '',
    legalName: '',
    registrationNumber: '',
    ntn: '',
    strn: '',
    address: '',
    city: '',
    province: '',
    country: 'Pakistan',
    phone: '',
    email: '',
    status: 'ACTIVE',
    leaveCycleType: 'CALENDAR_YEAR' as 'CALENDAR_YEAR' | 'FISCAL_YEAR',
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

  const resetForm = () => {
    setFormData({
      companyCode: '',
      companyName: '',
      legalName: '',
      registrationNumber: '',
      ntn: '',
      strn: '',
      address: '',
      city: '',
      province: '',
      country: 'Pakistan',
      phone: '',
      email: '',
      status: 'ACTIVE',
      leaveCycleType: 'CALENDAR_YEAR',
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

  const handleEdit = (comp: Company) => {
    resetForm();
    setSelectedRecord(comp);
    setFormData({
      companyCode: comp.companyCode,
      companyName: comp.companyName,
      legalName: comp.legalName,
      registrationNumber: comp.registrationNumber || '',
      ntn: comp.ntn || '',
      strn: comp.strn || '',
      address: comp.address,
      city: comp.city,
      province: comp.province,
      country: comp.country,
      phone: comp.phone || '',
      email: comp.email || '',
      status: comp.status,
      leaveCycleType: comp.leaveCycleType || 'CALENDAR_YEAR',
      effectiveFrom: comp.effectiveFrom ? comp.effectiveFrom.split('T')[0] : '',
      effectiveTo: comp.effectiveTo ? comp.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    fetchGeographyMasters();
    setIsModalOpen(true);
  };

  const handleView = (comp: Company) => {
    handleEdit(comp);
    setModalMode('view');
  };

  const handleToggleStatus = (comp: Company) => {
    const nextStatus = comp.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setConfirmState({
      isOpen: true,
      company: comp,
      targetStatus: nextStatus,
    });
  };

  const confirmToggleStatus = async () => {
    if (!confirmState.company) return;
    try {
      const res = await authFetch(`/api/companies/${confirmState.company.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: confirmState.targetStatus }),
      });
      if (res.ok) {
        await refreshCompanies();
        setConfirmState({ isOpen: false, company: null, targetStatus: 'INACTIVE' });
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
      !formData.companyName.trim() ||
      !formData.legalName.trim() ||
      !formData.address.trim() ||
      !formData.city.trim() ||
      !formData.province.trim()
    ) {
      setFormError('Please fill in Company Name, Legal Name, Address, City, and Province.');
      return;
    }

    const autoCode = selectedRecord?.companyCode || formData.companyCode.trim() ||
      ('CMP_' + formData.companyName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

    const payload = {
      ...formData,
      companyCode: autoCode.toUpperCase(),
      companyName: formData.companyName.trim(),
      legalName: formData.legalName.trim(),
      address: formData.address.trim(),
      city: formData.city.trim(),
      province: formData.province.trim(),
      registrationNumber: formData.registrationNumber.trim() || null,
      ntn: formData.ntn.trim() || null,
      strn: formData.strn.trim() || null,
      phone: formData.phone.trim() || null,
      email: formData.email.trim() || null,
      effectiveTo: formData.effectiveTo.trim() || null,
    };

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/companies', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/companies/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      if (res && res.ok) {
        await refreshCompanies();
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

  const columns: Column<Company>[] = [
    {
      key: 'companyName',
      header: 'Company / Legal Name',
      render: (c) => (
        <div>
          <div className="font-semibold text-slate-900">
            {c.companyName}
          </div>
          <div className="text-xs text-slate-500">{c.legalName}</div>
        </div>
      ),
    },
    {
      key: 'city',
      header: 'Location / City',
      render: (c) => (
        <span className="text-slate-700">
          {c.city}, {c.province}
        </span>
      ),
    },
    {
      key: 'ntn',
      header: 'NTN / Registration',
      render: (c) => (
        <div className="text-xs">
          <span className="font-mono text-slate-700">NTN: {c.ntn || '—'}</span>
          <div className="text-slate-400 font-mono">Reg: {c.registrationNumber || '—'}</div>
        </div>
      ),
    },
    {
      key: 'leaveCycleType',
      header: 'Leave Year Basis',
      render: (c) => (
        <span className="text-xs font-medium text-slate-700">
          {c.leaveCycleType === 'FISCAL_YEAR' ? 'Fiscal Year (Jul – Jun)' : 'Calendar Year (Jan – Dec)'}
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
      <DataTable
        title="Companies / Legal Entities"
        subtitle="Manage legal corporate entities, registration credentials, and tax profiles across the enterprise."
        data={companies}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Company"
        onView={handleView}
        onEdit={handleEdit}
        onToggleStatus={handleToggleStatus}
        loading={loading}
        onRefresh={refreshCompanies}
        searchPlaceholder="Search by name, code, NTN, city..."
      />

      {/* Add / Edit / View Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Register Legal Entity'
            : modalMode === 'edit'
            ? `Edit Entity: ${selectedRecord?.companyName}`
            : `Entity Details: ${selectedRecord?.companyName}`
        }
        subtitle="Ensure company code and registration numbers match regulatory documentation."
        maxWidth="3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company Trade Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.companyName}
                onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                placeholder="e.g. Indus Industries Limited"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Registered Legal Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.legalName}
                onChange={(e) => setFormData({ ...formData, legalName: e.target.value })}
                placeholder="e.g. Indus Industries Limited Public Listed Co."
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Registration / CUIN No.
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.registrationNumber}
                onChange={(e) => setFormData({ ...formData, registrationNumber: e.target.value })}
                placeholder="e.g. 00987123"
                className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NTN Number</label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.ntn}
                onChange={(e) => setFormData({ ...formData, ntn: e.target.value })}
                placeholder="e.g. 4392817-4"
                className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">STRN Number</label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.strn}
                onChange={(e) => setFormData({ ...formData, strn: e.target.value })}
                placeholder="e.g. 3277876123456"
                className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Registered Street Address <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                disabled={modalMode === 'view'}
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Head office address..."
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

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

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Official Phone</label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+92 21 34567890"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Official Email</label>
              <input
                type="email"
                disabled={modalMode === 'view'}
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="hr@company.com"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Leave Quota Year Basis
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.leaveCycleType}
                onChange={(e) =>
                  setFormData({ ...formData, leaveCycleType: e.target.value as 'CALENDAR_YEAR' | 'FISCAL_YEAR' })
                }
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="CALENDAR_YEAR">Calendar Year (January – December)</option>
                <option value="FISCAL_YEAR">Fiscal Year (July – June)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
              <select
                disabled={modalMode === 'view'}
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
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
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Entity' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      {/* Confirmation Dialog */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        onConfirm={confirmToggleStatus}
        title={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate Company' : 'Activate Company'}
        message={`Are you sure you want to mark "${confirmState.company?.companyName}" as ${confirmState.targetStatus}? Deactivated entities are preserved for historical audit integrity.`}
        confirmText={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmState.targetStatus === 'INACTIVE' ? 'warning' : 'primary'}
      />
    </div>
  );
};
