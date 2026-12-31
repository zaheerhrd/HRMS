import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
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
  ClipboardCheck,
  RefreshCw,
  Sliders,
  Heart,
  GraduationCap,
} from 'lucide-react';
import {
  SafetySubView,
  SafetyDashboardStats,
  EmployeeMedicalRecord,
  WorkplaceIncident,
  IncidentInvestigation,
  SafetyCapa,
  FirstAidStation,
  FirstAidIncidentLog,
  MedicalClaim,
  MedicalProvider,
  SafetyTrainingSchedule,
  PpeAssignment,
  WelfareFacility,
  EmployeeWelfareRequest,
  SafetyInspection,
  WorkplaceHazard,
} from '../../types/safety';
import { SafetyDashboardView } from './SafetyDashboardView';
import { MedicalRecordsView } from './MedicalRecordsView';
import { WorkplaceIncidentsView } from './WorkplaceIncidentsView';
import { IncidentInvestigationModal } from './IncidentInvestigationModal';
import { AddIncidentModal } from './AddIncidentModal';
import { FirstAidManagementView } from './FirstAidManagementView';
import { MedicalClaimsView } from './MedicalClaimsView';
import { HospitalClinicsView } from './HospitalClinicsView';
import { SafetyTrainingView } from './SafetyTrainingView';
import { PpeManagementView } from './PpeManagementView';
import { WelfareFacilitiesView } from './WelfareFacilitiesView';
import { WelfareRequestsView } from './WelfareRequestsView';
import { SafetyInspectionsView } from './SafetyInspectionsView';
import { HazardReportingView } from './HazardReportingView';
import { SafetyReportsView } from './SafetyReportsView';
import { SafetySettingsView } from './SafetySettingsView';

interface SafetyManagementViewProps {
  currentCompanyId?: string;
  initialSubView?: SafetySubView;
}

