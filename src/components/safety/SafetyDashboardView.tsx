import React from 'react';
import { useCompany } from '../../context/CompanyContext.tsx';
import {
  ShieldAlert,
  ShieldCheck,
  HeartPulse,
  Flame,
  AlertTriangle,
  FileText,
  Activity,
  Droplet,
  Users,
  Building2,
  Stethoscope,
  HardHat,
  Clock,
  CheckCircle2,
  AlertCircle,
  Eye,
  PlusCircle,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react';
import { SafetyDashboardStats, SafetySubView } from '../../types/safety';

interface SafetyDashboardViewProps {
  stats: SafetyDashboardStats | null;
  loading: boolean;
  onNavigate: (view: SafetySubView) => void;
  onOpenReportIncident: () => void;
  onOpenLogFirstAid: () => void;
  onOpenRecordExam: () => void;
  onOpenReportHazard: () => void;
}

export const SafetyDashboardView: React.FC<SafetyDashboardViewProps> = ({
  stats,
  loading,
  onNavigate,
  onOpenReportIncident,
  onOpenLogFirstAid,
  onOpenRecordExam,
  onOpenReportHazard,
}) => {
  const { selectedCompany } = useCompany();
  return (
    <div className="space-y-6">
      {/* Top Banner: Plant Safety Streak & Pledge */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 p-6 text-white shadow-xl">
        <div className="absolute right-0 top-0 -mr-10 -mt-10 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-300 backdrop-blur-sm border border-emerald-500/30">
              <ShieldCheck className="h-4 w-4" />
              {selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise'} • EHS & Welfare Operations
            </div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-white">
              Zero Harm, Safe Production & Total Employee Welfare
            </h1>
            <p className="max-w-2xl text-sm text-emerald-100/80 leading-relaxed">
              Industrial health safeguards for Injection Moulding, PET manufacturing, and Blow Moulding plants. Active confidential health tracking, factory first aid stations, panel hospital networks, and worker welfare amenities.
            </p>
          </div>

          {/* Safety Streak Counter */}
          <div className="flex flex-col items-center justify-center rounded-xl bg-white/10 p-4 px-6 text-center backdrop-blur-md border border-white/10 shadow-lg min-w-[200px]">
            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-emerald-300">
              <Clock className="h-3.5 w-3.5" /> Days LTI-Free
            </div>
            <div className="my-1 text-4xl lg:text-5xl font-black tracking-tight text-white font-mono">
              {stats?.daysWithoutLostTimeInjury ?? 143}
            </div>
            <span className="text-[11px] text-emerald-200/70">
              Lost Time Injury Free Streak
            </span>
          </div>
        </div>

        {/* Quick Action Bar */}
        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center gap-3">
          <button
            onClick={onOpenReportIncident}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow hover:bg-rose-700 transition"
          >
            <AlertTriangle className="h-4 w-4" />
            Report Incident / Injury
          </button>
          <button
            onClick={onOpenLogFirstAid}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow hover:bg-teal-700 transition"
          >
            <HeartPulse className="h-4 w-4" />
            Log First Aid Treatment
          </button>
          <button
            onClick={onOpenReportHazard}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow hover:bg-amber-700 transition"
          >
            <ShieldAlert className="h-4 w-4" />
            Report Hazard / Near Miss
          </button>
          <button
            onClick={onOpenRecordExam}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow hover:bg-indigo-700 transition"
          >
            <Stethoscope className="h-4 w-4" />
            Record Medical Exam
          </button>
          <button
            onClick={() => onNavigate('claims')}
            className="inline-flex items-center gap-2 rounded-lg bg-white/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/25 transition backdrop-blur-sm"
          >
            <FileText className="h-4 w-4" />
            Review Medical Claims ({stats?.pendingMedicalClaimsCount ?? 0})
          </button>
        </div>
      </div>

      {/* Main KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Medical Fitness */}
        <div
          onClick={() => onNavigate('medical-fitness')}
          className="cursor-pointer group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-emerald-500 hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Medical Fitness Index
            </span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition">
              <Stethoscope className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900">
              {stats?.fitnessCompliancePercent ?? 96}%
            </span>
            <span className="text-xs font-medium text-emerald-600 flex items-center">
              <CheckCircle2 className="h-3.5 w-3.5 mr-0.5 inline" /> Compliant
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 space-y-0.5">
            <p>{stats?.medicallyFitCount ?? 38} Fit • {stats?.fitWithRestrictionsCount ?? 5} With Restrictions</p>
            <p className="text-rose-600 font-medium">{stats?.unfitOrExpiredCount ?? 2} Expired / Requiring Exam</p>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-emerald-600">
            <span>View Fitness Records</span>
            <ArrowUpRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </div>
        </div>

        {/* Card 2: Workplace Incidents */}
        <div
          onClick={() => onNavigate('incidents')}
          className="cursor-pointer group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-rose-500 hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Incidents & LTIs (YTD)
            </span>
            <div className="rounded-lg bg-rose-50 p-2 text-rose-600 group-hover:bg-rose-600 group-hover:text-white transition">
              <Flame className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900">
              {stats?.totalIncidentsYTD ?? 2}
            </span>
            <span className="text-xs font-medium text-slate-500">
              ({stats?.lostTimeInjuriesCount ?? 1} LTI)
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 space-y-0.5">
            <p>0 Fatalities • 1 Minor First-Aid Only</p>
            <p className="text-emerald-600 font-medium">{stats?.capaResolutionRate ?? 100}% CAPA Resolution</p>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-rose-600">
            <span>Incident Investigation Log</span>
            <ArrowUpRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </div>
        </div>

        {/* Card 3: First Aid Readiness */}
        <div
          onClick={() => onNavigate('first-aid')}
          className="cursor-pointer group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-teal-500 hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              First Aid Readiness
            </span>
            <div className="rounded-lg bg-teal-50 p-2 text-teal-600 group-hover:bg-teal-600 group-hover:text-white transition">
              <HeartPulse className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900">
              {stats?.firstAidStationsCount ?? 2}
            </span>
            <span className="text-xs font-medium text-teal-600">
              Active Plant Stations
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 space-y-0.5">
            <p>Certified First Aiders On Duty</p>
            <p className={stats?.lowStockStationsCount ? 'text-amber-600 font-semibold' : 'text-emerald-600 font-medium'}>
              {stats?.lowStockStationsCount ? `${stats.lowStockStationsCount} Station Low Stock` : 'All Stations Fully Stocked'}
            </p>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-teal-600">
            <span>Check Inventory & Logs</span>
            <ArrowUpRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </div>
        </div>

        {/* Card 4: Medical Claims & Panel Care */}
        <div
          onClick={() => onNavigate('claims')}
          className="cursor-pointer group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-500 hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Medical Claims & Panel
            </span>
            <div className="rounded-lg bg-blue-50 p-2 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition">
              <Building2 className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900">
              PKR {(stats?.totalMedicalClaimsAmountPaid ?? 6500).toLocaleString()}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 space-y-0.5">
            <p>{stats?.activePanelHospitalsCount ?? 3} Active Panel Hospitals</p>
            <p className="text-blue-600 font-medium">{stats?.pendingMedicalClaimsCount ?? 1} Claim Awaiting Approval</p>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-blue-600">
            <span>Claims & Hospital MOUs</span>
            <ArrowUpRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </div>
        </div>
      </div>

      {/* Secondary Operational Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Welfare Facilities & Drinking Water Hygiene */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-cyan-100 p-1.5 text-cyan-700">
                <Droplet className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                Welfare Facilities & RO Water
              </h3>
            </div>
            <button
              onClick={() => onNavigate('welfare-facilities')}
              className="text-xs font-medium text-cyan-600 hover:text-cyan-800"
            >
              View All
            </button>
          </div>

          <div className="space-y-3">
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900">RO Drinking Water Plant</p>
                <p className="text-[11px] text-slate-500">Courtyard East Block • 1000 L/hr UV</p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                  TDS: 120 ppm
                </span>
                <p className="text-[10px] text-slate-400 mt-0.5">Tested Oct 28</p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900">Plant Staff Canteen</p>
                <p className="text-[11px] text-slate-500">Admin Annex • Subsidized Meals</p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                  Score: 94%
                </span>
                <p className="text-[10px] text-slate-400 mt-0.5">Hygienic</p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900">Prayer Hall & Ablution Area</p>
                <p className="text-[11px] text-slate-500">Sheikhupura Main Floor</p>
              </div>
              <span className="inline-flex items-center rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-700">
                Operational
              </span>
            </div>
          </div>

          <div className="pt-2">
            <div className="flex items-center justify-between text-xs text-slate-600 bg-cyan-50/60 p-2.5 rounded-lg border border-cyan-100">
              <span className="font-medium">Open Welfare Requests:</span>
              <span className="font-bold text-cyan-800">{stats?.openWelfareRequestsCount ?? 1} Pending Action</span>
            </div>
          </div>
        </div>

        {/* Center Column: PPE Compliance & Specialized Gear */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-amber-100 p-1.5 text-amber-700">
                <HardHat className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                PPE Tracking & Machine Gear
              </h3>
            </div>
            <button
              onClick={() => onNavigate('ppe')}
              className="text-xs font-medium text-amber-600 hover:text-amber-800"
            >
              PPE Register
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
              <span className="text-slate-600">Steel Toe Safety Boots (Euro 40-45)</span>
              <span className="font-bold text-emerald-600">100% Issued</span>
            </div>
            <div className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
              <span className="text-slate-600">3M Noise Earmuffs (Granulator Bay)</span>
              <span className="font-bold text-emerald-600">Active Serialized</span>
            </div>
            <div className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
              <span className="text-slate-600">Kevlar 500°C Forearm Heat Sleeves</span>
              <span className="font-bold text-indigo-600">Machine-Mounted</span>
            </div>
            <div className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
              <span className="text-slate-600">Anti-Scratch Clear Face Shields</span>
              <span className="font-bold text-slate-700">Stocked</span>
            </div>
          </div>

          <div className="rounded-lg bg-amber-50 p-3 border border-amber-200/60">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-800">
                <strong>Asset Module Integration:</strong> Serialized safety gear (Peltor headsets, gas meters) are synced directly with Asset Register for barcode accountability.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Hazards & Near-Miss Intelligence */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-rose-100 p-1.5 text-rose-700">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                Hazards & Near-Miss Watch
              </h3>
            </div>
            <button
              onClick={() => onNavigate('hazards')}
              className="text-xs font-medium text-rose-600 hover:text-rose-800"
            >
              Hazard Register
            </button>
          </div>

          <div className="space-y-3">
            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
              <div className="flex items-center justify-between">
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                  NEAR-MISS • HIGH RISK
                </span>
                <span className="text-[10px] text-slate-400">Oct 25</span>
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-900">
                Forklift Blind Corner Near-Collision
              </p>
              <p className="text-[11px] text-slate-600 line-clamp-1 mt-0.5">
                Aisle 3 transition. Installing parabolic convex mirror.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                  HAZARD • ELECTRICAL
                </span>
                <span className="text-[10px] text-slate-400">Oct 27</span>
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-900">
                Chiller Pump 2 Cable Conduit Loose
              </p>
              <p className="text-[11px] text-slate-600 line-clamp-1 mt-0.5">
                IP66 compression brass gland replacement assigned to maintenance.
              </p>
            </div>
          </div>

          <button
            onClick={onOpenReportHazard}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <PlusCircle className="h-3.5 w-3.5 text-slate-500" />
            Report New Near-Miss or Hazard
          </button>
        </div>
      </div>
    </div>
  );
};
