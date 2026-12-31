import React, { useState, useEffect } from 'react';
import {
  Scale,
  LayoutDashboard,
  Layers,
  Send,
  FileText,
  Shield,
  Calendar,
  AlertTriangle,
  ShieldAlert,
  History,
  BarChart3,
  Settings,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { DisciplineSubView } from './types.ts';
import type { DisciplineCase, DisciplineMisconductCategory, DisciplineDashboardStats } from '../../types/discipline.ts';

import { DisciplineDashboardView } from './DisciplineDashboardView.tsx';
import { DisciplinaryCasesView } from './DisciplinaryCasesView.tsx';
import { MisconductCategoriesView } from './MisconductCategoriesView.tsx';
import { ShowCauseNoticesView } from './ShowCauseNoticesView.tsx';
import { EmployeeResponsesView } from './EmployeeResponsesView.tsx';
import { DisciplineInvestigationsView } from './DisciplineInvestigationsView.tsx';
import { HearingsView } from './HearingsView.tsx';
import { DisciplinaryDecisionsView } from './DisciplinaryDecisionsView.tsx';
import { WarningsView } from './WarningsView.tsx';
import { PenaltiesView } from './PenaltiesView.tsx';
import { DisciplineAppealsView } from './DisciplineAppealsView.tsx';
import { DisciplineHistoryView } from './DisciplineHistoryView.tsx';
import { DisciplineReportsView } from './DisciplineReportsView.tsx';
import { DisciplineSettingsView } from './DisciplineSettingsView.tsx';

import { InitiateCaseModal } from './InitiateCaseModal.tsx';
import { CaseDossierModal } from './CaseDossierModal.tsx';
import { IssueShowCauseModal } from './IssueShowCauseModal.tsx';
import { RecordResponseModal } from './RecordResponseModal.tsx';
import { RecordDecisionModal } from './RecordDecisionModal.tsx';

interface DisciplineManagementViewProps {
  currentSubView?: DisciplineSubView;
  onNavigateSubView: (view: DisciplineSubView) => void;
}

export const DisciplineManagementView: React.FC<DisciplineManagementViewProps> = ({
  currentSubView = 'dashboard',
  onNavigateSubView,
}) => {
  const { authFetch, currentUser } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [cases, setCases] = useState<DisciplineCase[]>([]);
  const [categories, setCategories] = useState<DisciplineMisconductCategory[]>([]);
  const [stats, setStats] = useState<DisciplineDashboardStats | null>(null);
  const [loading, setLoading] = useState(false);

  // Modals state
  const [showInitiateModal, setShowInitiateModal] = useState(false);
  const [selectedCaseForDossier, setSelectedCaseForDossier] = useState<string | null>(null);
  const [showShowCauseModal, setShowShowCauseModal] = useState(false);
  const [showResponseModal, setShowResponseModal] = useState(false);
  const [showDecisionModal, setShowDecisionModal] = useState(false);
  const [activeCaseItem, setActiveCaseItem] = useState<DisciplineCase | null>(null);

  useEffect(() => {
    fetchData();
  }, [selectedCompanyId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const companyQuery = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';

      const [casesRes, catsRes, statsRes] = await Promise.all([
        authFetch(`/api/discipline/cases${companyQuery}`),
        authFetch(`/api/discipline/categories${companyQuery}`),
        authFetch(`/api/discipline/dashboard-stats${companyQuery}`),
      ]);

      if (casesRes.ok) {
        const cData = await casesRes.json();
        setCases(cData.data || []);
      }
      if (catsRes.ok) {
        const catData = await catsRes.json();
        setCategories(catData.data || []);
      }
      if (statsRes.ok) {
        const sData = await statsRes.json();
        setStats(sData.data || null);
      }
    } catch (err) {
      console.error('Failed to load discipline data:', err);
    } finally {
      setLoading(false);
    }
  };

  const openDossier = (caseItem: DisciplineCase) => {
    setSelectedCaseForDossier(caseItem.id);
  };

  const openShowCause = (caseItem: DisciplineCase) => {
    setActiveCaseItem(caseItem);
    setShowShowCauseModal(true);
  };

  const openResponse = (caseItem: DisciplineCase) => {
    setActiveCaseItem(caseItem);
    setShowResponseModal(true);
  };

  const openDecision = (caseItem: DisciplineCase) => {
    setActiveCaseItem(caseItem);
    setShowDecisionModal(true);
  };

  const navTabs: { key: DisciplineSubView; label: string; icon: any }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'cases', label: 'Cases Ledger', icon: Scale },
    { key: 'violations', label: 'Misconduct Standards', icon: Layers },
    { key: 'notices', label: 'Show Cause Notices', icon: Send },
    { key: 'responses', label: 'Employee Responses', icon: FileText },
    { key: 'investigations', label: 'Investigations', icon: Shield },
    { key: 'hearings', label: 'Hearings', icon: Calendar },
    { key: 'decisions', label: 'Decisions', icon: Scale },
    { key: 'warnings', label: 'Warnings', icon: AlertTriangle },
    { key: 'penalties', label: 'Penalties & Actions', icon: ShieldAlert },
    { key: 'appeals', label: 'Appeals', icon: Scale },
    { key: 'history', label: 'Disciplinary History', icon: History },
    { key: 'reports', label: 'Reports', icon: BarChart3 },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  const visibleNavTabs = filterAccessibleTabs(currentUser, navTabs, (tab) => `discipline-${tab.key}`);
  const resolvedSubView = visibleNavTabs.some((tab) => tab.key === currentSubView)
    ? currentSubView
    : visibleNavTabs[0]?.key;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== currentSubView) {
      onNavigateSubView(resolvedSubView);
    }
  }, [resolvedSubView, currentSubView]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Title Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-linear-to-tr from-red-600 to-indigo-600 flex items-center justify-center text-white shadow-md">
            <Scale className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-white tracking-tight">Discipline & Disciplinary Management</h1>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Auditable, due-process legal workflow covering show cause notices, inquiries, formal hearings, warnings, and appeals
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={fetchData}
            title="Refresh Data"
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={() => setShowInitiateModal(true)}
            className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Initiate Disciplinary Case</span>
          </button>
        </div>
      </div>

      {/* Submenu Navigation Tabs */}
      {visibleNavTabs.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-1.5 shadow-xs overflow-x-auto custom-scrollbar">
          <div className="flex items-center gap-1 min-w-max">
            {visibleNavTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedSubView === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => onNavigateSubView(tab.key)}
                  className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                    isActive
                      ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-view Content Switch */}
      <div>
        {resolvedSubView === 'dashboard' && (
          <DisciplineDashboardView
            stats={stats}
            cases={cases}
            onNavigateSubView={onNavigateSubView}
            onOpenCase={openDossier}
            onInitiateCase={() => setShowInitiateModal(true)}
          />
        )}

        {resolvedSubView === 'cases' && (
          <DisciplinaryCasesView
            cases={cases}
            categories={categories}
            onOpenCase={openDossier}
            onInitiateCase={() => setShowInitiateModal(true)}
            onOpenShowCause={openShowCause}
            onOpenDecision={openDecision}
          />
        )}

        {resolvedSubView === 'violations' && (
          <MisconductCategoriesView
            categories={categories}
            onRefresh={fetchData}
          />
        )}

        {resolvedSubView === 'notices' && (
          <ShowCauseNoticesView
            onOpenCase={openDossier}
            onRefreshParent={fetchData}
          />
        )}

        {resolvedSubView === 'responses' && (
          <EmployeeResponsesView />
        )}

        {resolvedSubView === 'investigations' && (
          <DisciplineInvestigationsView />
        )}

        {resolvedSubView === 'hearings' && (
          <HearingsView />
        )}

        {resolvedSubView === 'decisions' && (
          <DisciplinaryDecisionsView />
        )}

        {resolvedSubView === 'warnings' && (
          <WarningsView />
        )}

        {resolvedSubView === 'penalties' && (
          <PenaltiesView />
        )}

        {resolvedSubView === 'appeals' && (
          <DisciplineAppealsView />
        )}

        {resolvedSubView === 'history' && (
          <DisciplineHistoryView />
        )}

        {resolvedSubView === 'reports' && (
          <DisciplineReportsView
            stats={stats}
            cases={cases}
          />
        )}

        {resolvedSubView === 'settings' && (
          <DisciplineSettingsView />
        )}
      </div>

      {/* Modals */}
      <InitiateCaseModal
        isOpen={showInitiateModal}
        onClose={() => setShowInitiateModal(false)}
        onSuccess={fetchData}
        categories={categories}
      />

      <CaseDossierModal
        isOpen={Boolean(selectedCaseForDossier)}
        onClose={() => setSelectedCaseForDossier(null)}
        caseId={selectedCaseForDossier}
        onRefreshParent={fetchData}
        onOpenShowCause={openShowCause}
        onOpenResponse={openResponse}
        onOpenDecision={openDecision}
      />

      <IssueShowCauseModal
        isOpen={showShowCauseModal}
        onClose={() => setShowShowCauseModal(false)}
        onSuccess={fetchData}
        disciplineCase={activeCaseItem}
      />

      <RecordResponseModal
        isOpen={showResponseModal}
        onClose={() => setShowResponseModal(false)}
        onSuccess={fetchData}
        disciplineCase={activeCaseItem}
      />

      <RecordDecisionModal
        isOpen={showDecisionModal}
        onClose={() => setShowDecisionModal(false)}
        onSuccess={fetchData}
        disciplineCase={activeCaseItem}
      />
    </div>
  );
};
