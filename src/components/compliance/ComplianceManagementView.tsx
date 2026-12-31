import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import {
  Scale,
  ShieldCheck,
  Building2,
  FileText,
  DollarSign,
  HeartPulse,
  Clock,
  ShieldAlert,
  AlertTriangle,
  Calendar,
  Layers,
  Settings,
  Plus,
  RefreshCw,
  BarChart3,
  CheckCircle2,
  Database,
  Briefcase,
  ChevronRight,
  BookOpen,
} from 'lucide-react';
import { ComplianceSubView, ComplianceEstablishment, ComplianceDashboardStats } from '../../types/compliance';
import { ComplianceDashboardView } from './ComplianceDashboardView';
import { EstablishmentsOverviewView } from './EstablishmentsOverviewView';
import { LegalRegisterView } from './LegalRegisterView';
import { EobiComplianceView } from './EobiComplianceView';
import { SocialSecurityComplianceView } from './SocialSecurityComplianceView';
import { TaxComplianceView } from './TaxComplianceView';
import { MinimumWageComplianceView } from './MinimumWageComplianceView';
import { ChildLabourComplianceView } from './ChildLabourComplianceView';
import { LabourLawWorkingHoursView } from './LabourLawWorkingHoursView';
import { StatutoryRegistersView } from './StatutoryRegistersView';
import { GovernmentNoticesView } from './GovernmentNoticesView';
import { LabourInspectionsView } from './LabourInspectionsView';
import { LegalCasesView } from './LegalCasesView';
import { ComplianceCalendarView } from './ComplianceCalendarView';
import { ComplianceReportsView } from './ComplianceReportsView';
import { ComplianceSettingsView } from './ComplianceSettingsView';

import { AddEstablishmentModal } from './AddEstablishmentModal';
import { RecordPaymentChallanModal } from './RecordPaymentChallanModal';
import { AddGovernmentNoticeModal } from './AddGovernmentNoticeModal';
import { AddLegalCaseModal } from './AddLegalCaseModal';
import { AddInspectionModal } from './AddInspectionModal';

interface ComplianceManagementViewProps {
  initialSubView?: ComplianceSubView;
}

