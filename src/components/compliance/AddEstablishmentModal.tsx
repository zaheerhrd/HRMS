import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Building2,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { ComplianceEstablishment } from '../../types/compliance.ts';
import {
  normalizeLocationsPayload,
  filterLocationsForCompany,
  getLocationDisplayName,
  buildPrefillFromLocation,
  type OrgLocationOption,
} from '../../utils/establishmentFormHelper.ts';

interface AddEstablishmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  establishmentToEdit?: ComplianceEstablishment | null;
}

export const AddEstablishmentModal: React.FC<AddEstablishmentModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  establishmentToEdit = null,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();
  const [locationsList, setLocationsList] = useState<OrgLocationOption[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);

  const [companyId, setCompanyId] = useState('');
  const [establishmentCode, setEstablishmentCode] = useState('');
  const [establishmentName, setEstablishmentName] = useState('');
  const [establishmentType, setEstablishmentType] = useState('MANUFACTURING_PLANT');
  const [jurisdictionCode, setJurisdictionCode] = useState('PUNJAB');
  const [locationId, setLocationId] = useState('');
  const [businessActivity, setBusinessActivity] = useState('');
  const [factoryRegistrationNo, setFactoryRegistrationNo] = useState('');
  const [labourDeptRegNo, setLabourDeptRegNo] = useState('');
  const [eobiRegNo, setEobiRegNo] = useState('');
  const [socialSecurityRegNo, setSocialSecurityRegNo] = useState('');
  const [socialSecurityInstitution, setSocialSecurityInstitution] = useState('PESSI');
  const [professionalTaxRegNo, setProfessionalTaxRegNo] = useState('');
  const [fbrNtn, setFbrNtn] = useState('');
  const [fbrStrn, setFbrStrn] = useState('');
  const [factoryActApplicable, setFactoryActApplicable] = useState(true);
  const [shopsActApplicable, setShopsActApplicable] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeCompanies = useMemo(() => {
    const active = companies.filter((c) => c.status !== 'INACTIVE');
    return active.length > 0 ? active : companies;
  }, [companies]);

  const selectedCompanyObj = useMemo(
    () => companies.find((c) => c.id === companyId) || null,
    [companies, companyId]
  );

  const availableLocations = useMemo(
    () => filterLocationsForCompany(locationsList, companyId),
    [locationsList, companyId]
  );

  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    if (establishmentToEdit) {
      setCompanyId(establishmentToEdit.companyId || selectedCompanyId || activeCompanies[0]?.id || '');
      setLocationId(establishmentToEdit.locationId || '');
      setEstablishmentCode(establishmentToEdit.establishmentCode || '');
      setEstablishmentName(establishmentToEdit.establishmentName || '');
      setEstablishmentType(establishmentToEdit.establishmentType || 'MANUFACTURING_PLANT');
      setJurisdictionCode(establishmentToEdit.jurisdictionCode || 'PUNJAB');
      setBusinessActivity(establishmentToEdit.businessActivity || '');
      setFactoryRegistrationNo(establishmentToEdit.factoryRegistrationNo || '');
      setLabourDeptRegNo(establishmentToEdit.labourDeptRegNo || '');
      setEobiRegNo(establishmentToEdit.eobiRegNo || '');
      setSocialSecurityRegNo(establishmentToEdit.socialSecurityRegNo || '');
      setSocialSecurityInstitution(establishmentToEdit.socialSecurityInstitution || 'PESSI');
      setProfessionalTaxRegNo(establishmentToEdit.professionalTaxRegNo || '');
      setFbrNtn(establishmentToEdit.fbrNtn || '');
      setFbrStrn(establishmentToEdit.fbrStrn || '');
      setFactoryActApplicable(establishmentToEdit.factoryActApplicable !== false);
      setShopsActApplicable(establishmentToEdit.shopsActApplicable === true);
    } else {
      const defaultCompanyId = selectedCompanyId || activeCompanies[0]?.id || '';
      const defaultCompany = companies.find((c) => c.id === defaultCompanyId);
      setCompanyId(defaultCompanyId);
      setLocationId('');
      setEstablishmentCode('');
      setEstablishmentName('');
      setEstablishmentType('MANUFACTURING_PLANT');
      setJurisdictionCode('PUNJAB');
      setBusinessActivity('');
      setFactoryRegistrationNo('');
      setLabourDeptRegNo('');
      setEobiRegNo('');
      setSocialSecurityRegNo('');
      setSocialSecurityInstitution('PESSI');
      setProfessionalTaxRegNo('');
      setFbrNtn(defaultCompany?.ntn || '');
      setFbrStrn(defaultCompany?.strn || '');
      setFactoryActApplicable(true);
      setShopsActApplicable(false);
    }
  }, [isOpen, establishmentToEdit, selectedCompanyId, companies, activeCompanies]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoadingLocations(true);
    authFetch('/api/locations')
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (!cancelled) {
          setLocationsList(normalizeLocationsPayload(d));
        }
      })
      .catch((err) => {
        console.error('Failed to load HRMS locations:', err);
      })
      .finally(() => {
        if (!cancelled) setLoadingLocations(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, authFetch]);

  if (!isOpen) return null;

  const handleCompanyChange = (newCompanyId: string) => {
    const prevCompany = companies.find((c) => c.id === companyId);
    const nextCompany = companies.find((c) => c.id === newCompanyId);
    setCompanyId(newCompanyId);

    if (locationId) {
      const currentLoc = locationsList.find((l) => l.id === locationId);
      if (currentLoc && currentLoc.companyId && currentLoc.companyId !== newCompanyId) {
        setLocationId('');
      }
    }

    if (!fbrNtn || fbrNtn === (prevCompany?.ntn || '')) {
      setFbrNtn(nextCompany?.ntn || '');
    }
    if (!fbrStrn || fbrStrn === (prevCompany?.strn || '')) {
      setFbrStrn(nextCompany?.strn || '');
    }
  };

  const handleLocationChange = (newLocationId: string) => {
    setLocationId(newLocationId);
    if (!newLocationId) return;

    const matchedLoc = locationsList.find((l) => l.id === newLocationId);
    if (!matchedLoc) return;

    const locCompanyId = matchedLoc.companyId || companyId;
    const locCompany = companies.find((c) => c.id === locCompanyId) || selectedCompanyObj;
    if (matchedLoc.companyId && matchedLoc.companyId !== companyId) {
      setCompanyId(matchedLoc.companyId);
    }

    const prefill = buildPrefillFromLocation({
      location: matchedLoc,
      company: locCompany,
    });

    if (!establishmentToEdit || !establishmentCode.trim()) {
      setEstablishmentCode(prefill.establishmentCode);
    }
    if (!establishmentToEdit || !establishmentName.trim()) {
      setEstablishmentName(prefill.establishmentName);
    }
    if (!establishmentToEdit) {
      setEstablishmentType(prefill.establishmentType);
      setJurisdictionCode(prefill.jurisdictionCode);
      setSocialSecurityInstitution(prefill.socialSecurityInstitution);
      if (!businessActivity.trim()) {
        setBusinessActivity(prefill.businessActivity);
      }
      setFactoryActApplicable(prefill.factoryActApplicable);
      setShopsActApplicable(prefill.shopsActApplicable);
    }
    if (!fbrNtn.trim() && prefill.fbrNtn) {
      setFbrNtn(prefill.fbrNtn);
    }
    if (!fbrStrn.trim() && prefill.fbrStrn) {
      setFbrStrn(prefill.fbrStrn);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) {
      setError('Please select a company first.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      const isEdit = Boolean(establishmentToEdit?.id);
      const endpoint = isEdit
        ? `/api/compliance/establishments/${establishmentToEdit!.id}`
        : '/api/compliance/establishments';

      const res = await authFetch(endpoint, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          locationId: locationId || null,
          establishmentCode: establishmentCode.trim(),
          establishmentName: establishmentName.trim(),
          establishmentType,
          jurisdictionCode,
          businessActivity,
          factoryRegistrationNo,
          labourDeptRegNo,
          eobiRegNo,
          socialSecurityRegNo,
          socialSecurityInstitution,
          professionalTaxRegNo,
          fbrNtn: fbrNtn.trim() || null,
          fbrStrn: fbrStrn.trim() || null,
          factoryActApplicable,
          shopsActApplicable,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || `Failed to ${isEdit ? 'update' : 'create'} establishment`);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white text-slate-900 rounded-2xl shadow-xl max-w-2xl w-full p-6 my-8 animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900">
                {establishmentToEdit ? 'Edit / Link Establishment Profile' : 'Add Establishment / Factory Profile'}
              </h3>
              <p className="text-xs text-slate-500">
                Link HRMS company & physical location with statutory registration numbers
              </p>
            </div>
          </div>
          <button onClick={onClose} type="button" className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company / Legal Entity *</label>
              <select
                value={companyId}
                onChange={(e) => handleCompanyChange(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs text-slate-900 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Select HRMS Company...</option>
                {activeCompanies.map((comp) => (
                  <option key={comp.id} value={comp.id}>
                    {comp.companyName} {comp.companyCode ? `(${comp.companyCode})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Physical Location (HRMS Master)
              </label>
              <select
                value={locationId}
                onChange={(e) => handleLocationChange(e.target.value)}
                disabled={loadingLocations}
                className="w-full px-3 py-2 text-xs text-slate-900 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">
                  {loadingLocations
                    ? 'Loading HRMS locations...'
                    : availableLocations.length > 0
                    ? 'Select Company Location...'
                    : 'No HRMS locations defined for company'}
                </option>
                {availableLocations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {getLocationDisplayName(loc)} ({[loc.locationType, loc.city, loc.province].filter(Boolean).join(', ') || 'HQ'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Establishment Code</label>
              <input
                type="text"
                required
                placeholder="e.g. CPI-FAC-03"
                value={establishmentCode}
                onChange={(e) => setEstablishmentCode(e.target.value)}
                className="w-full px-3 py-2 text-xs text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Establishment Type</label>
              <select
                value={establishmentType}
                onChange={(e) => {
                  setEstablishmentType(e.target.value);
                  if (e.target.value === 'MANUFACTURING_PLANT') {
                    setFactoryActApplicable(true);
                    setShopsActApplicable(false);
                  } else {
                    setFactoryActApplicable(false);
                    setShopsActApplicable(true);
                  }
                }}
                className="w-full px-3 py-2 text-xs text-slate-900 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="MANUFACTURING_PLANT">Manufacturing Plant / Factory</option>
                <option value="OFFICE">Corporate Office / Commercial Unit</option>
                <option value="WAREHOUSE">Warehouse / Logistics Centre</option>
                <option value="RETAIL_SHOP">Retail Outlet / Shop</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Establishment Legal Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Manufacturing Plant — Moulding Division"
              value={establishmentName}
              onChange={(e) => setEstablishmentName(e.target.value)}
              className="w-full px-3 py-2 text-xs text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jurisdiction / Province</label>
              <select
                value={jurisdictionCode}
                onChange={(e) => {
                  setJurisdictionCode(e.target.value);
                  if (e.target.value === 'KHYBER_PAKHTUNKHWA') {
                    setSocialSecurityInstitution('KPK_ESSI');
                  } else if (e.target.value === 'SINDH') {
                    setSocialSecurityInstitution('SESSI');
                  } else if (e.target.value === 'BALOCHISTAN') {
                    setSocialSecurityInstitution('BESSI');
                  } else {
                    setSocialSecurityInstitution('PESSI');
                  }
                }}
                className="w-full px-3 py-2 text-xs text-slate-900 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="PUNJAB">Punjab (PESSI, Punjab Labour Laws)</option>
                <option value="KHYBER_PAKHTUNKHWA">Khyber Pakhtunkhwa (KPESSI, KP Laws)</option>
                <option value="SINDH">Sindh (SESSI, Sindh Labour Laws)</option>
                <option value="BALOCHISTAN">Balochistan (BESSI, Balochistan Laws)</option>
                <option value="ISLAMABAD_CAPITAL_TERRITORY">Islamabad Capital Territory (ICT)</option>
                <option value="FEDERAL">Federal Jurisdiction</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business & Industrial Activity</label>
              <input
                type="text"
                placeholder="e.g. Rigid PVC pipe extrusion, injection moulding & packaging"
                value={businessActivity}
                onChange={(e) => setBusinessActivity(e.target.value)}
                className="w-full px-3 py-2 text-xs text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Factory Reg #</label>
              <input
                type="text"
                placeholder="LHR-FAC-2018-0941"
                value={factoryRegistrationNo}
                onChange={(e) => setFactoryRegistrationNo(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs text-slate-900 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Labour Dept Reg #</label>
              <input
                type="text"
                placeholder="LBR-SKP-4402"
                value={labourDeptRegNo}
                onChange={(e) => setLabourDeptRegNo(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs text-slate-900 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">EOBI Unit #</label>
              <input
                type="text"
                placeholder="EOBI-LHR-883920"
                value={eobiRegNo}
                onChange={(e) => setEobiRegNo(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs text-slate-900 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Social Security # ({socialSecurityInstitution})
              </label>
              <input
                type="text"
                placeholder="PESSI-SKP-99120"
                value={socialSecurityRegNo}
                onChange={(e) => setSocialSecurityRegNo(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs text-slate-900 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Professional Tax #</label>
              <input
                type="text"
                placeholder="PT-SKP-2026-001"
                value={professionalTaxRegNo}
                onChange={(e) => setProfessionalTaxRegNo(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs text-slate-900 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">FBR NTN</label>
              <input
                type="text"
                placeholder="Company NTN"
                value={fbrNtn}
                onChange={(e) => setFbrNtn(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs text-slate-900 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{establishmentToEdit ? 'Update Establishment Profile' : 'Save Establishment Profile'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
