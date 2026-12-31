import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  UserMinus,
  LayoutDashboard,
  FileText,
  Clock,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Building2,
  DollarSign,
  Award,
  BarChart3,
  Settings,
  Plus,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  Send,
  MessageSquare,
  CreditCard,
  RotateCcw,
  Calendar,
  XCircle,
  FileCheck2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { SeparationSubView } from './types.ts';
import type {
  SeparationCase,
  SeparationDashboardStats,
  SeparationFinalSettlement,
  SeparationType,
} from '../../types/separation.ts';

import { SeparationDashboardView } from './SeparationDashboardView.tsx';
import { SeparationCasesView } from './SeparationCasesView.tsx';
import { ResignationsView } from './ResignationsView.tsx';
import { DepartmentalClearanceView } from './DepartmentalClearanceView.tsx';
import { FinalSettlementsView } from './FinalSettlementsView.tsx';
import { ServiceCertificatesView } from './ServiceCertificatesView.tsx';
import { SeparationReportsView } from './SeparationReportsView.tsx';
import { SeparationSettingsView } from './SeparationSettingsView.tsx';

import { InitiateSeparationModal } from './InitiateSeparationModal.tsx';
import { SeparationCaseDossierModal } from './SeparationCaseDossierModal.tsx';
import { CalculateSettlementModal } from './CalculateSettlementModal.tsx';
import { RecordSettlementPaymentModal } from './RecordSettlementPaymentModal.tsx';
import { GenerateCertificateModal } from './GenerateCertificateModal.tsx';
import { ExitInterviewModal } from './ExitInterviewModal.tsx';

interface SeparationManagementViewProps {
  currentSubView?: SeparationSubView;
  onNavigateSubView: (view: SeparationSubView) => void;
}