export const ComplianceManagementView: React.FC<ComplianceManagementViewProps> = ({
  initialSubView = 'dashboard',
}) => {
  const { currentUser, authFetch } = useAuth();
  const { selectedCompany, selectedCompanyId } = useCompany();
  const [activeSubView, setActiveSubView] = useState<ComplianceSubView>(initialSubView);
  const [establishments, setEstablishments] = useState<ComplianceEstablishment[]>([]);
  const [dashboardStats, setDashboardStats] = useState<ComplianceDashboardStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshCounter, setRefreshCounter] = useState<number>(0);
  const [editingEstablishment, setEditingEstablishment] = useState<ComplianceEstablishment | null>(null);

  // Modals
  const [isAddEstablishmentOpen, setIsAddEstablishmentOpen] = useState(false);
  const [isRecordChallanOpen, setIsRecordChallanOpen] = useState(false);
  const [isAddNoticeOpen, setIsAddNoticeOpen] = useState(false);
  const [isAddCaseOpen, setIsAddCaseOpen] = useState(false);
  const [isAddInspectionOpen, setIsAddInspectionOpen] = useState(false);

  useEffect(() => {
    setActiveSubView(initialSubView);
  }, [initialSubView]);

  useEffect(() => {
    fetchComplianceData();
  }, [selectedCompanyId]);

  const fetchComplianceData = async () => {
    setLoading(true);
    try {
      const q = selectedCompanyId ? `?companyId=${encodeURIComponent(selectedCompanyId)}` : '';
      const [estRes, statsRes] = await Promise.all([
        authFetch(`/api/compliance/establishments${q}`),
        authFetch(`/api/compliance/dashboard-stats${q}`),
      ]);
      if (estRes.ok) {
        const json = await estRes.json();
        setEstablishments(json.data || []);
      }
      if (statsRes.ok) {
        const statsJson = await statsRes.json();
        setDashboardStats(statsJson.data || null);
      }
    } catch (err) {
      console.error('Failed to load compliance establishments and stats', err);
    } finally {
      setLoading(false);
    }
  };

  const handleComplianceSuccess = () => {
    setRefreshCounter((prev) => prev + 1);
    fetchComplianceData();
  };

  const navCategories = [
    {
      label: 'Core & Overview',
      items: [
        { key: 'dashboard' as ComplianceSubView, label: 'Compliance Dashboard', icon: BarChart3 },
        { key: 'overview' as ComplianceSubView, label: 'Establishments & Plants', icon: Building2 },
        { key: 'legal-register' as ComplianceSubView, label: 'Legal & Regulatory Register', icon: BookOpen },
        { key: 'compliance-calendar' as ComplianceSubView, label: 'Compliance Calendar & Due Dates', icon: Calendar },
      ],
    },
    {
      label: 'Statutory Social Funds & Taxes',
      items: [
        { key: 'eobi' as ComplianceSubView, label: 'EOBI Compliance (5%+1%)', icon: ShieldCheck },
        { key: 'social-security' as ComplianceSubView, label: 'PESSI / Social Security (6%)', icon: HeartPulse },
        { key: 'income-tax' as ComplianceSubView, label: 'FBR Income Tax (Sec 149)', icon: DollarSign },
        { key: 'professional-tax' as ComplianceSubView, label: 'Provincial Professional Tax', icon: Layers },
      ],
    },
    {
      label: 'Labour Standards & Protection',
      items: [
        { key: 'minimum-wage' as ComplianceSubView, label: 'Minimum Wage Audit (PKR 37k)', icon: DollarSign },
        { key: 'working-hours-overtime' as ComplianceSubView, label: 'Working Hours & Form G Overtime', icon: Clock },
        { key: 'leave-compliance' as ComplianceSubView, label: 'Statutory Leave & Form H Book', icon: Calendar },
        { key: 'child-labour' as ComplianceSubView, label: 'Child Labour Zero-Tolerance', icon: ShieldAlert },
        { key: 'contracts-compliance' as ComplianceSubView, label: 'Employment Contracts (SO 2-A)', icon: FileText },
        { key: 'statutory-registers' as ComplianceSubView, label: 'Statutory Registers (B, G, H)', icon: FileText },
      ],
    },
    {
      label: 'Inspections & Legal Defense',
      items: [
        { key: 'government-notices' as ComplianceSubView, label: 'Government & Statutory Notices', icon: AlertTriangle },
        { key: 'labour-inspections' as ComplianceSubView, label: 'Labour Inspections & CAPA', icon: ShieldAlert },
        { key: 'legal-cases' as ComplianceSubView, label: 'Labour Court & Legal Cases', icon: Scale },
        { key: 'reports' as ComplianceSubView, label: 'Statutory Returns & Reports', icon: FileText },
        { key: 'settings' as ComplianceSubView, label: 'Compliance Settings & Limits', icon: Settings },
      ],
    },
  ];

  const mapToViewKey = (key: ComplianceSubView): string => {
    switch (key) {
      case 'working-hours-overtime':
        return 'compliance-working-hours';
      case 'leave-compliance':
        return 'compliance-leave';
      case 'contracts-compliance':
        return 'compliance-contracts';
      case 'government-notices':
        return 'compliance-notices';
      case 'labour-inspections':
        return 'compliance-inspections';
      case 'compliance-calendar':
        return 'compliance-calendar';
      default:
        return `compliance-${key}`;
    }
  };

  const allTabs = navCategories.flatMap((cat) => cat.items);
  const visibleTabs = filterAccessibleTabs(currentUser, allTabs, (tab) => mapToViewKey(tab.key));
  const resolvedSubView = visibleTabs.some((tab) => tab.key === activeSubView)
    ? activeSubView
    : visibleTabs[0]?.key;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== activeSubView) {
      setActiveSubView(resolvedSubView);
    }
  }, [resolvedSubView, activeSubView]);

  return (
    <div className="flex-1 flex flex-col bg-slate-950 min-h-screen">
      {/* Top Banner */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky top-0 z-20 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-linear-to-tr from-indigo-600 to-blue-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-white tracking-tight">Statutory & Legal Compliance</h1>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise'} • Multi-Jurisdiction Compliance
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsRecordChallanOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors shadow-xs"
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Record Payment / CPR</span>
          </button>

          <button
            onClick={() => {
              setEditingEstablishment(null);
              setIsAddEstablishmentOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register Establishment</span>
          </button>
        </div>
      </header>

      {/* Sub-navigation tabs bar */}
      {visibleTabs.length > 0 && (
        <div className="bg-slate-900 border-b border-slate-800 px-6 py-2 overflow-x-auto custom-scrollbar">
          <div className="flex items-center gap-1 whitespace-nowrap">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedSubView === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveSubView(tab.key)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
        {resolvedSubView === 'dashboard' && (
          <ComplianceDashboardView
            stats={dashboardStats}
            onNavigateSubView={(subView: ComplianceSubView) => setActiveSubView(subView)}
            onOpenAddNotice={() => setIsAddNoticeOpen(true)}
            onOpenAddPayment={() => setIsRecordChallanOpen(true)}
            onOpenAddCase={() => setIsAddCaseOpen(true)}
          />
        )}

        {resolvedSubView === 'overview' && (
          <EstablishmentsOverviewView
            refreshKey={refreshCounter}
            onOpenAddEstablishment={() => {
              setEditingEstablishment(null);
              setIsAddEstablishmentOpen(true);
            }}
            onEditEstablishment={(est) => {
              setEditingEstablishment(est);
              setIsAddEstablishmentOpen(true);
            }}
          />
        )}

        {resolvedSubView === 'legal-register' && (
          <LegalRegisterView />
        )}

        {resolvedSubView === 'eobi' && (
          <EobiComplianceView
            onOpenAddPayment={() => setIsRecordChallanOpen(true)}
          />
        )}

        {resolvedSubView === 'social-security' && (
          <SocialSecurityComplianceView
            onOpenAddPayment={() => setIsRecordChallanOpen(true)}
          />
        )}

        {(resolvedSubView === 'income-tax' || resolvedSubView === 'professional-tax') && (
          <TaxComplianceView
            establishments={establishments}
            onRecordChallan={() => setIsRecordChallanOpen(true)}
          />
        )}

        {resolvedSubView === 'minimum-wage' && (
          <MinimumWageComplianceView />
        )}

        {resolvedSubView === 'child-labour' && (
          <ChildLabourComplianceView />
        )}

        {(resolvedSubView === 'working-hours-overtime' ||
          resolvedSubView === 'leave-compliance' ||
          resolvedSubView === 'contracts-compliance') && (
          <LabourLawWorkingHoursView
            establishments={establishments}
            defaultTab={
              resolvedSubView === 'leave-compliance'
                ? 'leave-compliance'
                : resolvedSubView === 'contracts-compliance'
                ? 'contracts-compliance'
                : 'working-hours-overtime'
            }
          />
        )}

        {resolvedSubView === 'statutory-registers' && (
          <StatutoryRegistersView />
        )}

        {resolvedSubView === 'government-notices' && (
          <GovernmentNoticesView
            onOpenAddNotice={() => setIsAddNoticeOpen(true)}
          />
        )}

        {resolvedSubView === 'labour-inspections' && (
          <LabourInspectionsView
            establishments={establishments}
            onAddInspection={() => setIsAddInspectionOpen(true)}
          />
        )}

        {resolvedSubView === 'legal-cases' && (
          <LegalCasesView
            onOpenAddCase={() => setIsAddCaseOpen(true)}
          />
        )}

        {resolvedSubView === 'compliance-calendar' && (
          <ComplianceCalendarView
            onOpenAddEvent={() => {}}
          />
        )}

        {resolvedSubView === 'reports' && (
          <ComplianceReportsView
            establishments={establishments}
          />
        )}

        {resolvedSubView === 'settings' && (
          <ComplianceSettingsView
            establishments={establishments}
          />
        )}
      </main>

      {/* Modals */}
      {isAddEstablishmentOpen && (
        <AddEstablishmentModal
          isOpen={isAddEstablishmentOpen}
          establishmentToEdit={editingEstablishment}
          onClose={() => {
            setIsAddEstablishmentOpen(false);
            setEditingEstablishment(null);
          }}
          onSuccess={handleComplianceSuccess}
        />
      )}

      {isRecordChallanOpen && (
        <RecordPaymentChallanModal
          isOpen={isRecordChallanOpen}
          onClose={() => setIsRecordChallanOpen(false)}
          onSuccess={() => {
            setIsRecordChallanOpen(false);
            handleComplianceSuccess();
          }}
        />
      )}

      {isAddNoticeOpen && (
        <AddGovernmentNoticeModal
          establishments={establishments}
          onClose={() => setIsAddNoticeOpen(false)}
          onNoticeAdded={handleComplianceSuccess}
        />
      )}

      {isAddCaseOpen && (
        <AddLegalCaseModal
          establishments={establishments}
          onClose={() => setIsAddCaseOpen(false)}
          onCaseAdded={handleComplianceSuccess}
        />
      )}

      {isAddInspectionOpen && (
        <AddInspectionModal
          establishments={establishments}
          onClose={() => setIsAddInspectionOpen(false)}
          onInspectionAdded={handleComplianceSuccess}
        />
      )}
    </div>
  );
};
