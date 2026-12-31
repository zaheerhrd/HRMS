import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  AlertCircle,
  FileText,
  UserCheck,
  Clock,
  Shield,
  HeartHandshake,
  Users,
  Calendar,
  MessageSquare,
  CheckCircle2,
  History,
  BarChart3,
  Settings,
  Sparkles,
} from 'lucide-react';
import { ERSubView, ERCaseType } from '../../types/er.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { useCompany } from '../../context/CompanyContext.tsx';

// Sub-views
import { ERDashboardView } from './ERDashboardView.tsx';
import { ComplaintsView } from './ComplaintsView.tsx';
import { GrievancesView } from './GrievancesView.tsx';
import { MyCasesView } from './MyCasesView.tsx';
import { PendingActionsView } from './PendingActionsView.tsx';
import { InvestigationsView } from './InvestigationsView.tsx';
import { CounsellingView } from './CounsellingView.tsx';
import { ConflictManagementView } from './ConflictManagementView.tsx';
import { ERMeetingsView } from './ERMeetingsView.tsx';
import { ERFeedbackView } from './ERFeedbackView.tsx';
import { ResolutionsView } from './ResolutionsView.tsx';
import { ERHistoryView } from './ERHistoryView.tsx';
import { ERReportsView } from './ERReportsView.tsx';
import { ERSettingsView } from './ERSettingsView.tsx';

// Modals
import { CaseDetailsModal } from './CaseDetailsModal.tsx';
import { NewCaseModal } from './NewCaseModal.tsx';
import { NewInvestigationModal } from './NewInvestigationModal.tsx';
import { NewResolutionModal } from './NewResolutionModal.tsx';

interface EmployeeRelationsViewProps {
  currentSubView?: ERSubView;
  onNavigateSubView?: (sub: ERSubView) => void;
}

