import React, { useEffect, useState } from 'react';
import { AttendanceDashboard } from './AttendanceDashboard.tsx';
import { DailyAttendanceView } from './DailyAttendanceView.tsx';
import { AttendanceCalendarView } from './AttendanceCalendarView.tsx';
import { AttendanceTransactionsView } from './AttendanceTransactionsView.tsx';
import { RawPunchesView } from './RawPunchesView.tsx';
import { ShiftManagementView } from './ShiftManagementView.tsx';
import { ShiftRosterView } from './ShiftRosterView.tsx';
import { WeeklyOffSwapView } from './WeeklyOffSwapView.tsx';
import { LateEarlyAttendanceView } from './LateEarlyAttendanceView.tsx';
import { MissingAttendanceView } from './MissingAttendanceView.tsx';
import { OvertimeView } from './OvertimeView.tsx';
import { AttendanceRegularizationView } from './AttendanceRegularizationView.tsx';
import { AttendanceApprovalView } from './AttendanceApprovalView.tsx';
import { AttendanceProcessingView } from './AttendanceProcessingView.tsx';
import { AttendanceClosingView } from './AttendanceClosingView.tsx';
import { AttendanceReportsView } from './AttendanceReportsView.tsx';
import { DeviceIntegrationDashboard } from './deviceIntegration/DeviceIntegrationDashboard.tsx';
import {
  Clock,
  Calendar,
  Layers,
  Fingerprint,
  Cpu,
  Sliders,
  CalendarDays,
  ArrowRightLeft,
  AlertTriangle,
  AlertCircle,
  TrendingUp,
  Sparkles,
  SlidersHorizontal,
  CheckCircle2,
  Play,
  Lock,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';

export type AttendanceSubView =
  | 'dashboard'
  | 'daily'
  | 'calendar'
  | 'transactions'
  | 'punches'
  | 'devices'
  | 'shifts'
  | 'roster'
  | 'offSwaps'
  | 'lateEarly'
  | 'missing'
  | 'overtime'
  | 'regularization'
  | 'approvals'
  | 'processing'
  | 'closing'
  | 'reports';

interface AttendanceViewProps {
  currentSubView?: AttendanceSubView;
  onNavigateSubView?: (subView: AttendanceSubView) => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  currentSubView = 'dashboard',
  onNavigateSubView,
}) => {
  const { currentUser } = useAuth();
  const [internalSubView, setInternalSubView] = useState<AttendanceSubView>(currentSubView);

  const activeSubView = currentSubView || internalSubView;

  const handleSubViewChange = (nextSub: AttendanceSubView) => {
    setInternalSubView(nextSub);
    if (onNavigateSubView) {
      onNavigateSubView(nextSub);
    }
  };

  const mapToViewKey = (id: AttendanceSubView) => {
    if (id === 'lateEarly') return 'attendance-late-early';
    if (id === 'offSwaps') return 'attendance-off-swaps';
    return `attendance-${id}`;
  };

  const navItems: Array<{ id: AttendanceSubView; label: string; icon: any }> = [
    { id: 'dashboard', label: 'Dashboard', icon: Clock },
    { id: 'daily', label: 'Daily Attendance', icon: Calendar },
    { id: 'calendar', label: 'Calendar View', icon: CalendarDays },
    { id: 'transactions', label: 'Transactions & Pairing', icon: Layers },
    { id: 'punches', label: 'Raw Punches (Layer 1)', icon: Fingerprint },
    { id: 'devices', label: 'Device Integration', icon: Cpu },
    { id: 'shifts', label: 'Shift Rules', icon: Sliders },
    { id: 'roster', label: 'Shift Roster', icon: CalendarDays },
    { id: 'offSwaps', label: 'Weekly Off Swap', icon: ArrowRightLeft },
    { id: 'lateEarly', label: 'Late / Early', icon: AlertTriangle },
    { id: 'missing', label: 'Missing Punches', icon: AlertCircle },
    { id: 'overtime', label: 'Overtime Ledger', icon: TrendingUp },
    { id: 'regularization', label: 'Regularizations', icon: SlidersHorizontal },
    { id: 'approvals', label: 'Approval Queue', icon: CheckCircle2 },
    { id: 'processing', label: 'Batch Engine', icon: Play },
    { id: 'closing', label: 'Period Closing', icon: Lock },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
  ];

  const visibleNavItems = filterAccessibleTabs(currentUser, navItems, (item) =>
    mapToViewKey(item.id)
  );
  const resolvedSubView = visibleNavItems.some((item) => item.id === activeSubView)
    ? activeSubView
    : visibleNavItems[0]?.id;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== activeSubView) {
      handleSubViewChange(resolvedSubView);
    }
  }, [resolvedSubView, activeSubView]);

  return (
    <div className="space-y-6">
      {/* Navigation Pills Bar */}
      {visibleNavItems.length > 0 && (
        <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = resolvedSubView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSubViewChange(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Render Subview Content */}
      <div className="transition-opacity duration-200">
        {resolvedSubView === 'dashboard' && <AttendanceDashboard onNavigateSubView={handleSubViewChange} />}
        {resolvedSubView === 'daily' && <DailyAttendanceView onNavigateSubView={handleSubViewChange} />}
        {resolvedSubView === 'calendar' && <AttendanceCalendarView />}
        {resolvedSubView === 'transactions' && <AttendanceTransactionsView />}
        {resolvedSubView === 'punches' && <RawPunchesView />}
        {resolvedSubView === 'devices' && <DeviceIntegrationDashboard />}
        {resolvedSubView === 'shifts' && <ShiftManagementView />}
        {resolvedSubView === 'roster' && <ShiftRosterView />}
        {resolvedSubView === 'offSwaps' && <WeeklyOffSwapView />}
        {resolvedSubView === 'lateEarly' && <LateEarlyAttendanceView />}
        {resolvedSubView === 'missing' && <MissingAttendanceView />}
        {resolvedSubView === 'overtime' && <OvertimeView />}
        {resolvedSubView === 'regularization' && <AttendanceRegularizationView />}
        {resolvedSubView === 'approvals' && <AttendanceApprovalView />}
        {resolvedSubView === 'processing' && <AttendanceProcessingView />}
        {resolvedSubView === 'closing' && <AttendanceClosingView />}
        {resolvedSubView === 'reports' && <AttendanceReportsView />}
      </div>
    </div>
  );
};
