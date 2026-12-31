import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  User,
  Clock,
  Calendar,
  FileCheck,
  TrendingUp,
  DollarSign,
  FileText,
  Edit3,
  CreditCard,
  Receipt,
  ShieldAlert,
  GraduationCap,
  Bell,
  Layers,
  Users,
  ShieldCheck,
  Globe,
  RefreshCw,
  MapPin,
  ChevronDown,
  Building,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { EssProvider, useEss, EssSubView } from './EssContext.tsx';
import { EssDashboardSubView } from './EssDashboardSubView.tsx';
import { EssProfileSubView } from './EssProfileSubView.tsx';
import { EssAttendanceSubView } from './EssAttendanceSubView.tsx';
import { EssLeaveSubView } from './EssLeaveSubView.tsx';
import { EssRegularizationSubView } from './EssRegularizationSubView.tsx';
import { EssOvertimeSubView } from './EssOvertimeSubView.tsx';
import { EssSalarySlipsSubView } from './EssSalarySlipsSubView.tsx';
import { EssDocumentsSubView } from './EssDocumentsSubView.tsx';
import { EssProfileChangeSubView } from './EssProfileChangeSubView.tsx';
import { EssLoansSubView } from './EssLoansSubView.tsx';
import { EssClaimsSubView } from './EssClaimsSubView.tsx';
import { EssGrievancesSubView } from './EssGrievancesSubView.tsx';
import { EssTrainingSubView } from './EssTrainingSubView.tsx';
import { EssHrRequestsSubView } from './EssHrRequestsSubView.tsx';
import { EssAllRequestsSubView } from './EssAllRequestsSubView.tsx';
import { EssManagerSubView } from './EssManagerSubView.tsx';
import { EssAdminDashboardSubView } from './EssAdminDashboardSubView.tsx';

interface EssViewProps {
  currentSubView?: EssSubView;
  onNavigateSubView?: (subView: EssSubView) => void;
}

