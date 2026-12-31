import React, { useState } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  EyeOff,
  MapPin,
  Calendar,
  Wrench,
} from 'lucide-react';
import { WorkplaceHazard, HazardRiskLevel } from '../../types/safety';
import { formatDate } from '../../utils/dateUtils';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface HazardReportingViewProps {
  hazards: WorkplaceHazard[];
  loading: boolean;
  onRefresh: () => void;
  onOpenReportHazard: () => void;
  onUpdateStatus: (hazard: WorkplaceHazard, status: string) => Promise<void>;
}

export const HazardReportingView: React.FC<HazardReportingViewProps> = ({
  hazards,
  loading,
  onRefresh,
  onOpenReportHazard,
  onUpdateStatus,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'near-misses'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = hazards.filter((h) => {
    if (activeTab === 'near-misses' && !h.isNearMiss) return false;
    const matchesSearch =
      h.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      h.reportReference.toLowerCase().includes(searchTerm.toLowerCase()) ||
      h.specificLocation.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const getRiskBadge = (level: HazardRiskLevel) => {
    switch (level) {
      case 'CRITICAL':
        return <span className="rounded-full bg-rose-600 text-white px-2 py-0.5 text-[10px] font-black">CRITICAL</span>;
      case 'HIGH':
        return <span className="rounded-full bg-amber-600 text-white px-2 py-0.5 text-[10px] font-bold">HIGH RISK</span>;
      case 'MEDIUM':
        return <span className="rounded-full bg-blue-100 text-blue-800 px-2 py-0.5 text-[10px] font-bold">MEDIUM</span>;
      case 'LOW':
        return <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-bold">LOW</span>;
      default:
        return <span>{level}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-amber-600" />
            Workplace Hazards & Near-Miss Intelligence
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Proactive plant hazard reporting, unsafe conditions, near-collision incidents, and preventative mitigation.
          </p>
        </div>
        <button
          onClick={onOpenReportHazard}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-amber-700 transition"
        >
          <Plus className="h-4 w-4" />
          Report Hazard / Near Miss
        </button>
      </div>

      {/* View Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab('all')}
          className={`border-b-2 py-2 px-4 text-xs font-semibold transition ${
            activeTab === 'all'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          All Reported Hazards ({hazards.length})
        </button>
        <button
          onClick={() => setActiveTab('near-misses')}
          className={`border-b-2 py-2 px-4 text-xs font-semibold transition ${
            activeTab === 'near-misses'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Near-Miss Incidents ({hazards.filter((h) => h.isNearMiss).length})
        </button>
      </div>

      {/* Hazard Cards */}
      <div className="space-y-4">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-amber-400 transition space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                    {item.reportReference}
                  </span>
                  {getRiskBadge(item.riskLevel)}
                  {item.isNearMiss && (
                    <span className="rounded bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-bold">
                      NEAR-MISS EVENT
                    </span>
                  )}
                  {item.isAnonymous && (
                    <span className="rounded bg-slate-100 text-slate-600 px-1.5 py-0.5 text-[10px] flex items-center gap-1">
                      <EyeOff className="h-3 w-3" /> Anonymous
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-slate-900 text-sm mt-1">{formatStatusLabel(item.hazardType)}</h3>
              </div>

              <div className="text-right text-xs text-slate-500">
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                  {formatStatusLabel(item.status)}
                </span>
                <p className="text-[10px] text-slate-400 mt-1">{formatDate(item.reportedDate)}</p>
              </div>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">{item.description}</p>

            {item.isNearMiss && item.nearMissPotentialConsequence && (
              <div className="rounded-lg bg-amber-50 p-3 border border-amber-200/70 text-xs text-amber-950">
                <span className="font-bold text-amber-900 block mb-0.5">Potential Catastrophic Consequence if Not Intercepted:</span>
                {item.nearMissPotentialConsequence}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-100">
              <div>
                <span className="font-semibold text-slate-800">Immediate Action Taken:</span>
                <p className="text-slate-600">{item.immediateActionTaken || 'Supervisors notified.'}</p>
              </div>
              <div>
                <span className="font-semibold text-slate-800">Required Corrective Engineering:</span>
                <p className="text-slate-600">{item.correctiveActionRequired || 'Physical barrier or sensor required.'}</p>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between text-xs text-slate-500">
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {item.specificLocation}
              </span>
              {item.status === 'OPEN' && (
                <button
                  onClick={() => onUpdateStatus(item, 'MITIGATED')}
                  className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                >
                  Mark Mitigated
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
