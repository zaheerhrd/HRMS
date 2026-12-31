import React, { useEffect } from 'react';
import {
  Package,
  Layers,
  Users,
  ArrowRightLeft,
  RotateCcw,
  Wrench,
  AlertTriangle,
  ShieldCheck,
  History,
  FileText,
  Settings,
  LayoutDashboard,
} from 'lucide-react';
import type { AssetSubView } from '../../types/asset.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { AssetDashboard } from './AssetDashboard.tsx';
import { AssetRegisterView } from './AssetRegisterView.tsx';
import { AssetCategoriesView } from './AssetCategoriesView.tsx';
import { AssetAssignmentsView } from './AssetAssignmentsView.tsx';
import { AssetTransfersView } from './AssetTransfersView.tsx';
import { AssetReturnsView } from './AssetReturnsView.tsx';
import { AssetDamageLossView } from './AssetDamageLossView.tsx';
import { AssetRepairsView } from './AssetRepairsView.tsx';
import { AssetClearanceView } from './AssetClearanceView.tsx';
import { AssetHistoryView } from './AssetHistoryView.tsx';
import { AssetReportsView } from './AssetReportsView.tsx';
import { AssetSettingsView } from './AssetSettingsView.tsx';

interface AssetsViewProps {
  currentSubView: AssetSubView;
  onNavigateSubView: (subView: AssetSubView) => void;
}

export const AssetsView: React.FC<AssetsViewProps> = ({
  currentSubView,
  onNavigateSubView,
}) => {
  const { currentUser } = useAuth();
  const navTabs: { id: AssetSubView; label: string; icon: React.ComponentType<any> }[] = [
    { id: 'dashboard', label: '1. Dashboard', icon: LayoutDashboard },
    { id: 'register', label: '2. Asset Register', icon: Package },
    { id: 'categories', label: '3. Categories & Codes', icon: Layers },
    { id: 'assignments', label: '4. Issuance & Custody', icon: Users },
    { id: 'transfers', label: '5. Asset Transfers', icon: ArrowRightLeft },
    { id: 'returns', label: '6. Asset Returns', icon: RotateCcw },
    { id: 'damage-loss', label: '7. Damage & Loss', icon: AlertTriangle },
    { id: 'repairs', label: '8. Repairs & Maintenance', icon: Wrench },
    { id: 'clearance', label: '9. Exit Clearance', icon: ShieldCheck },
    { id: 'history', label: '10. Custody Audit History', icon: History },
    { id: 'reports', label: '11. Asset Reports', icon: FileText },
    { id: 'settings', label: '12. Asset Settings', icon: Settings },
  ];

  const visibleNavTabs = filterAccessibleTabs(currentUser, navTabs, (tab) => `assets-${tab.id}`);
  const resolvedSubView = visibleNavTabs.some((tab) => tab.id === currentSubView)
    ? currentSubView
    : visibleNavTabs[0]?.id;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== currentSubView) {
      onNavigateSubView(resolvedSubView);
    }
  }, [resolvedSubView, currentSubView]);

  const renderContent = () => {
    switch (resolvedSubView) {
      case 'dashboard':
        return <AssetDashboard onNavigateSubView={onNavigateSubView} />;
      case 'register':
        return <AssetRegisterView />;
      case 'categories':
        return <AssetCategoriesView />;
      case 'assignments':
        return <AssetAssignmentsView />;
      case 'transfers':
        return <AssetTransfersView />;
      case 'returns':
        return <AssetReturnsView />;
      case 'damage-loss':
        return <AssetDamageLossView />;
      case 'repairs':
        return <AssetRepairsView />;
      case 'clearance':
        return <AssetClearanceView />;
      case 'history':
        return <AssetHistoryView />;
      case 'reports':
        return <AssetReportsView />;
      case 'settings':
        return <AssetSettingsView />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Module Sub-Navigation Bar */}
      {visibleNavTabs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-2.5 shadow-2xs">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            {visibleNavTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedSubView === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onNavigateSubView(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div>{renderContent()}</div>
    </div>
  );
};
export type { AssetSubView };
