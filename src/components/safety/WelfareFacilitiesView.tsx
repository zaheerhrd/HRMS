import React, { useState } from 'react';
import {
  Droplet,
  Utensils,
  Building,
  Plus,
  Search,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Layers,
  MapPin,
  ClipboardCheck,
} from 'lucide-react';
import { WelfareFacility, WelfareFacilityInspection } from '../../types/safety';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface WelfareFacilitiesViewProps {
  facilities: WelfareFacility[];
  loading: boolean;
  onRefresh: () => void;
  onOpenAddFacility: () => void;
  onOpenInspectFacility: (facility: WelfareFacility) => void;
}

export const WelfareFacilitiesView: React.FC<WelfareFacilitiesViewProps> = ({
  facilities,
  loading,
  onRefresh,
  onOpenAddFacility,
  onOpenInspectFacility,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = facilities.filter(
    (f) =>
      f.facilityName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.facilityCategory.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.specificLocation.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Droplet className="h-6 w-6 text-cyan-600" />
            Welfare Facilities & Drinking Water Hygiene Management
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            RO drinking water filtration (TDS quality checks), subsidized canteen hygiene, prayer spaces, and plant sanitation.
          </p>
        </div>
        <button
          onClick={onOpenAddFacility}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-cyan-700 transition"
        >
          <Plus className="h-4 w-4" />
          Add Welfare Amenity
        </button>
      </div>

      {/* Facilities Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((fac) => (
          <div
            key={fac.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-cyan-400 transition space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-mono text-xs font-bold text-cyan-800 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                    {fac.facilityCode}
                  </span>
                  <h3 className="font-bold text-slate-900 text-sm mt-1.5">{fac.facilityName}</h3>
                </div>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  {fac.cleanlinessRating}
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600">
                <p className="flex items-center gap-1.5 text-slate-700">
                  <MapPin className="h-3.5 w-3.5 text-cyan-600" />
                  {fac.specificLocation}
                </p>
                <p className="text-slate-500">
                  Category: <strong>{formatStatusLabel(fac.facilityCategory)}</strong> (Cap: {fac.capacity} persons)
                </p>
                <p className="text-slate-500">
                  Supervisor: <strong>{fac.focalPersonName || 'Admin Welfare Team'}</strong>
                </p>
              </div>

              {fac.remarks && (
                <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded border border-slate-100">
                  {fac.remarks}
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-[11px] text-slate-500">
                Inspected: {fac.lastInspectionDate || 'Recent'}
              </span>
              <button
                onClick={() => onOpenInspectFacility(fac)}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 transition"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Record Inspection
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
