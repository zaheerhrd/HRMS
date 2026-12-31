import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import {
  LayoutDashboard,
  FileText,
  CreditCard,
  FileCheck,
  AlertTriangle,
  Folder,
  Sparkles,
  Search,
  BarChart3,
  Settings,
  Upload,
  Layers,
} from 'lucide-react';
import { DocumentSubView, DocumentCategory, EmployeeDocument } from '../../types/document';
import { DocumentDashboardView } from './DocumentDashboardView';
import { DocumentRegisterView } from './DocumentRegisterView';
import { CnicManagementView } from './CnicManagementView';
import { ContractsAgreementsView } from './ContractsAgreementsView';
import { OfficialLettersView } from './OfficialLettersView';
import { DocumentVerificationQueueView } from './DocumentVerificationQueueView';
import { DocumentExpiryMonitorView } from './DocumentExpiryMonitorView';
import { DocumentCategoriesView } from './DocumentCategoriesView';
import { DocumentSearchView } from './DocumentSearchView';
import { DocumentReportsView } from './DocumentReportsView';
import { DocumentSettingsView } from './DocumentSettingsView';
import { UploadDocumentModal } from './UploadDocumentModal';
import { GenerateLetterModal } from './GenerateLetterModal';

interface DocumentManagementViewProps {
  initialSubView?: DocumentSubView;
}

export const DocumentManagementView: React.FC<DocumentManagementViewProps> = ({
  initialSubView = 'dashboard',
}) => {
  const { currentUser, canAccessView, authFetch } = useAuth();
  const { selectedCompany } = useCompany();
  const [subView, setSubView] = useState<DocumentSubView>(initialSubView);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showGenerateLetterModal, setShowGenerateLetterModal] = useState(false);

  const navItems = useMemo(() => [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'register', label: 'Central Register', icon: FileText },
    { id: 'cnic', label: 'CNIC & Identity', icon: CreditCard },
    { id: 'contracts', label: 'Contracts & Appts', icon: Layers },
    { id: 'letters', label: 'Official Letters', icon: Sparkles },
    { id: 'verification', label: 'Verification Queue', icon: FileCheck },
    { id: 'expiry', label: 'Expiry Monitor', icon: AlertTriangle },
    { id: 'categories', label: 'Categories Master', icon: Folder },
    { id: 'search', label: 'Deep Search', icon: Search },
    { id: 'reports', label: 'Completeness Audit', icon: BarChart3 },
    { id: 'settings', label: 'Retention & Policies', icon: Settings },
  ] as const, []);

  const visibleNavItems = useMemo(
    () => filterAccessibleTabs(currentUser, [...navItems], (item) => `documents-${item.id}`),
    [currentUser, navItems]
  );

  const resolvedSubView: DocumentSubView = useMemo(() => {
    if (canAccessView(`documents-${subView}`)) return subView;
    return (visibleNavItems[0]?.id as DocumentSubView) || subView;
  }, [subView, visibleNavItems, canAccessView]);

  // Sync subView if parent prop changes
  useEffect(() => {
    if (initialSubView) {
      setSubView(initialSubView);
    }
  }, [initialSubView]);

  useEffect(() => {
    if (resolvedSubView !== subView && canAccessView(`documents-${resolvedSubView}`)) {
      setSubView(resolvedSubView);
    }
  }, [resolvedSubView, subView, canAccessView]);

  // Fetch categories
  const fetchCategories = () => {
    authFetch('/api/documents/categories')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        setCategories(Array.isArray(data) ? data : []);
      })
      .catch((err) => console.error('Error fetching categories:', err));
  };

  useEffect(() => {
    fetchCategories();
  }, [authFetch]);

  return (
    <div className="space-y-6">
      {/* Navigation Sub-bar */}
      <div className="bg-white border-b border-slate-200 -mx-6 -mt-6 px-6 pt-3 sticky top-0 z-30 shadow-2xs">
        <div className="flex items-center justify-between pb-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-sky-900 text-white flex items-center justify-center font-bold text-sm shadow-xs">
              {selectedCompany?.companyCode || 'HR'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 leading-tight">
                  Employee Documents & Digital Records
                </h1>
              </div>
              <p className="text-[11px] text-slate-500">
                {selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise'} • HRMS Repository
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowGenerateLetterModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-medium transition-colors shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              Generate Letter
            </button>
            <button
              onClick={() => setShowUploadModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded text-xs font-semibold transition-colors shadow-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Record
            </button>
          </div>
        </div>

        {/* Tab strip */}
        {visibleNavItems.length > 0 && (
          <div className="flex items-center gap-1 overflow-x-auto pb-px text-xs font-medium scrollbar-none">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = resolvedSubView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setSubView(item.id as DocumentSubView)}
                  className={`py-2 px-3 border-b-2 flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    isActive
                      ? 'border-sky-600 text-sky-700 font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-sky-600' : 'text-slate-400'}`} />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Active Subview Container */}
      <div className="pt-2">
        {resolvedSubView === 'dashboard' && canAccessView('documents-dashboard') && (
          <DocumentDashboardView
            onNavigate={(target) => setSubView(target)}
            onOpenUpload={() => setShowUploadModal(true)}
            onOpenGenerateLetter={() => setShowGenerateLetterModal(true)}
          />
        )}

        {resolvedSubView === 'register' && canAccessView('documents-register') && (
          <DocumentRegisterView
            categories={categories}
            onOpenUpload={() => setShowUploadModal(true)}
            onOpenGenerateLetter={() => setShowGenerateLetterModal(true)}
          />
        )}

        {resolvedSubView === 'cnic' && canAccessView('documents-cnic') && (
          <CnicManagementView onOpenUpload={() => setShowUploadModal(true)} />
        )}

        {resolvedSubView === 'contracts' && canAccessView('documents-contracts') && (
          <ContractsAgreementsView
            onOpenUpload={() => setShowUploadModal(true)}
            onOpenGenerateLetter={() => setShowGenerateLetterModal(true)}
          />
        )}

        {resolvedSubView === 'letters' && canAccessView('documents-letters') && (
          <OfficialLettersView onOpenGenerateLetter={() => setShowGenerateLetterModal(true)} />
        )}

        {resolvedSubView === 'verification' && canAccessView('documents-verification') && <DocumentVerificationQueueView />}

        {resolvedSubView === 'expiry' && canAccessView('documents-expiry') && <DocumentExpiryMonitorView />}

        {resolvedSubView === 'categories' && canAccessView('documents-categories') && (
          <DocumentCategoriesView
            categories={categories}
            onSelectCategory={() => setSubView('register')}
          />
        )}

        {resolvedSubView === 'search' && canAccessView('documents-search') && <DocumentSearchView categories={categories} />}

        {resolvedSubView === 'reports' && canAccessView('documents-reports') && <DocumentReportsView />}

        {resolvedSubView === 'settings' && canAccessView('documents-settings') && <DocumentSettingsView />}
      </div>

      {/* Upload Modal */}
      {showUploadModal && (
        <UploadDocumentModal
          categories={categories}
          onClose={() => setShowUploadModal(false)}
          onSuccess={() => {
            setShowUploadModal(false);
            setSubView('register');
          }}
        />
      )}

      {/* Generate Letter Modal */}
      {showGenerateLetterModal && (
        <GenerateLetterModal
          onClose={() => setShowGenerateLetterModal(false)}
          onSuccess={() => {
            setShowGenerateLetterModal(false);
            setSubView('letters');
          }}
        />
      )}
    </div>
  );
};
