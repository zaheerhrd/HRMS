import React, { useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { MssProvider, useMss, MssSubView } from './MssContext';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { MssDashboardSubView } from './MssDashboardSubView';
import { MssTeamAvailabilityCalendarSubView } from './MssTeamAvailabilityCalendarSubView';
import { MssTeamDirectorySubView } from './MssTeamDirectorySubView';
import { MssTeamAttendanceSubView } from './MssTeamAttendanceSubView';
import { MssLeaveApprovalsSubView } from './MssLeaveApprovalsSubView';
import { MssAttendanceApprovalsSubView } from './MssAttendanceApprovalsSubView';
import { MssOvertimeApprovalsSubView } from './MssOvertimeApprovalsSubView';
import { MssEmployeeRequestsSubView } from './MssEmployeeRequestsSubView';
import { MssPerformanceReviewsSubView } from './MssPerformanceReviewsSubView';
import { MssManpowerRequisitionsSubView } from './MssManpowerRequisitionsSubView';
import { MssTrainingRequestsSubView } from './MssTrainingRequestsSubView';
import { MssDisciplinaryRecommendationsSubView } from './MssDisciplinaryRecommendationsSubView';
import { MssTeamReportsSubView } from './MssTeamReportsSubView';
import { MssApprovalHistorySubView } from './MssApprovalHistorySubView';
import { MssDelegatedApprovalsSubView } from './MssDelegatedApprovalsSubView';
import {
  Users,
  LayoutDashboard,
  CalendarCheck,
  CalendarDays,
  Clock,
  Layers,
  Award,
  Users2,
  GraduationCap,
  AlertTriangle,
  FileSpreadsheet,
  History,
  UserCheck,
  Building2,
  ShieldCheck,
  ChevronDown,
  User,
} from 'lucide-react';

interface MssViewProps {
  initialSubView?: MssSubView;
  onNavigateSubView?: (view: MssSubView) => void;
}

const MssContent: React.FC = () => {
  const { currentUser, canAccessView } = useAuth();
  const {
    activeSubView,
    setActiveSubView,
    activeManagerId,
    setActiveManagerId,
    managersList,
    managerProfile,
    managerScope,
    canSwitchManager,
    loading,
  } = useMss();

  const navItems: Array<{ key: MssSubView; label: string; icon: React.ElementType }> = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'availability-calendar', label: 'Availability Calendar', icon: CalendarDays },
    { key: 'team', label: 'Team Directory', icon: Users },
    { key: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { key: 'leaves', label: 'Leave Approvals', icon: CalendarDays },
    { key: 'regularizations', label: 'Regularizations', icon: Clock },
    { key: 'overtimes', label: 'Overtime', icon: Clock },
    { key: 'requests', label: 'All Requests', icon: Layers },
    { key: 'performance', label: 'Performance', icon: Award },
    { key: 'requisitions', label: 'Manpower Requisitions', icon: Users2 },
    { key: 'training', label: 'Training', icon: GraduationCap },
    { key: 'discipline', label: 'Discipline', icon: AlertTriangle },
    { key: 'reports', label: 'Team Reports', icon: FileSpreadsheet },
    { key: 'history', label: 'Decision History', icon: History },
    { key: 'delegations', label: 'Delegations', icon: UserCheck },
  ];

  const visibleNavItems = useMemo(
    () => filterAccessibleTabs(currentUser, navItems, (item) => `mss-${item.key}`),
    [currentUser]
  );

  const resolvedSubView: MssSubView = visibleNavItems.some((i) => i.key === activeSubView)
    ? activeSubView
    : (visibleNavItems[0]?.key || 'dashboard');

  useEffect(() => {
    if (visibleNavItems.length > 0 && !visibleNavItems.some((i) => i.key === activeSubView)) {
      setActiveSubView(visibleNavItems[0].key);
    }
  }, [activeSubView, visibleNavItems, setActiveSubView]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Persona Switcher */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-5 text-white shadow-md border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-indigo-600/30 border border-indigo-400/30 flex items-center justify-center font-bold text-indigo-300 shadow-inner">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold tracking-tight">Manager / HOD Self-Service (MSS)</h1>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Supervisory Authority Active
                </span>
              </div>
              <p className="text-xs text-indigo-200/80 mt-0.5">
                Centralized supervisory portal: team roster, attendance verification, approval workflows & departmental governance
              </p>
            </div>
          </div>

          {/* Persona Switcher Dropdown (Restricted to Administrators) */}
          {canSwitchManager && managersList.length > 0 ? (
            <div className="flex items-center gap-2 self-start md:self-center bg-white/10 backdrop-blur-md p-1.5 rounded-xl border border-white/15">
              <User className="w-4 h-4 text-indigo-300 ml-2" />
              <div className="text-left pr-1">
                <span className="text-[9px] uppercase tracking-wider font-semibold text-indigo-300 block">
                  Switch Manager Scope (Admin):
                </span>
                <EmployeeSearchSelect
                  employees={managersList}
                  value={activeManagerId || ''}
                  onChange={(val) => setActiveManagerId(val)}
                  placeholder="Search manager by ID or name..."
                  emptyLabel="Select Manager"
                  theme="dark"
                  size="sm"
                  className="min-w-[230px]"
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 self-start md:self-center bg-white/10 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/15">
              <User className="w-4 h-4 text-emerald-400" />
              <div className="text-left">
                <span className="text-[9px] uppercase tracking-wider font-semibold text-emerald-300 block">
                  Active Supervisory Account
                </span>
                <span className="text-xs font-bold text-white block">
                  {managerProfile?.fullName || 'Manager'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Manager Scope Summary Bar */}
        {managerProfile && (
          <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between gap-4 flex-wrap text-xs text-indigo-100">
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="text-indigo-300 font-medium">Logged-In Role:</span>
                <span className="font-bold text-white">{managerProfile.fullName}</span>
                <span className="text-indigo-400">({managerProfile.employeeId})</span>
              </div>
              <span>&bull;</span>
              <div className="flex items-center gap-1.5">
                <span className="text-indigo-300 font-medium">Designation:</span>
                <span className="font-semibold text-white">{managerProfile.designationName || 'Management'}</span>
              </div>
              <span>&bull;</span>
              <div className="flex items-center gap-1.5">
                <span className="text-indigo-300 font-medium">Department:</span>
                <span className="font-semibold text-white">{managerProfile.departmentName || 'Operations'}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-white/15 text-white border border-white/20">
                <Users className="w-3 h-3 mr-1 text-indigo-300" />
                {managerScope?.directReportsCount || 0} Direct Reports
              </span>
              {(managerScope?.teamCount || 0) > (managerScope?.directReportsCount || 0) && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                  <Building2 className="w-3 h-3 mr-1 text-indigo-300" />
                  {managerScope?.teamCount} Total Team Scope (HOD)
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Horizontal SubView Navigation Pills */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-1.5 shadow-2xs flex items-center gap-1 overflow-x-auto">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = resolvedSubView === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveSubView(item.key)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active SubView Body */}
      <div>
        {resolvedSubView === 'dashboard' && canAccessView('mss-dashboard') && <MssDashboardSubView />}
        {resolvedSubView === 'availability-calendar' && canAccessView('mss-availability-calendar') && <MssTeamAvailabilityCalendarSubView />}
        {resolvedSubView === 'team' && canAccessView('mss-team') && <MssTeamDirectorySubView />}
        {resolvedSubView === 'attendance' && canAccessView('mss-attendance') && <MssTeamAttendanceSubView />}
        {resolvedSubView === 'leaves' && canAccessView('mss-leaves') && <MssLeaveApprovalsSubView />}
        {resolvedSubView === 'regularizations' && canAccessView('mss-regularizations') && <MssAttendanceApprovalsSubView />}
        {resolvedSubView === 'overtimes' && canAccessView('mss-overtimes') && <MssOvertimeApprovalsSubView />}
        {resolvedSubView === 'requests' && canAccessView('mss-requests') && <MssEmployeeRequestsSubView />}
        {resolvedSubView === 'performance' && canAccessView('mss-performance') && <MssPerformanceReviewsSubView />}
        {resolvedSubView === 'requisitions' && canAccessView('mss-requisitions') && <MssManpowerRequisitionsSubView />}
        {resolvedSubView === 'training' && canAccessView('mss-training') && <MssTrainingRequestsSubView />}
        {resolvedSubView === 'discipline' && canAccessView('mss-discipline') && <MssDisciplinaryRecommendationsSubView />}
        {resolvedSubView === 'reports' && canAccessView('mss-reports') && <MssTeamReportsSubView />}
        {resolvedSubView === 'history' && canAccessView('mss-history') && <MssApprovalHistorySubView />}
        {resolvedSubView === 'delegations' && canAccessView('mss-delegations') && <MssDelegatedApprovalsSubView />}
      </div>
    </div>
  );
};

export const MssView: React.FC<MssViewProps> = ({ initialSubView = 'dashboard', onNavigateSubView }) => {
  return (
    <MssProvider initialSubView={initialSubView} onSubViewChange={onNavigateSubView}>
      <MssContent />
    </MssProvider>
  );
};
