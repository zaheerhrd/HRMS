import React, { useState } from 'react';
import {
  Building2,
  Plus,
  Search,
  Phone,
  Mail,
  MapPin,
  Percent,
  Calendar,
  CheckCircle2,
  Clock,
  Shield,
  FileText,
} from 'lucide-react';
import { MedicalProvider } from '../../types/safety';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface HospitalClinicsViewProps {
  providers: MedicalProvider[];
  loading: boolean;
  onRefresh: () => void;
  onOpenAddProvider: () => void;
}

export const HospitalClinicsView: React.FC<HospitalClinicsViewProps> = ({
  providers,
  loading,
  onRefresh,
  onOpenAddProvider,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = providers.filter(
    (p) =>
      p.providerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.providerType.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Building2 className="h-6 w-6 text-indigo-600" />
            Panel Hospitals, Clinics & Diagnostic Network
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Continental Plastic corporate healthcare agreements, negotiated discount rates, and emergency trauma referral panels.
          </p>
        </div>
        <button
          onClick={onOpenAddProvider}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-indigo-700 transition"
        >
          <Plus className="h-4 w-4" />
          Add Healthcare Provider
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search panel hospitals, labs, cities..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full rounded-lg border border-slate-300 pl-9 pr-4 py-2 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      {/* Grid of Providers */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-indigo-400 transition space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                    {p.providerCode}
                  </span>
                  <h3 className="font-bold text-slate-900 text-sm mt-1.5">{p.providerName}</h3>
                  <span className="inline-block mt-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {p.providerType} • {p.city}, {p.province}
                  </span>
                </div>
                <div className="text-right">
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 flex items-center gap-0.5">
                    <Percent className="h-3 w-3 inline" /> {Number(p.panelDiscountPercent)}% Disc
                  </span>
                </div>
              </div>

              {p.servicesOffered && (
                <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100 leading-relaxed">
                  <strong>Services:</strong> {p.servicesOffered}
                </p>
              )}

              <div className="space-y-1 text-xs text-slate-600">
                {p.contactPhone && (
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <strong>Emergency:</strong> {p.contactPhone}
                  </p>
                )}
                {p.contactEmail && (
                  <p className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {p.contactEmail}
                  </p>
                )}
                {p.focalPersonName && (
                  <p className="text-[11px] text-slate-500">
                    Focal Person: <strong>{p.focalPersonName}</strong> ({p.focalPersonDesignation || 'Corporate Liaison'})
                  </p>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Billing: <strong>{formatStatusLabel(p.billingArrangement)}</strong></span>
              <span className="font-mono text-[11px]">Valid: {p.agreementEndDate || 'Active'}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