export const SafetyManagementView: React.FC<SafetyManagementViewProps> = ({
  currentCompanyId,
  initialSubView = 'dashboard',
}) => {
  const { currentUser, canAccessView, authFetch } = useAuth();
  const { selectedCompany, selectedCompanyId, companies } = useCompany();
  const effectiveCompanyId = currentCompanyId || selectedCompany?.id || selectedCompanyId || companies[0]?.id || '';
  const [subView, setSubView] = useState<SafetySubView>(initialSubView);
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);

  const navTabs = useMemo<Array<{ id: SafetySubView; label: string }>>(() => [
    { id: 'dashboard', label: 'EHS Dashboard' },
    { id: 'medical-records', label: 'Medical Examinations' },
    { id: 'incidents', label: 'Incidents & Injuries' },
    { id: 'first-aid', label: 'First Aid Stations & Kits' },
    { id: 'claims', label: 'Medical Reimbursements' },
    { id: 'providers', label: 'Panel Hospitals' },
    { id: 'safety-training', label: 'Safety Training Drills' },
    { id: 'ppe', label: 'PPE Gear Register' },
    { id: 'welfare-facilities', label: 'Welfare & RO Water' },
    { id: 'welfare-requests', label: 'Welfare Requests' },
    { id: 'inspections', label: 'Safety Walkthroughs' },
    { id: 'hazards', label: 'Hazards & Near-Misses' },
    { id: 'reports', label: 'Statutory Reports (Form 24)' },
    { id: 'settings', label: 'Safety Settings' },
  ], []);

  const toViewKey = (id: SafetySubView): string =>
    id === 'safety-training' ? 'safety-training' : `safety-${id}`;

  const visibleTabs = useMemo(
    () => filterAccessibleTabs(currentUser, navTabs, (t) => toViewKey(t.id)),
    [currentUser, navTabs]
  );

  const resolvedSubView: SafetySubView = useMemo(() => {
    if (canAccessView(toViewKey(subView))) return subView;
    return visibleTabs[0]?.id || subView;
  }, [subView, visibleTabs, canAccessView]);

  useEffect(() => {
    if (initialSubView) {
      setSubView(initialSubView);
    }
  }, [initialSubView]);

  useEffect(() => {
    if (resolvedSubView !== subView && canAccessView(toViewKey(resolvedSubView))) {
      setSubView(resolvedSubView);
    }
  }, [resolvedSubView, subView, canAccessView]);

  // Data states
  const [stats, setStats] = useState<SafetyDashboardStats | null>(null);
  const [medicalRecords, setMedicalRecords] = useState<EmployeeMedicalRecord[]>([]);
  const [incidents, setIncidents] = useState<WorkplaceIncident[]>([]);
  const [capas, setCapas] = useState<SafetyCapa[]>([]);
  const [firstAidStations, setFirstAidStations] = useState<FirstAidStation[]>([]);
  const [firstAidLogs, setFirstAidLogs] = useState<FirstAidIncidentLog[]>([]);
  const [claims, setClaims] = useState<MedicalClaim[]>([]);
  const [providers, setProviders] = useState<MedicalProvider[]>([]);
  const [trainingSchedules, setTrainingSchedules] = useState<SafetyTrainingSchedule[]>([]);
  const [ppeAssignments, setPpeAssignments] = useState<PpeAssignment[]>([]);
  const [welfareFacilities, setWelfareFacilities] = useState<WelfareFacility[]>([]);
  const [welfareRequests, setWelfareRequests] = useState<EmployeeWelfareRequest[]>([]);
  const [safetyInspections, setSafetyInspections] = useState<SafetyInspection[]>([]);
  const [hazards, setHazards] = useState<WorkplaceHazard[]>([]);

  // Modals
  const [reportIncidentOpen, setReportIncidentOpen] = useState(false);
  const [investigationModalOpen, setInvestigationModalOpen] = useState(false);
  const [selectedIncidentForRca, setSelectedIncidentForRca] = useState<WorkplaceIncident | null>(null);
  const [recordExamOpen, setRecordExamOpen] = useState(false);
  const [logFirstAidOpen, setLogFirstAidOpen] = useState(false);
  const [reportHazardOpen, setReportHazardOpen] = useState(false);
  const [submitClaimOpen, setSubmitClaimOpen] = useState(false);
  const [reviewClaimModalOpen, setReviewClaimModalOpen] = useState(false);
  const [selectedClaimToReview, setSelectedClaimToReview] = useState<MedicalClaim | null>(null);

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  const loadAllData = async () => {
    setLoading(true);
    try {
      const q = effectiveCompanyId ? `?companyId=${encodeURIComponent(effectiveCompanyId)}` : '';

      const [
        statsRes,
        medRes,
        incRes,
        fasRes,
        falRes,
        clmRes,
        prvRes,
        trnRes,
        ppeRes,
        welRes,
        reqRes,
        insRes,
        hazRes,
      ] = await Promise.all([
        authFetch(`/api/safety/dashboard-stats${q}`).then((r) => r.json()),
        authFetch(`/api/safety/medical-records${q}`).then((r) => r.json()),
        authFetch(`/api/safety/incidents${q}`).then((r) => r.json()),
        authFetch(`/api/safety/first-aid-stations${q}`).then((r) => r.json()),
        authFetch(`/api/safety/first-aid-logs${q}`).then((r) => r.json()),
        authFetch(`/api/safety/medical-claims${q}`).then((r) => r.json()),
        authFetch(`/api/safety/medical-providers${q}`).then((r) => r.json()),
        authFetch(`/api/safety/training-schedules${q}`).then((r) => r.json()),
        authFetch(`/api/safety/ppe-assignments${q}`).then((r) => r.json()),
        authFetch(`/api/safety/welfare-facilities${q}`).then((r) => r.json()),
        authFetch(`/api/safety/welfare-requests${q}`).then((r) => r.json()),
        authFetch(`/api/safety/safety-inspections${q}`).then((r) => r.json()),
        authFetch(`/api/safety/hazards${q}`).then((r) => r.json()),
      ]);

      if (statsRes.success) setStats(statsRes.stats);
      if (medRes.success) setMedicalRecords(medRes.records);
      if (incRes.success) setIncidents(incRes.incidents);
      if (fasRes.success) setFirstAidStations(fasRes.stations);
      if (falRes.success) setFirstAidLogs(falRes.logs);
      if (clmRes.success) setClaims(clmRes.claims);
      if (prvRes.success) setProviders(prvRes.providers);
      if (trnRes.success) setTrainingSchedules(trnRes.schedules);
      if (ppeRes.success) setPpeAssignments(ppeRes.assignments);
      if (welRes.success) setWelfareFacilities(welRes.facilities);
      if (reqRes.success) setWelfareRequests(reqRes.requests);
      if (insRes.success) setSafetyInspections(insRes.inspections);
      if (hazRes.success) setHazards(hazRes.hazards);
    } catch (err) {
      console.error('Error loading safety data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [effectiveCompanyId]);

  const handleCreateIncident = async (payload: any) => {
    const res = await authFetch('/api/safety/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        companyId: payload.companyId || effectiveCompanyId || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to file incident report.');
    }
    showNotification('Incident report filed successfully.');
    await loadAllData();
  };

  const handleSaveInvestigation = async (payload: any) => {
    const res = await authFetch('/api/safety/investigations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to save investigation report.');
    }
    showNotification('Investigation report saved and incident updated.');
    await loadAllData();
  };

  return (
    <div className="min-h-screen bg-slate-50/60 pb-12">
      {/* Top Header Bar */}
      <div className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black tracking-tight text-slate-900">
                Health, Safety & Welfare Management
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise'} • Integrated EHS, Medical Records & Plant Amenities
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadAllData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-sm"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {notification && (
          <div className="mt-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {notification}
          </div>
        )}

        {/* Navigation Tabs Bar */}
        {visibleTabs.length > 0 && (
          <div className="mt-4 flex space-x-1 overflow-x-auto border-t border-slate-100 pt-3 text-xs scrollbar-none">
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSubView(tab.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 font-medium transition ${
                  resolvedSubView === tab.id
                    ? 'bg-teal-700 text-white font-bold shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Subview Container */}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {resolvedSubView === 'dashboard' && canAccessView('safety-dashboard') && (
          <SafetyDashboardView
            stats={stats}
            loading={loading}
            onNavigate={(v) => setSubView(v)}
            onOpenReportIncident={() => setReportIncidentOpen(true)}
            onOpenLogFirstAid={() => setSubView('first-aid')}
            onOpenRecordExam={() => setSubView('medical-records')}
            onOpenReportHazard={() => setSubView('hazards')}
          />
        )}

        {resolvedSubView === 'medical-records' && canAccessView('safety-medical-records') && (
          <MedicalRecordsView
            records={medicalRecords}
            loading={loading}
            onRefresh={loadAllData}
            onOpenRecordExam={() => showNotification('Opening exam form... (Available on Medical Records view)')}
          />
        )}

        {resolvedSubView === 'medical-fitness' && canAccessView('safety-medical-fitness') && (
          <MedicalRecordsView
            records={medicalRecords}
            loading={loading}
            onRefresh={loadAllData}
            onOpenRecordExam={() => showNotification('Opening exam form...')}
          />
        )}

        {resolvedSubView === 'incidents' && canAccessView('safety-incidents') && (
          <WorkplaceIncidentsView
            incidents={incidents}
            loading={loading}
            onRefresh={loadAllData}
            onOpenReportIncident={() => setReportIncidentOpen(true)}
            onSelectInvestigation={(inc) => {
              setSelectedIncidentForRca(inc);
              setInvestigationModalOpen(true);
            }}
            onAddCapa={(inc) => {
              showNotification(`Assigning CAPA for ${inc.incidentReference}...`);
            }}
          />
        )}

        {resolvedSubView === 'first-aid' && canAccessView('safety-first-aid') && (
          <FirstAidManagementView
            stations={firstAidStations}
            logs={firstAidLogs}
            loading={loading}
            onRefresh={loadAllData}
            onOpenLogFirstAid={() => showNotification('Use Log First Aid Treatment button on station card')}
            onOpenAddStation={() => showNotification('Adding new First Aid Station...')}
          />
        )}

        {resolvedSubView === 'claims' && canAccessView('safety-claims') && (
          <MedicalClaimsView
            claims={claims}
            loading={loading}
            onRefresh={loadAllData}
            onOpenSubmitClaim={() => showNotification('Submitting new medical claim...')}
            onReviewClaim={(c) => {
              setSelectedClaimToReview(c);
              showNotification(`Reviewing claim ${c.claimReference}`);
            }}
          />
        )}

        {resolvedSubView === 'providers' && canAccessView('safety-providers') && (
          <HospitalClinicsView
            providers={providers}
            loading={loading}
            onRefresh={loadAllData}
            onOpenAddProvider={() => showNotification('Adding panel healthcare provider...')}
          />
        )}

        {resolvedSubView === 'safety-training' && canAccessView('safety-training') && (
          <SafetyTrainingView
            schedules={trainingSchedules}
            loading={loading}
            onRefresh={loadAllData}
            onOpenScheduleTraining={() => showNotification('Scheduling safety training drill...')}
          />
        )}

        {resolvedSubView === 'ppe' && canAccessView('safety-ppe') && (
          <PpeManagementView
            assignments={ppeAssignments}
            loading={loading}
            onRefresh={loadAllData}
            onOpenIssuePpe={() => showNotification('Issuing safety gear...')}
          />
        )}

        {resolvedSubView === 'welfare-facilities' && canAccessView('safety-welfare-facilities') && (
          <WelfareFacilitiesView
            facilities={welfareFacilities}
            loading={loading}
            onRefresh={loadAllData}
            onOpenAddFacility={() => showNotification('Adding welfare facility...')}
            onOpenInspectFacility={(fac) => showNotification(`Logging inspection for ${fac.facilityName}...`)}
          />
        )}

        {resolvedSubView === 'welfare-requests' && canAccessView('safety-welfare-requests') && (
          <WelfareRequestsView
            requests={welfareRequests}
            loading={loading}
            onRefresh={loadAllData}
            onOpenNewRequest={() => showNotification('Submitting welfare assistance request...')}
            onResolveRequest={(r) => showNotification(`Resolving welfare request ${r.requestReference}...`)}
          />
        )}

        {resolvedSubView === 'inspections' && canAccessView('safety-inspections') && (
          <SafetyInspectionsView
            inspections={safetyInspections}
            loading={loading}
            onRefresh={loadAllData}
            onOpenNewInspection={() => showNotification('Starting safety walkthrough...')}
          />
        )}

        {resolvedSubView === 'hazards' && canAccessView('safety-hazards') && (
          <HazardReportingView
            hazards={hazards}
            loading={loading}
            onRefresh={loadAllData}
            onOpenReportHazard={() => showNotification('Reporting hazard / near-miss...')}
            onUpdateStatus={async (h, status) => {
              await authFetch(`/api/safety/hazards/${h.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status }),
              });
              showNotification(`Hazard ${h.reportReference} marked as ${status}.`);
              loadAllData();
            }}
          />
        )}

        {resolvedSubView === 'reports' && canAccessView('safety-reports') && <SafetyReportsView stats={stats} />}

        {resolvedSubView === 'settings' && canAccessView('safety-settings') && <SafetySettingsView />}
      </div>

      {/* Modals */}
      <AddIncidentModal
        isOpen={reportIncidentOpen}
        onClose={() => setReportIncidentOpen(false)}
        onSubmit={handleCreateIncident}
        companyId={effectiveCompanyId}
      />

      <IncidentInvestigationModal
        incident={selectedIncidentForRca}
        isOpen={investigationModalOpen}
        onClose={() => {
          setInvestigationModalOpen(false);
          setSelectedIncidentForRca(null);
        }}
        onSubmit={handleSaveInvestigation}
      />
    </div>
  );
};
