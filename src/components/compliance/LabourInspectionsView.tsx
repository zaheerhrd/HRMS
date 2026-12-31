import React, { useState } from 'react';
import {
  ShieldAlert,
  Calendar,
  Building2,
  FileText,
  User,
  Plus,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  ExternalLink,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { ComplianceEstablishment } from '../../types/compliance';

interface LabourInspectionsViewProps {
  establishments: ComplianceEstablishment[];
  onAddInspection?: () => void;
}

export const LabourInspectionsView: React.FC<LabourInspectionsViewProps> = ({
  establishments,
  onAddInspection,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEstablishment, setSelectedEstablishment] = useState('ALL');

  // Sample real Pakistani labour inspections in manufacturing context
  const inspections = [
    {
      id: 'INSP-2026-001',
      inspectionDate: '2026-09-15',
      authorityName: 'Directorate General of Labour Welfare (Punjab)',
      inspectorName: 'Chaudhry Akram (Senior Inspector of Factories)',
      inspectorDesignation: 'District Labour Officer / Factory Inspector',
      establishmentName: 'Continental Plastics Plant 1 (Kot Lakhpat, Lahore)',
      inspectionType: 'STATUTORY_ANNUAL',
      areasInspected: 'Form G Overtime Register, Form H Leave Books, Fire Extinguishers & Emergency Exits, First Aid Stations, Machine Safety Guards on Injection Moulding Line',
      overallOutcome: 'SATISFACTORY_WITH_CONDITIONS',
      observationsSummary: 'Satisfactory overall. Machine guarding on newly installed Blow Moulding Machine #4 required additional acrylic guard panel. First Aid Box in Section B restocked.',
      capaCount: 2,
      resolvedCount: 2,
      closureStatus: 'CLOSED_VERIFIED',
      verifiedDate: '2026-10-02',
    },
    {
      id: 'INSP-2026-002',
      inspectionDate: '2026-08-20',
      authorityName: 'Punjab Employees Social Security Institution (PESSI)',
      inspectorName: 'Syed Tariq Gilani',
      inspectorDesignation: 'Social Security Officer (Gulberg Directorate)',
      establishmentName: 'Continental Plastics Plant 1 (Lahore)',
      inspectionType: 'SPECIAL_AUDIT',
      areasInspected: 'R-1 / R-2 Employee Contribution Registers, Verification of Temporary Workman Social Security Cards, Biometric Registration of New Joiners',
      overallOutcome: 'SATISFACTORY',
      observationsSummary: 'All 85 permanent & contract employees verified against PESSI online database (E-PESSI Portal). Zero unregistered workers found. Contribution deposits reconciled.',
      capaCount: 0,
      resolvedCount: 0,
      closureStatus: 'CLOSED_CLEAN',
      verifiedDate: '2026-08-25',
    },
    {
      id: 'INSP-2026-003',
      inspectionDate: '2026-07-10',
      authorityName: 'Employees Old-Age Benefits Institution (EOBI)',
      inspectorName: 'Muhammad Arshad',
      inspectorDesignation: 'Assistant Director / Inspecting Officer',
      establishmentName: 'CPI Regional Depot (Peshawar)',
      inspectionType: 'REGULAR_INSPECTION',
      areasInspected: 'EOBI Form PI-02 / PI-03, Employer 5% and Employee 1% Bank Challans deposit verification',
      overallOutcome: 'SATISFACTORY',
      observationsSummary: 'Records matched with EOBI Facilitation System. PI-02 certificates verified for all 18 depot staff members.',
      capaCount: 0,
      resolvedCount: 0,
      closureStatus: 'CLOSED_CLEAN',
      verifiedDate: '2026-07-15',
    },
  ];

  return (
    <div className="space-y-6 text-slate-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-400" />
            Government Labour Inspections & Corrective Action Plans (CAPA)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Tracking inspections by Directorate of Labour Welfare, PESSI/KPESSI, EOBI & Civil Defence authorities
          </p>
        </div>

        {onAddInspection && (
          <button
            onClick={onAddInspection}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record New Labour Inspection</span>
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
          <div className="text-xs text-slate-400 font-medium">Total Inspections Conducted (2026)</div>
          <div className="text-xl font-bold text-white mt-1">3 Inspections</div>
          <div className="text-[11px] text-slate-500 mt-1">Factory, PESSI & EOBI</div>
        </div>
        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
          <div className="text-xs text-slate-400 font-medium">Inspection Pass Rate</div>
          <div className="text-xl font-bold text-emerald-400 mt-1">100% Satisfactory</div>
          <div className="text-[11px] text-slate-500 mt-1">Zero stop-work or penalty notices</div>
        </div>
        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
          <div className="text-xs text-slate-400 font-medium">CAPA Rectification Rate</div>
          <div className="text-xl font-bold text-indigo-400 mt-1">2 of 2 Closed</div>
          <div className="text-[11px] text-slate-500 mt-1">100% completed within deadline</div>
        </div>
        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
          <div className="text-xs text-slate-400 font-medium">Audit Readiness Score</div>
          <div className="text-xl font-bold text-emerald-400 mt-1">98 / 100</div>
          <div className="text-[11px] text-slate-500 mt-1">Statutory registers updated to date</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/60 p-3 rounded-xl border border-slate-800">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search inspector or authority..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
            />
          </div>

          <select
            value={selectedEstablishment}
            onChange={(e) => setSelectedEstablishment(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 [color-scheme:dark] focus:outline-hidden focus:border-amber-500"
          >
            <option value="ALL" className="bg-slate-900 text-slate-100">All Plants & Locations</option>
            {establishments.map((est) => (
              <option key={est.id} value={est.id} className="bg-slate-900 text-slate-100">
                {est.establishmentName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Inspections List */}
      <div className="space-y-4">
        {inspections.map((insp) => (
          <div
            key={insp.id}
            className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 hover:border-slate-700 transition-colors"
          >
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-amber-400">{insp.id}</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-xs text-slate-300 font-medium">{insp.establishmentName}</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-xs text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-500" />
                    {insp.inspectionDate}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-white mt-1">{insp.authorityName}</h3>
                <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                  <User className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    Inspector: <strong className="text-slate-200">{insp.inspectorName}</strong> (
                    {insp.inspectorDesignation})
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {insp.closureStatus}
                </span>
              </div>
            </div>

            <div className="mt-3.5 pt-3.5 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Scope & Areas Inspected
                </div>
                <p className="text-slate-300 mt-1 leading-relaxed">{insp.areasInspected}</p>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Inspector Findings & Outcome
                </div>
                <p className="text-slate-300 mt-1 leading-relaxed">{insp.observationsSummary}</p>
              </div>
            </div>

            {insp.capaCount > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-slate-400">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>
                    Corrective Actions (CAPA):{' '}
                    <strong className="text-emerald-400">
                      {insp.resolvedCount} of {insp.capaCount} Verified & Closed
                    </strong>
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">Verified by Plant Head on {insp.verifiedDate}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
