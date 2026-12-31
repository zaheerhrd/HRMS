import React, { useState, useRef, useEffect } from 'react';
import {
  Menu,
  Building2,
  LogOut,
  TrendingUp,
  ChevronDown,
  GraduationCap,
  CreditCard,
  Layers,
  Clock,
  Calendar,
  ArrowRightLeft,
  ShieldCheck,
  FolderGit2,
  HeartHandshake,
  Package,
  Users,
  UserCheck,
  Briefcase,
  Banknote,
  Scale,
  UserMinus,
  HeartPulse,
  Wallet,
  BarChart3,
  Bell,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { getFirstPermittedModuleView } from '../../utils/rbacRules.ts';
import type { ActiveNavView } from './Sidebar.tsx';
import { GlobalNavSearch } from './GlobalNavSearch.tsx';
import { HeaderNotificationBell } from './HeaderNotificationBell.tsx';
import { formatRoleLabel } from '../../utils/uiLabels.ts';

interface HeaderProps {
  onToggleMobileMenu: () => void;
  onNavigate?: (view: ActiveNavView) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleMobileMenu,
  onNavigate,
}) => {
  const { companies, selectedCompanyId, setSelectedCompanyId, canSwitchCompany } = useCompany();
  const { currentUser, roles, logout, isLoading, canAccessModule, hasRole } = useAuth();
  const [isPreviewMenuOpen, setIsPreviewMenuOpen] = useState(false);
  const previewMenuRef = useRef<HTMLDivElement>(null);

  const isSuperAdmin = Boolean(
    currentUser?.isSuperAdmin || hasRole(['SUPER_ADMIN', 'SYS_ADMIN']) || currentUser?.dataScope === 'ALL'
  );
  const currentCompany = companies.find((c) => c.id === selectedCompanyId) || (companies.length > 0 ? companies[0] : null);
  const displayCompanyName = currentCompany
    ? `${currentCompany.companyName} (${currentCompany.companyCode})`
    : currentUser?.companyName || 'Loading...';

  const liveModules = [
    {
      module: 'admin-security',
      view: 'admin-security' as ActiveNavView,
      label: 'HRMS Admin & Security Hub',
      icon: ShieldCheck,
      iconClass: 'text-emerald-600',
      hoverClass: 'hover:bg-emerald-50/70 group-hover:text-emerald-700',
    },
    {
      module: 'org',
      view: 'companies' as ActiveNavView,
      label: 'Organization & HR Admin',
      icon: Building2,
      iconClass: 'text-indigo-600',
      hoverClass: 'hover:bg-indigo-50/60 group-hover:text-indigo-700',
    },
    {
      module: 'personnel',
      view: 'employees' as ActiveNavView,
      label: 'Personnel Management',
      icon: Users,
      iconClass: 'text-emerald-600',
      hoverClass: 'hover:bg-emerald-50/60 group-hover:text-emerald-700',
    },
    {
      module: 'ess',
      view: 'ess-dashboard' as ActiveNavView,
      label: 'Employee Self-Service (ESS)',
      icon: UserCheck,
      iconClass: 'text-indigo-600',
      hoverClass: 'hover:bg-indigo-50/60 group-hover:text-indigo-700',
    },
    {
      module: 'mss',
      view: 'mss-dashboard' as ActiveNavView,
      label: 'Manager / HOD Portal (MSS)',
      icon: Users,
      iconClass: 'text-teal-600',
      hoverClass: 'hover:bg-teal-50/60 group-hover:text-teal-700',
    },
    {
      module: 'documents',
      view: 'documents-dashboard' as ActiveNavView,
      label: 'Employee Documents & Records',
      icon: FolderGit2,
      iconClass: 'text-sky-600',
      hoverClass: 'hover:bg-sky-50/70 group-hover:text-sky-600',
    },
    {
      module: 'recruitment',
      view: 'recruitment-dashboard' as ActiveNavView,
      label: 'Recruitment & Hiring',
      icon: Briefcase,
      iconClass: 'text-indigo-600',
      hoverClass: 'hover:bg-indigo-50/60 group-hover:text-indigo-600',
    },
    {
      module: 'onboarding',
      view: 'onboarding-dashboard' as ActiveNavView,
      label: 'Onboarding & Joining',
      icon: UserCheck,
      iconClass: 'text-teal-600',
      hoverClass: 'hover:bg-teal-50/60 group-hover:text-teal-600',
    },
    {
      module: 'attendance',
      view: 'attendance-dashboard' as ActiveNavView,
      label: 'Attendance & Time',
      icon: Clock,
      iconClass: 'text-amber-600',
      hoverClass: 'hover:bg-amber-50/60 group-hover:text-amber-600',
    },
    {
      module: 'leave',
      view: 'leave-dashboard' as ActiveNavView,
      label: 'Leave Management',
      icon: Calendar,
      iconClass: 'text-blue-600',
      hoverClass: 'hover:bg-blue-50/60 group-hover:text-blue-600',
    },
    {
      module: 'payroll',
      view: 'payroll-dashboard' as ActiveNavView,
      label: 'Payroll & Compensation',
      icon: CreditCard,
      iconClass: 'text-emerald-600',
      hoverClass: 'hover:bg-emerald-50/60 group-hover:text-emerald-600',
    },
    {
      module: 'performance',
      view: 'performance-dashboard' as ActiveNavView,
      label: 'Performance & Appraisals',
      icon: TrendingUp,
      iconClass: 'text-purple-600',
      hoverClass: 'hover:bg-purple-50/70 group-hover:text-purple-700',
    },
    {
      module: 'training',
      view: 'training-dashboard' as ActiveNavView,
      label: 'Training & Development',
      icon: GraduationCap,
      iconClass: 'text-indigo-600',
      hoverClass: 'hover:bg-slate-50 group-hover:text-indigo-600',
    },
    {
      module: 'movement',
      view: 'movement-dashboard' as ActiveNavView,
      label: 'Employee Movement & Career',
      icon: ArrowRightLeft,
      iconClass: 'text-cyan-600',
      hoverClass: 'hover:bg-cyan-50/60 group-hover:text-cyan-700',
    },
    {
      module: 'assets',
      view: 'assets-dashboard' as ActiveNavView,
      label: 'Assets & Custody',
      icon: Package,
      iconClass: 'text-blue-600',
      hoverClass: 'hover:bg-blue-50/60 group-hover:text-blue-700',
    },
    {
      module: 'loans',
      view: 'loans-dashboard' as ActiveNavView,
      label: 'Loans & Advances',
      icon: Banknote,
      iconClass: 'text-emerald-600',
      hoverClass: 'hover:bg-emerald-50/60 group-hover:text-emerald-700',
    },
    {
      module: 'er',
      view: 'er-dashboard' as ActiveNavView,
      label: 'Employee Relations',
      icon: HeartHandshake,
      iconClass: 'text-rose-600',
      hoverClass: 'hover:bg-rose-50/60 group-hover:text-rose-600',
    },
    {
      module: 'discipline',
      view: 'discipline-dashboard' as ActiveNavView,
      label: 'Discipline Management',
      icon: Scale,
      iconClass: 'text-red-600',
      hoverClass: 'hover:bg-red-50/60 group-hover:text-red-600',
    },
    {
      module: 'separation',
      view: 'separation-dashboard' as ActiveNavView,
      label: 'Separation Management',
      icon: UserMinus,
      iconClass: 'text-amber-600',
      hoverClass: 'hover:bg-amber-50/60 group-hover:text-amber-700',
    },
    {
      module: 'compliance',
      view: 'compliance-dashboard' as ActiveNavView,
      label: 'Statutory Compliance',
      icon: Scale,
      iconClass: 'text-indigo-600',
      hoverClass: 'hover:bg-indigo-50/60 group-hover:text-indigo-700',
    },
    {
      module: 'safety',
      view: 'safety-dashboard' as ActiveNavView,
      label: 'Health, Safety & Welfare',
      icon: HeartPulse,
      iconClass: 'text-teal-600',
      hoverClass: 'hover:bg-teal-50/60 group-hover:text-teal-700',
    },
    {
      module: 'benefits',
      view: 'benefits-dashboard' as ActiveNavView,
      label: 'Benefits Administration',
      icon: Wallet,
      iconClass: 'text-indigo-600',
      hoverClass: 'hover:bg-indigo-50/60 group-hover:text-indigo-700',
    },
    {
      module: 'analytics',
      view: 'analytics-management' as ActiveNavView,
      label: 'HR Reporting & Analytics',
      icon: BarChart3,
      iconClass: 'text-blue-600',
      hoverClass: 'hover:bg-blue-50/60 group-hover:text-blue-700',
    },
    {
      module: 'notifications',
      view: 'notifications-inbox' as ActiveNavView,
      label: 'Notifications & Alerts',
      icon: Bell,
      iconClass: 'text-slate-600',
      hoverClass: 'hover:bg-slate-50 group-hover:text-slate-900',
    },
  ];

  const visibleLiveModules = liveModules
    .filter((m) => canAccessModule(m.module))
    .map((m) => ({
      ...m,
      view: getFirstPermittedModuleView(currentUser, m.module, m.view),
    }));

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (previewMenuRef.current && !previewMenuRef.current.contains(event.target as Node)) {
        setIsPreviewMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30 shadow-2xs">
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleMobileMenu}
          className="lg:hidden p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          aria-label="Toggle menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Multi-Company Selector or Single Assigned Company */}
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-md hidden sm:block">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold leading-none hidden sm:block">
              {canSwitchCompany ? 'Active Company' : 'Company'}
            </div>
            {canSwitchCompany ? (
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                className="text-sm font-semibold text-slate-800 bg-transparent border-0 focus:ring-0 focus:outline-hidden cursor-pointer hover:text-indigo-600 transition-colors py-0.5 pr-6"
              >
                {isSuperAdmin && <option value="">All Companies (Consolidated)</option>}
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName} ({c.companyCode})
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-sm font-semibold text-slate-800 py-0.5">
                {displayCompanyName}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Global HRMS Menu & Page Search */}
      <div className="flex-1 max-w-lg mx-2 sm:mx-4 min-w-0">
        <GlobalNavSearch onNavigate={onNavigate} />
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {/* HRMS MODULES LAUNCHER */}
        {visibleLiveModules.length > 0 && (
          <div className="relative" ref={previewMenuRef}>
            <button
              type="button"
              onClick={() => setIsPreviewMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg hover:bg-indigo-100 hover:text-indigo-900 transition-colors shadow-2xs cursor-pointer"
              title="Quick Navigation: HRMS Modules"
              aria-expanded={isPreviewMenuOpen}
            >
              <Layers className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="hidden sm:inline font-bold">Modules</span>
              <ChevronDown className="w-3 h-3 text-indigo-400 shrink-0" />
            </button>

            {/* Modules Dropdown Menu */}
            {isPreviewMenuOpen && (
              <div className="absolute right-0 mt-2 w-84 sm:w-[560px] bg-white rounded-xl shadow-2xl border border-slate-200 p-3 z-50 animate-in fade-in zoom-in-95 duration-100">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    HRMS Modules
                  </span>
                  <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                    Enterprise Suite ({visibleLiveModules.length})
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-[70vh] overflow-y-auto custom-scrollbar pr-0.5">
                  {visibleLiveModules.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.view}
                        type="button"
                        onClick={() => {
                          setIsPreviewMenuOpen(false);
                          onNavigate?.(item.view);
                        }}
                        className={`w-full flex items-center gap-2 p-2 rounded-md transition-colors text-left text-xs cursor-pointer group ${item.hoverClass}`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${item.iconClass}`} />
                        <span className="font-semibold text-slate-800 truncate">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Central Notification Bell */}
        <HeaderNotificationBell onNavigate={onNavigate} />

        {/* User Authentication Menu & Logout */}
        {isLoading ? (
          <div className="w-8 h-8 rounded-full bg-slate-100 animate-pulse" />
        ) : currentUser ? (
          <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-semibold text-slate-800">
                {currentUser.fullName || `${currentUser.firstName} ${currentUser.lastName}`.trim() || currentUser.email}
              </div>
              <div className="flex items-center gap-1 justify-end">
                {currentUser.isSuperAdmin ? (
                  <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded">
                    Super Admin
                  </span>
                ) : roles.length > 0 ? (
                  <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded">
                    {formatRoleLabel(currentUser.roles?.[0]?.roleName, roles[0])}
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400">Authorized User</span>
                )}
              </div>
            </div>

            <div
              className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs uppercase shadow-xs"
              title={currentUser.email}
            >
              {(currentUser.fullName?.[0] || currentUser.firstName?.[0] || currentUser.email?.[0] || 'U')}
            </div>

            <button
              onClick={logout}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
              title="Sign Out / Logout"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
};