export const EmployeeRelationsView: React.FC<EmployeeRelationsViewProps> = ({
  currentSubView,
  onNavigateSubView,
}) => {
  const { authFetch, currentUser } = useAuth();
  const { selectedCompanyId, currentCompany } = useCompany();

  const [internalSubView, setInternalSubView] = useState<ERSubView>('dashboard');
  const activeSubView = currentSubView || internalSubView;

  // Selected case state for details modal
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [isCaseDetailsOpen, setIsCaseDetailsOpen] = useState(false);

  // New Case Modal state
  const [isNewCaseModalOpen, setIsNewCaseModalOpen] = useState(false);
  const [newCaseType, setNewCaseType] = useState<ERCaseType>('COMPLAINT');

  // Investigation Modal state
  const [investigationCase, setInvestigationCase] = useState<any | null>(null);
  const [isNewInvestigationOpen, setIsNewInvestigationOpen] = useState(false);

  // Resolution Modal state
  const [resolutionCase, setResolutionCase] = useState<any | null>(null);
  const [isNewResolutionOpen, setIsNewResolutionOpen] = useState(false);

  const handleSelectSubView = (sub: ERSubView) => {
    setInternalSubView(sub);
    onNavigateSubView?.(sub);
  };

  const handleOpenCaseDetails = (id: string) => {
    setSelectedCaseId(id);
    setIsCaseDetailsOpen(true);
  };

  const handleOpenNewCase = (type: ERCaseType = 'COMPLAINT') => {
    setNewCaseType(type);
    setIsNewCaseModalOpen(true);
  };

  const subNavItems: { id: ERSubView; label: string; icon: any }[] = [
    { id: 'dashboard', label: '1. Dashboard', icon: LayoutDashboard },
    { id: 'complaints', label: '2. Complaints', icon: AlertCircle },
    { id: 'grievances', label: '3. Grievances', icon: FileText },
    { id: 'my-cases', label: '4. My Cases (Self-Service)', icon: UserCheck },
    { id: 'pending-actions', label: '5. Pending Actions', icon: Clock },
    { id: 'investigations', label: '6. Investigations', icon: Shield },
    { id: 'counselling', label: '7. Counselling', icon: HeartHandshake },
    { id: 'conflicts', label: '8. Conflict Mgmt', icon: Users },
    { id: 'meetings', label: '9. Hearings & Meetings', icon: Calendar },
    { id: 'feedback', label: '10. Employee Feedback', icon: MessageSquare },
    { id: 'resolutions', label: '11. Resolutions', icon: CheckCircle2 },
    { id: 'history', label: '12. ER History', icon: History },
    { id: 'reports', label: '13. Reports', icon: BarChart3 },
    { id: 'settings', label: '14. ER Settings', icon: Settings },
  ];

  const visibleSubNavItems = filterAccessibleTabs(currentUser, subNavItems, (item) => `er-${item.id}`);
  const resolvedSubView = visibleSubNavItems.some((item) => item.id === activeSubView)
    ? activeSubView
    : visibleSubNavItems[0]?.id;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== activeSubView) {
      handleSelectSubView(resolvedSubView);
    }
  }, [resolvedSubView, activeSubView]);

  return (
    <div className="space-y-6">
      {/* Module Header & Company Context */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-linear-to-tr from-rose-600 to-indigo-600 flex items-center justify-center text-white shadow-xs">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                  Employee Relations & Grievances
                </h1>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Confidential workplace complaints, grievance investigation, counselling, conflict resolution, and appeals
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => handleOpenNewCase('COMPLAINT')}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-xs"
            >
              + Log New ER Case
            </button>
          </div>
        </div>

        {/* Permitted Horizontal Sub-Navigation Tabs */}
        {visibleSubNavItems.length > 0 && (
          <div className="flex items-center gap-1 pt-3 overflow-x-auto custom-scrollbar">
            {visibleSubNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = resolvedSubView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectSubView(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                    isActive
                      ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Sub-view Content Router */}
      <div>
        {resolvedSubView === 'dashboard' && (
          <ERDashboardView
            onNavigate={(sub) => handleSelectSubView(sub)}
            onOpenNewCase={() => handleOpenNewCase('COMPLAINT')}
          />
        )}

        {resolvedSubView === 'complaints' && (
          <ComplaintsView
            onOpenCaseDetails={handleOpenCaseDetails}
            onOpenNewCase={(type) => handleOpenNewCase(type || 'COMPLAINT')}
          />
        )}

        {resolvedSubView === 'grievances' && (
          <GrievancesView
            onOpenCaseDetails={handleOpenCaseDetails}
            onOpenNewCase={(type) => handleOpenNewCase(type || 'GRIEVANCE')}
          />
        )}

        {resolvedSubView === 'my-cases' && (
          <MyCasesView
            onOpenCaseDetails={handleOpenCaseDetails}
            onOpenNewCase={() => handleOpenNewCase('COMPLAINT')}
          />
        )}

        {resolvedSubView === 'pending-actions' && (
          <PendingActionsView onOpenCaseDetails={handleOpenCaseDetails} />
        )}

        {resolvedSubView === 'investigations' && (
          <InvestigationsView onOpenCaseDetails={handleOpenCaseDetails} />
        )}

        {resolvedSubView === 'counselling' && <CounsellingView />}

        {resolvedSubView === 'conflicts' && <ConflictManagementView />}

        {resolvedSubView === 'meetings' && <ERMeetingsView />}

        {resolvedSubView === 'feedback' && <ERFeedbackView />}

        {resolvedSubView === 'resolutions' && (
          <ResolutionsView onOpenCaseDetails={handleOpenCaseDetails} />
        )}

        {resolvedSubView === 'history' && (
          <ERHistoryView onOpenCaseDetails={handleOpenCaseDetails} />
        )}

        {resolvedSubView === 'reports' && <ERReportsView />}

        {resolvedSubView === 'settings' && <ERSettingsView />}
      </div>

      {/* Case Details Dossier Modal */}
      <CaseDetailsModal
        caseId={selectedCaseId}
        isOpen={isCaseDetailsOpen}
        onClose={() => {
          setIsCaseDetailsOpen(false);
          setSelectedCaseId(null);
        }}
        onRefresh={() => {
          // Trigger refresh
        }}
        onOpenInvestigationModal={(caseItem) => {
          setInvestigationCase(caseItem);
          setIsNewInvestigationOpen(true);
        }}
        onOpenResolutionModal={(caseItem) => {
          setResolutionCase(caseItem);
          setIsNewResolutionOpen(true);
        }}
      />

      {/* New Case Modal */}
      <NewCaseModal
        isOpen={isNewCaseModalOpen}
        onClose={() => setIsNewCaseModalOpen(false)}
        defaultCaseType={newCaseType}
        onSuccess={() => {
          // Refresh list
        }}
      />

      {/* New Investigation Modal */}
      <NewInvestigationModal
        isOpen={isNewInvestigationOpen}
        caseItem={investigationCase}
        onClose={() => {
          setIsNewInvestigationOpen(false);
          setInvestigationCase(null);
        }}
        onSuccess={() => {
          setIsCaseDetailsOpen(false);
          handleSelectSubView('investigations');
        }}
      />

      {/* New Resolution Modal */}
      <NewResolutionModal
        isOpen={isNewResolutionOpen}
        caseItem={resolutionCase}
        onClose={() => {
          setIsNewResolutionOpen(false);
          setResolutionCase(null);
        }}
        onSuccess={() => {
          setIsCaseDetailsOpen(false);
          handleSelectSubView('resolutions');
        }}
      />
    </div>
  );
};
