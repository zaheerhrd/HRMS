import React, { useState, useEffect } from 'react';
import {
  Building2,
  Plus,
  Search,
  MapPin,
  CheckCircle2,
  XCircle,
  Loader2,
  Pencil,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { ComplianceEstablishment } from '../../types/compliance.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface EstablishmentsOverviewViewProps {
  onOpenAddEstablishment: () => void;
  onEditEstablishment?: (est: ComplianceEstablishment) => void;
  refreshKey?: number;
}

export const EstablishmentsOverviewView: React.FC<EstablishmentsOverviewViewProps> = ({
  onOpenAddEstablishment,
  onEditEstablishment,
  refreshKey = 0,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [establishments, setEstablishments] = useState<ComplianceEstablishment[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchEstablishments();
  }, [selectedCompanyId, refreshKey]);

  const fetchEstablishments = async () => {
    try {
      setLoading(true);
      const url = `/api/compliance/establishments${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ''}`;
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setEstablishments(json.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = establishments.filter((e) => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      e.establishmentName.toLowerCase().includes(q) ||
      e.establishmentCode.toLowerCase().includes(q) ||
      e.jurisdictionCode.toLowerCase().includes(q) ||
      (e.companyName && e.companyName.toLowerCase().includes(q)) ||
      (e.locationName && e.locationName.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Top Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by company, establishment, code, or location..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>
        </div>

        <button
          onClick={onOpenAddEstablishment}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Add Establishment Profile</span>
        </button>
      </div>

      {/* Establishments Cards */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
          <p className="text-xs">Loading establishment registration profiles...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Building2 className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-slate-700">No establishments found</h4>
          <p className="text-xs text-slate-400 mt-1">Register factory plants, corporate offices, or warehouse units.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((est) => (
            <div
              key={est.id}
              className="bg-white text-slate-900 p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-indigo-300 transition-all space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs border border-indigo-100 shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {est.establishmentCode}
                      </span>
                      <h4 className="font-bold text-sm text-slate-900 leading-tight line-clamp-2" title={est.establishmentName}>
                        {est.establishmentName}
                      </h4>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onEditEstablishment && (
                      <button
                        type="button"
                        onClick={() => onEditEstablishment(est)}
                        title="Edit / Link Company & Statutory Details"
                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {formatStatusLabel(est.status)}
                    </span>
                  </div>
                </div>

                {/* Linked Organization Master Context */}
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Company:</span>
                    <span className="font-semibold text-slate-800 truncate" title={est.companyName || ''}>
                      {est.companyName || 'Linked Company'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-indigo-500" />
                      Location:
                    </span>
                    <span className="font-semibold text-indigo-700 truncate" title={est.locationName || 'Company HQ'}>
                      {est.locationName || 'Company HQ (Primary)'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap text-[11px]">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold border border-slate-200">
                    {formatStatusLabel(est.establishmentType)}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200">
                    {est.jurisdictionCode} Jurisdiction
                  </span>
                </div>

                {est.businessActivity && (
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {est.businessActivity}
                  </p>
                )}

                {/* Statutory Registration Badges */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Factory Reg #:</span>
                    <span className="font-mono font-medium text-slate-800">{est.factoryRegistrationNo || 'N/A (Non-Factory)'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Labour Dept #:</span>
                    <span className="font-mono font-medium text-slate-800">{est.labourDeptRegNo || 'Pending'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">EOBI Unit #:</span>
                    <span className="font-mono font-medium text-slate-800">{est.eobiRegNo || 'Shared HQ'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Social Security ({est.socialSecurityInstitution}):</span>
                    <span className="font-mono font-medium text-slate-800">{est.socialSecurityRegNo || 'Pending'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Prof. Tax #:</span>
                    <span className="font-mono font-medium text-slate-800">{est.professionalTaxRegNo || 'Annual'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">FBR NTN:</span>
                    <span className="font-mono font-medium text-slate-800">{est.fbrNtn || 'Not Set'}</span>
                  </div>
                </div>
              </div>

              {/* Legal Applicability Flags */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5">
                  {est.factoryActApplicable ? (
                    <span className="text-emerald-700 font-semibold flex items-center gap-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Factories Act
                    </span>
                  ) : (
                    <span className="text-slate-400 flex items-center gap-0.5">
                      <XCircle className="w-3.5 h-3.5" /> Factories Act
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {est.shopsActApplicable ? (
                    <span className="text-emerald-700 font-semibold flex items-center gap-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Shops Act
                    </span>
                  ) : (
                    <span className="text-slate-400 flex items-center gap-0.5">
                      <XCircle className="w-3.5 h-3.5" /> Shops Act
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