export const SeparationManagementView: React.FC<SeparationManagementViewProps> = ({
  currentSubView = 'dashboard',
  onNavigateSubView,
}) => {
  const { authFetch, currentUser } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [cases, setCases] = useState<SeparationCase[]>([]);
  const [stats, setStats] = useState<SeparationDashboardStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [settlementsRefreshKey, setSettlementsRefreshKey] = useState(0);

  // Modals state
  const [showInitiateModal, setShowInitiateModal] = useState(false);
  const [selectedCaseForDossier, setSelectedCaseForDossier] = useState<string | null>(null);
  const [showCalculateModal, setShowCalculateModal] = useState(false);
  const [activeCaseForCalculate, setActiveCaseForCalculate] = useState<SeparationCase | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [activeSettlementForPayment, setActiveSettlementForPayment] = useState<SeparationFinalSettlement | null>(null);
  const [showCertificateModal, setShowCertificateModal] = useState(false);
  const [activeCaseForCertificate, setActiveCaseForCertificate] = useState<SeparationCase | null>(null);
  const [showExitInterviewModal, setShowExitInterviewModal] = useState(false);
  const [activeCaseForExitInterview, setActiveCaseForExitInterview] = useState<SeparationCase | null>(null);

  // Sub-navigation horizontal scroll controls
  const tabsScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateTabScrollState = useCallback(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  const scrollTabsBy = (delta: number) => {
    const el = tabsScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompanyId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const companyQuery = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';

      const [casesRes, statsRes] = await Promise.all([
        authFetch(`/api/separation/cases${companyQuery}`),
        authFetch(`/api/separation/dashboard-stats${companyQuery}`),
      ]);

      if (casesRes.ok) {
        const cData = await casesRes.json();
        setCases(cData.data || []);
      }
      if (statsRes.ok) {
        const sData = await statsRes.json();
        setStats(sData.data || null);
      }
    } catch (err) {
      console.error('Failed to load separation data:', err);
    } finally {
      setLoading(false);
      setSettlementsRefreshKey((k) => k + 1);
    }
  };

  const openDossier = (caseItem: SeparationCase) => {
    setSelectedCaseForDossier(caseItem.id);
  };

  const subNavItems: { id: SeparationSubView; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'dashboard', label: '1. Dashboard', icon: LayoutDashboard },
    { id: 'resignations', label: '2. Resignations', icon: FileText },
    { id: 'cases', label: '3. All Cases', icon: UserMinus },
    { id: 'notice-period', label: '4. Notice Period', icon: Clock },
    { id: 'early-release', label: '5. Early Release', icon: Send },
    { id: 'in-lieu', label: '6. Salary in Lieu', icon: DollarSign },
    { id: 'terminations', label: '7. Terminations', icon: XCircle },
    { id: 'dismissals', label: '8. Dismissals', icon: AlertTriangle },
    { id: 'retirements', label: '9. Retirements', icon: Calendar },
    { id: 'contract-expiry', label: '10. Contract Expiry', icon: FileCheck2 },
    { id: 'position-abolition', label: '11. Position Abolition', icon: Layers },
    { id: 'exit-interviews', label: '12. Exit Interviews', icon: MessageSquare },
    { id: 'clearance', label: '13. Clearance', icon: ShieldCheck },
    { id: 'asset-recovery', label: '14. Asset Recovery', icon: RotateCcw },
    { id: 'settlements', label: '15. Final Settlements', icon: DollarSign },
    { id: 'settlement-payments', label: '16. Payments', icon: CreditCard },
    { id: 'certificates', label: '17. Certificates', icon: Award },
    { id: 'history', label: '18. Exit History', icon: CheckCircle2 },
    { id: 'reports', label: '19. Reports', icon: BarChart3 },
    { id: 'settings', label: '20. Settings', icon: Settings },
  ];

  const visibleSubNavItems = filterAccessibleTabs(
    currentUser,
    subNavItems,
    (item) => `separation-${item.id}`
  );
  const resolvedSubView = visibleSubNavItems.some((item) => item.id === currentSubView)
    ? currentSubView
    : visibleSubNavItems[0]?.id;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== currentSubView) {
      onNavigateSubView(resolvedSubView);
    }
  }, [resolvedSubView, currentSubView]);

  useEffect(() => {
    updateTabScrollState();
    const el = tabsScrollRef.current;
    if (!el) return;
    const handleResize = () => updateTabScrollState();
    el.addEventListener('scroll', updateTabScrollState, { passive: true });
    window.addEventListener('resize', handleResize);
    return () => {
      el.removeEventListener('scroll', updateTabScrollState);
      window.removeEventListener('resize', handleResize);
    };
  }, [updateTabScrollState, visibleSubNavItems.length]);

  useEffect(() => {
    const el = tabsScrollRef.current;
    if (!el || !resolvedSubView) return;
    const activeBtn = el.querySelector(`[data-sep-tab="${resolvedSubView}"]`) as HTMLElement | null;
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
    const timer = window.setTimeout(updateTabScrollState, 300);
    return () => window.clearTimeout(timer);
  }, [resolvedSubView, updateTabScrollState]);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Banner and Navigation Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 shadow-2xs">
            <UserMinus className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Employee Lifecycle & Separation Management
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Governed workflows for resignations, notice periods, departmental clearances, asset handovers, final dues settlements, and experience certificates.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors disabled:opacity-50"
            title="Refresh separation data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={() => setShowInitiateModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Initiate Separation</span>
          </button>
        </div>
      </div>

      {/* Subviews Navigation Tabs */}
      {visibleSubNavItems.length > 0 && (
        <div className="flex items-center gap-1.5 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => scrollTabsBy(-240)}
            disabled={!canScrollLeft}
            aria-label="Scroll tabs left"
            title="Scroll tabs left"
            className="shrink-0 w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={tabsScrollRef}
            className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto pb-1.5 custom-scrollbar scroll-smooth"
          >
            {visibleSubNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = resolvedSubView === item.id;
              const badgeCount =
                item.id === 'resignations' ? stats?.pendingResignations ?? 0 : 0;
              return (
                <button
                  key={item.id}
                  data-sep-tab={item.id}
                  onClick={() => onNavigateSubView(item.id)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                        isActive ? 'bg-white text-amber-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollTabsBy(240)}
            disabled={!canScrollRight}
            aria-label="Scroll tabs right"
            title="Scroll tabs right"
            className="shrink-0 w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Subview Content */}
      {resolvedSubView === 'dashboard' && (
        <SeparationDashboardView
          stats={stats}
          cases={cases}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
          onNavigateSubView={onNavigateSubView}
        />
      )}

      {resolvedSubView === 'resignations' && (
        <ResignationsView onRefreshCases={fetchData} />
      )}

      {resolvedSubView === 'cases' && (
        <SeparationCasesView
          cases={cases}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
        />
      )}

      {resolvedSubView === 'notice-period' && (
        <SeparationCasesView
          cases={cases.filter((c) => c.status === 'NOTICE_PERIOD')}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
        />
      )}

      {resolvedSubView === 'early-release' && (
        <SeparationCasesView
          cases={cases.filter((c) => c.earlyReleaseRequested)}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
        />
      )}

      {resolvedSubView === 'in-lieu' && (
        <SeparationCasesView
          cases={cases.filter((c) => c.salaryInLieuApplicable)}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
        />
      )}

      {resolvedSubView === 'terminations' && (
        <SeparationCasesView
          cases={cases.filter((c) => c.separationType === 'TERMINATION')}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
          filterType="TERMINATION"
        />
      )}

      {resolvedSubView === 'dismissals' && (
        <SeparationCasesView
          cases={cases.filter((c) => c.separationType === 'DISMISSAL')}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
          filterType="DISMISSAL"
        />
      )}

      {resolvedSubView === 'retirements' && (
        <SeparationCasesView
          cases={cases.filter((c) => c.separationType === 'RETIREMENT')}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
          filterType="RETIREMENT"
        />
      )}

      {resolvedSubView === 'contract-expiry' && (
        <SeparationCasesView
          cases={cases.filter((c) => c.separationType === 'CONTRACT_EXPIRY')}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
          filterType="CONTRACT_EXPIRY"
        />
      )}

      {resolvedSubView === 'position-abolition' && (
        <SeparationCasesView
          cases={cases.filter((c) => c.separationType === 'POSITION_ABOLITION')}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
          filterType="POSITION_ABOLITION"
        />
      )}

      {resolvedSubView === 'exit-interviews' && (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900">
            <h3 className="font-bold text-sm mb-1 flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-amber-600" />
              Exit Interviews Register & Feedback
            </h3>
            <p>
              Select any separation case to conduct, review, or print structured exit interview feedback.
            </p>
          </div>
          <SeparationCasesView
            cases={cases}
            onOpenCase={(caseItem) => {
              setActiveCaseForExitInterview(caseItem);
              setShowExitInterviewModal(true);
            }}
            onInitiateCase={() => setShowInitiateModal(true)}
          />
        </div>
      )}

      {resolvedSubView === 'clearance' && (
        <DepartmentalClearanceView />
      )}

      {resolvedSubView === 'asset-recovery' && (
        <DepartmentalClearanceView />
      )}

      {resolvedSubView === 'settlements' && (
        <FinalSettlementsView
          refreshKey={settlementsRefreshKey}
          onOpenCase={(caseId) => setSelectedCaseForDossier(caseId)}
          onOpenRecordPayment={(settlement) => {
            setActiveSettlementForPayment(settlement);
            setShowPaymentModal(true);
          }}
        />
      )}

      {resolvedSubView === 'settlement-payments' && (
        <FinalSettlementsView
          refreshKey={settlementsRefreshKey}
          onOpenCase={(caseId) => setSelectedCaseForDossier(caseId)}
          onOpenRecordPayment={(settlement) => {
            setActiveSettlementForPayment(settlement);
            setShowPaymentModal(true);
          }}
        />
      )}

      {resolvedSubView === 'certificates' && (
        <ServiceCertificatesView />
      )}

      {resolvedSubView === 'history' && (
        <SeparationCasesView
          cases={cases.filter((c) => c.status === 'COMPLETED')}
          onOpenCase={openDossier}
          onInitiateCase={() => setShowInitiateModal(true)}
        />
      )}

      {resolvedSubView === 'reports' && (
        <SeparationReportsView stats={stats} cases={cases} />
      )}

      {resolvedSubView === 'settings' && (
        <SeparationSettingsView />
      )}

      {/* Modals */}
      <InitiateSeparationModal
        isOpen={showInitiateModal}
        onClose={() => setShowInitiateModal(false)}
        onSuccess={() => {
          setShowInitiateModal(false);
          fetchData();
        }}
      />

      <SeparationCaseDossierModal
        caseId={selectedCaseForDossier}
        isOpen={!!selectedCaseForDossier}
        onClose={() => setSelectedCaseForDossier(null)}
        onRefresh={fetchData}
        onOpenCalculateSettlement={(caseItem) => {
          setActiveCaseForCalculate(caseItem);
          setShowCalculateModal(true);
        }}
        onOpenRecordPayment={(settlement) => {
          setActiveSettlementForPayment(settlement);
          setShowPaymentModal(true);
        }}
        onOpenCertificate={(caseItem) => {
          setActiveCaseForCertificate(caseItem);
          setShowCertificateModal(true);
        }}
        onOpenExitInterview={(caseItem) => {
          setActiveCaseForExitInterview(caseItem);
          setShowExitInterviewModal(true);
        }}
      />

      <CalculateSettlementModal
        caseItem={activeCaseForCalculate}
        isOpen={showCalculateModal}
        onClose={() => {
          setShowCalculateModal(false);
          setActiveCaseForCalculate(null);
        }}
        onSuccess={() => {
          setShowCalculateModal(false);
          setActiveCaseForCalculate(null);
          fetchData();
        }}
      />

      <RecordSettlementPaymentModal
        settlement={activeSettlementForPayment}
        isOpen={showPaymentModal}
        onClose={() => {
          setShowPaymentModal(false);
          setActiveSettlementForPayment(null);
        }}
        onSuccess={() => {
          setShowPaymentModal(false);
          setActiveSettlementForPayment(null);
          fetchData();
        }}
      />

      <GenerateCertificateModal
        caseItem={activeCaseForCertificate}
        isOpen={showCertificateModal}
        onClose={() => {
          setShowCertificateModal(false);
          setActiveCaseForCertificate(null);
        }}
        onSuccess={() => {
          setShowCertificateModal(false);
          setActiveCaseForCertificate(null);
          fetchData();
        }}
      />

      <ExitInterviewModal
        caseItem={activeCaseForExitInterview}
        isOpen={showExitInterviewModal}
        onClose={() => {
          setShowExitInterviewModal(false);
          setActiveCaseForExitInterview(null);
        }}
        onSuccess={() => {
          setShowExitInterviewModal(false);
          setActiveCaseForExitInterview(null);
          fetchData();
        }}
      />
    </div>
  );
};