const EssViewInner: React.FC = () => {
  const { currentUser, hasRole, canAccessView } = useAuth();
  const canSwitchEmployee = currentUser?.isSuperAdmin || hasRole(['SUPER_ADMIN', 'SYS_ADMIN']);

  const {
    currentEmployee,
    availableEmployees,
    selectedEmployeeId,
    setSelectedEmployeeId,
    activeSubView,
    setActiveSubView,
    language,
    setLanguage,
    loading,
    notificationsCount,
    refreshProfile,
  } = useEss();

  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  const isUrdu = language === 'ur';

  // Navigation Items
  const navTabs: { key: EssSubView; label: string; urduLabel: string; icon: any }[] = [
    { key: 'dashboard', label: 'My Dashboard', urduLabel: 'میرا ڈیش بورڈ', icon: LayoutDashboard },
    { key: 'profile', label: 'My Profile', urduLabel: 'میری پروفائل', icon: User },
    { key: 'attendance', label: 'Attendance & Punch', urduLabel: 'حاضری اور پنچ', icon: Clock },
    { key: 'leave', label: 'Leave & Balances', urduLabel: 'رخصت اور باقیات', icon: Calendar },
    { key: 'regularization', label: 'Regularization', urduLabel: 'درستگی حاضری', icon: FileCheck },
    { key: 'overtime', label: 'Overtime', urduLabel: 'اوور ٹائم', icon: TrendingUp },
    { key: 'salary-slips', label: 'Salary Slips', urduLabel: 'تنخواہ کی سلپ', icon: DollarSign },
    { key: 'documents', label: 'My Documents', urduLabel: 'دستاویزات', icon: FileText },
    { key: 'profile-change', label: 'Profile Update', urduLabel: 'معلومات تبدیلی', icon: Edit3 },
    { key: 'loans', label: 'Loans & Advances', urduLabel: 'قرضہ اور پیشگی', icon: CreditCard },
    { key: 'claims', label: 'Claims & Expenses', urduLabel: 'کلیمز اور اخراجات', icon: Receipt },
    { key: 'grievances', label: 'Grievances', urduLabel: 'شکایات', icon: ShieldAlert },
    { key: 'training', label: 'Training', urduLabel: 'تربیت', icon: GraduationCap },
    { key: 'hr-requests', label: 'HR Letters', urduLabel: 'ایچ آر خطوط', icon: FileText },
    { key: 'all-requests', label: 'My Requests Tracker', urduLabel: 'میری درخواستوں کا ٹریکر', icon: Layers },
    { key: 'manager', label: 'Manager Portal', urduLabel: 'منیجر پورٹل', icon: Users },
    { key: 'admin-dashboard', label: 'ESS Admin Queue', urduLabel: 'ایڈمن کنٹرول', icon: ShieldCheck },
  ];

  const visibleNavTabs = useMemo(
    () => filterAccessibleTabs(currentUser, navTabs, (tab) => `ess-${tab.key}`),
    [currentUser]
  );

  const resolvedSubView: EssSubView = visibleNavTabs.some((t) => t.key === activeSubView)
    ? activeSubView
    : (visibleNavTabs[0]?.key || 'dashboard');

  useEffect(() => {
    if (visibleNavTabs.length > 0 && !visibleNavTabs.some((t) => t.key === activeSubView)) {
      setActiveSubView(visibleNavTabs[0].key);
    }
  }, [activeSubView, visibleNavTabs, setActiveSubView]);

  return (
    <div className="space-y-6">
      {/* Top ESS Control Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left: ESS Title & Persona Badge */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-sky-500 text-white flex items-center justify-center font-bold shadow-xs">
            ESS
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-slate-900">
                {isUrdu ? 'ملازم سیلف سروس پورٹل' : 'Employee Self-Service (ESS) Portal'}
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Live HRMS
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Authenticated Employee: <strong className="text-slate-800">{currentEmployee?.fullName || 'Loading...'}</strong> ({currentEmployee?.employeeId})
            </p>
          </div>
        </div>

        {/* Right: Persona Switcher, Language Toggle, and Status */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Persona Switcher Dropdown (for Demo/Admin testing only) */}
          {canSwitchEmployee && availableEmployees.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsSwitcherOpen(!isSwitcherOpen)}
                className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <User className="w-3.5 h-3.5 text-indigo-600" />
                <span>Switch Employee ({availableEmployees.length})</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {isSwitcherOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-200 z-50 p-2 max-h-72 overflow-y-auto animate-in fade-in zoom-in-95">
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
                    Test ESS as any Employee:
                  </div>
                  {availableEmployees.map((emp) => (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => {
                        setSelectedEmployeeId(emp.id);
                        setIsSwitcherOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer ${
                        currentEmployee?.id === emp.id
                          ? 'bg-indigo-50 text-indigo-700 font-bold'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div>
                        <div className="font-semibold">{emp.fullName}</div>
                        <div className="text-[10px] text-slate-400">
                          {emp.employeeId} • {emp.designationName}
                        </div>
                      </div>
                      {currentEmployee?.id === emp.id && (
                        <span className="text-[10px] text-indigo-600 font-bold">Active</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Language Toggle (English / اردو) */}
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
            className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg text-xs font-bold text-indigo-700 flex items-center gap-1.5 cursor-pointer"
            title="Toggle Language"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{language === 'en' ? 'اردو' : 'English'}</span>
          </button>

          {/* Refresh Profile */}
          <button
            type="button"
            onClick={() => refreshProfile()}
            className="p-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-600 cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ESS Sub-module Navigation Pills */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-xs overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {visibleNavTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = resolvedSubView === tab.key;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveSubView(tab.key)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span>{isUrdu ? tab.urduLabel : tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Render Active Subview */}
      <div>
        {resolvedSubView === 'dashboard' && canAccessView('ess-dashboard') && <EssDashboardSubView />}
        {resolvedSubView === 'profile' && canAccessView('ess-profile') && <EssProfileSubView />}
        {resolvedSubView === 'attendance' && canAccessView('ess-attendance') && <EssAttendanceSubView />}
        {resolvedSubView === 'leave' && canAccessView('ess-leave') && <EssLeaveSubView />}
        {resolvedSubView === 'regularization' && canAccessView('ess-regularization') && <EssRegularizationSubView />}
        {resolvedSubView === 'overtime' && canAccessView('ess-overtime') && <EssOvertimeSubView />}
        {resolvedSubView === 'salary-slips' && canAccessView('ess-salary-slips') && <EssSalarySlipsSubView />}
        {resolvedSubView === 'documents' && canAccessView('ess-documents') && <EssDocumentsSubView />}
        {resolvedSubView === 'profile-change' && canAccessView('ess-profile-change') && <EssProfileChangeSubView />}
        {resolvedSubView === 'loans' && canAccessView('ess-loans') && <EssLoansSubView />}
        {resolvedSubView === 'claims' && canAccessView('ess-claims') && <EssClaimsSubView />}
        {resolvedSubView === 'grievances' && canAccessView('ess-grievances') && <EssGrievancesSubView />}
        {resolvedSubView === 'training' && canAccessView('ess-training') && <EssTrainingSubView />}
        {resolvedSubView === 'hr-requests' && canAccessView('ess-hr-requests') && <EssHrRequestsSubView />}
        {resolvedSubView === 'all-requests' && canAccessView('ess-all-requests') && <EssAllRequestsSubView />}
        {resolvedSubView === 'manager' && canAccessView('ess-manager') && <EssManagerSubView />}
        {resolvedSubView === 'admin-dashboard' && canAccessView('ess-admin-dashboard') && <EssAdminDashboardSubView />}
      </div>
    </div>
  );
};

export const EssView: React.FC<EssViewProps> = ({ currentSubView, onNavigateSubView }) => {
  return (
    <EssProvider initialSubView={currentSubView} onNavigateSubView={onNavigateSubView}>
      <EssViewInner />
    </EssProvider>
  );
};
