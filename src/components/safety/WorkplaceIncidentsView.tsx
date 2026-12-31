import React, { useState } from 'react';
import {
  AlertTriangle,
  Flame,
  Search,
  Filter,
  Calendar,
  MapPin,
  Clock,
  Shield,
  FileSearch,
  CheckCircle,
  Plus,
  AlertCircle,
  ChevronRight,
  HeartPulse,
  Building,
  User,
  Wrench,
  Sparkles,
} from 'lucide-react';
import { WorkplaceIncident, IncidentSeverity, IncidentStatus } from '../../types/safety';
import { formatDate } from '../../utils/dateUtils';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface WorkplaceIncidentsViewProps {
  incidents: WorkplaceIncident[];
  loading: boolean;
  onRefresh: () => void;
  onOpenReportIncident: () => void;
  onSelectInvestigation: (incident: WorkplaceIncident) => void;
  onAddCapa: (incident: WorkplaceIncident) => void;
}

export const WorkplaceIncidentsView: React.FC<WorkplaceIncidentsViewProps> = ({
  incidents,
  loading,
  onRefresh,
  onOpenReportIncident,
  onSelectInvestigation,
  onAddCapa,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filteredIncidents = incidents.filter((i) => {
    const matchesSearch =
      i.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      i.incidentReference.toLowerCase().includes(searchTerm.toLowerCase()) ||
      i.specificArea.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (i.reportedByName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);

    if (!matchesSearch) return false;
    if (severityFilter !== 'ALL' && i.incidentSeverity !== severityFilter) return false;
    if (statusFilter !== 'ALL' && i.status !== statusFilter) return false;
    return true;
  });

  const getSeverityBadge = (severity: IncidentSeverity) => {
    switch (severity) {
      case 'FATALITY':
        return <span className="rounded-full bg-slate-900 text-white px-2.5 py-0.5 text-xs font-black">FATALITY</span>;
      case 'MAJOR_LOST_TIME':
        return <span className="rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-xs font-bold">LOST TIME INJURY (LTI)</span>;
      case 'HOSPITALIZATION':
        return <span className="rounded-full bg-red-100 text-red-800 border border-red-300 px-2.5 py-0.5 text-xs font-bold">HOSPITALIZATION</span>;
      case 'MINOR_INJURY':
        return <span className="rounded-full bg-amber-100 text-amber-800 border border-amber-300 px-2.5 py-0.5 text-xs font-bold">MINOR INJURY</span>;
      case 'FIRST_AID_ONLY':
        return <span className="rounded-full bg-teal-100 text-teal-800 border border-teal-300 px-2.5 py-0.5 text-xs font-bold">FIRST AID ONLY</span>;
      case 'NEAR_MISS':
        return <span className="rounded-full bg-blue-100 text-blue-800 border border-blue-300 px-2.5 py-0.5 text-xs font-bold">NEAR MISS</span>;
      default:
        return <span className="rounded-full bg-slate-100 text-slate-800 px-2.5 py-0.5 text-xs font-medium">{severity}</span>;
    }
  };

  const getStatusBadge = (status: IncidentStatus) => {
    switch (status) {
      case 'REPORTED':
        return <span className="rounded-md bg-amber-50 text-amber-700 px-2 py-0.5 text-[11px] font-semibold border border-amber-200">REPORTED</span>;
      case 'UNDER_INVESTIGATION':
        return <span className="rounded-md bg-purple-50 text-purple-700 px-2 py-0.5 text-[11px] font-semibold border border-purple-200">UNDER INVESTIGATION</span>;
      case 'CAPA_ASSIGNED':
        return <span className="rounded-md bg-blue-50 text-blue-700 px-2 py-0.5 text-[11px] font-semibold border border-blue-200">CAPA ASSIGNED</span>;
      case 'RESOLVED':
      case 'CLOSED':
        return <span className="rounded-md bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[11px] font-semibold border border-emerald-200">RESOLVED / CLOSED</span>;
      default:
        return <span className="rounded-md bg-slate-50 text-slate-700 px-2 py-0.5 text-[11px] font-semibold border border-slate-200">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Flame className="h-6 w-6 text-rose-600" />
            Workplace Incident, Injury & Investigation Log
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Complete plant incident reporting, injury logging, Five-Whys root cause analysis, and corrective actions.
          </p>
        </div>
        <button
          onClick={onOpenReportIncident}
          className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-rose-700 transition"
        >
          <Plus className="h-4 w-4" />
          Report Incident / Injury
        </button>
      </div>

      {/* Disciplinary Protocol Callout */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 flex items-start gap-3">
        <Shield className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <span className="font-bold text-slate-900">Health & Safety Investigative Boundary:</span>
          <p className="text-slate-600 leading-relaxed">
            Incident reports focus on immediate worker wellbeing, engineering controls, and root cause mitigation. Workplace injuries do <strong>not</strong> trigger disciplinary cases unless an independent EHS inquiry identifies deliberate willful violation, in which case formal proceedings are handled via the Discipline Module.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search incidents, references, areas, machine..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-4 py-2 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'FIRST_AID_ONLY', 'MINOR_INJURY', 'MAJOR_LOST_TIME', 'NEAR_MISS'].map((sev) => (
            <button
              key={sev}
              onClick={() => setSeverityFilter(sev)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                severityFilter === sev
                  ? 'bg-rose-700 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {formatStatusLabel(sev)}
            </button>
          ))}
        </div>
      </div>

      {/* Incident Cards / Feed */}
      <div className="space-y-4">
        {filteredIncidents.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-400">
            No incidents found matching current filters.
          </div>
        ) : (
          filteredIncidents.map((inc) => (
            <div
              key={inc.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-slate-300 transition space-y-4"
            >
              {/* Card Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                      {inc.incidentReference}
                    </span>
                    {getSeverityBadge(inc.incidentSeverity)}
                    {getStatusBadge(inc.status)}
                    {inc.isLostTimeInjury && (
                      <span className="rounded bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                        {inc.lostWorkDays} Days Lost Work
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">
                    {inc.title}
                  </h3>
                </div>

                <div className="text-right text-xs text-slate-500 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{formatDate(inc.incidentDate)}</span>
                  {inc.incidentTime && <span>at {inc.incidentTime}</span>}
                </div>
              </div>

              {/* Incident Details Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-slate-800 font-semibold">
                    <MapPin className="h-3.5 w-3.5 text-rose-500" />
                    <span>Area & Equipment</span>
                  </div>
                  <p className="text-slate-700">{inc.specificArea}</p>
                  {inc.equipmentMachineryInvolved && (
                    <p className="text-slate-500 flex items-center gap-1">
                      <Wrench className="h-3 w-3" />
                      {inc.equipmentMachineryInvolved}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-slate-800 font-semibold">
                    <User className="h-3.5 w-3.5 text-blue-500" />
                    <span>Reported By & Supervision</span>
                  </div>
                  <p className="text-slate-700">{inc.reportedByName || 'Plant Safety Team'}</p>
                  {inc.supervisorInCharge && (
                    <p className="text-slate-500">Shift In-charge: {inc.supervisorInCharge}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-slate-800 font-semibold">
                    <HeartPulse className="h-3.5 w-3.5 text-teal-500" />
                    <span>Injury & Immediate Action</span>
                  </div>
                  <p className="text-slate-700">{inc.immediateActionTaken || 'First aid administered on spot.'}</p>
                </div>
              </div>

              {/* Linked Injury Sub-Card */}
              {inc.injuries && inc.injuries.length > 0 && (
                <div className="rounded-lg bg-rose-50/60 p-3.5 border border-rose-100 text-xs text-rose-950 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold flex items-center gap-1.5 text-rose-900">
                      <HeartPulse className="h-3.5 w-3.5 text-rose-600" />
                      Injured Person Details:
                    </span>
                    {inc.injuries[0].pessiInjuryReportFiled && (
                      <span className="rounded bg-rose-200 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                        PESSI Report: {inc.injuries[0].pessiReportRef || 'Filed'}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-800">
                    <strong>{inc.injuries[0].employeeName || 'Injured Employee'}</strong> ({inc.injuries[0].employeeCode || 'Operations'}) • Severity: <strong>{inc.injuries[0].injurySeverity}</strong> • Body Part: <strong>{inc.injuries[0].bodyPartAffected}</strong>
                  </p>
                  <p className="text-slate-600 text-[11px]">
                    {inc.injuries[0].injuryDescription}
                  </p>
                  {inc.injuries[0].referredToHospital && (
                    <p className="text-blue-800 text-[11px] font-medium mt-1">
                      🏥 Referred to: {inc.injuries[0].hospitalName || 'Shalamar Hospital Panel'}
                    </p>
                  )}
                </div>
              )}

              {/* Investigation & RCA status */}
              {inc.investigation && (
                <div className="rounded-lg bg-purple-50/60 p-3.5 border border-purple-100 text-xs text-purple-950 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold flex items-center gap-1.5 text-purple-900">
                      <FileSearch className="h-3.5 w-3.5 text-purple-600" />
                      RCA Investigation ({inc.investigation.investigationMethodology.replace(/_/g, ' ')}):
                    </span>
                    <span className="rounded bg-purple-200 px-1.5 py-0.5 text-[10px] font-bold text-purple-800">
                      {formatStatusLabel(inc.investigation.status)}
                    </span>
                  </div>
                  <p className="text-slate-800">
                    <strong>Root Cause:</strong> {inc.investigation.rootCauses}
                  </p>
                  <p className="text-purple-900 text-[11px]">
                    <strong>Recommendation:</strong> {inc.investigation.investigationRecommendations}
                  </p>
                </div>
              )}

              {/* Card Footer Actions */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                <div className="text-[11px] text-slate-500 flex items-center gap-3">
                  <span>CAPAs: <strong>{inc.capas?.length || 0}</strong> assigned</span>
                  {inc.closureDate && (
                    <span className="text-emerald-700 flex items-center gap-1">
                      <CheckCircle className="h-3 w-3" />
                      Closed on {formatDate(inc.closureDate)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onSelectInvestigation(inc)}
                    className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-100 transition"
                  >
                    <FileSearch className="h-3.5 w-3.5" />
                    {inc.investigation ? 'View Investigation (RCA)' : 'Conduct RCA Investigation'}
                  </button>
                  <button
                    onClick={() => onAddCapa(inc)}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Assign CAPA
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
