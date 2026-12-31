import React, { useState, useEffect } from 'react';
import {
  Building2,
  MapPin,
  GitBranch,
  Briefcase,
  Sliders,
  Clock,
  Calendar,
  FileCheck2,
  FileText,
  UserCheck,
  Shield,
  ShieldCheck,
  ArrowRight,
  Lock,
  Users,
  UserPlus,
  CreditCard,
  TrendingUp,
  GraduationCap,
  ArrowRightLeft,
  FolderGit2,
  Package,
  Banknote,
  HeartHandshake,
  Scale,
  UserMinus,
  HeartPulse,
  Wallet,
  BarChart3,
  Bell,
  Megaphone,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Vote,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import { getFirstPermittedModuleView } from '../../utils/rbacRules.ts';
import { ActiveNavView } from '../layout/Sidebar.tsx';
import { AnnouncementReaderModal, AnnouncementItem } from '../notifications/AnnouncementReaderModal.tsx';
import type { PollItem } from '../../types/poll.ts';

interface DashboardViewProps {
  onNavigate: (view: ActiveNavView) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { authFetch, currentUser, canAccessModule, canAccessView } = useAuth();
  const { selectedCompanyId, selectedCompany } = useCompany();

  const [stats, setStats] = useState({
    companies: 0,
    employees: 0,
    locations: 0,
    departments: 0,
    positions: 0,
    grades: 0,
    shifts: 0,
    policies: 0,
    templates: 0,
    workflows: 0,
    auditLogs: 0,
  });
  const [loading, setLoading] = useState(true);

  // Announcements bulletin state
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [activeAnnouncement, setActiveAnnouncement] = useState<AnnouncementItem | null>(null);
  const [isReaderOpen, setIsReaderOpen] = useState(false);
  const [activePolls, setActivePolls] = useState<PollItem[]>([]);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        setLoading(true);
        const url = selectedCompanyId
          ? `/api/dashboard/stats?companyId=${selectedCompanyId}`
          : '/api/dashboard/stats';
        const res = await authFetch(url);
        if (res.ok) setStats(await res.json());
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    const fetchAnnouncements = async () => {
      try {
        const url = `/api/announcements?view=employee&limit=3`;
        const res = await authFetch(url);
        if (res.ok) {
          const data = await res.json();
          setAnnouncements(data.announcements || []);
        }
      } catch (err) {
        console.warn('Failed to load dashboard announcements:', err);
      }
    };

    const fetchActivePolls = async () => {
      try {
        const res = await authFetch('/api/polls/my-polls');
        if (res.ok) {
          const data = await res.json();
          const list = (data.polls || []).filter((p: PollItem) => p.status === 'ACTIVE' && !p.isClosed);
          setActivePolls(list.slice(0, 3));
        }
      } catch (err) {
        console.warn('Failed to load dashboard polls:', err);
      }
    };

    fetchStats();
    fetchAnnouncements();
    fetchActivePolls();
  }, [selectedCompanyId]);

  const moduleLaunchers = [
    {
      module: 'admin-security',
      view: 'admin-security' as ActiveNavView,
      label: 'Admin & Security Hub',
      icon: ShieldCheck,
      iconBox: 'bg-emerald-500/20 text-emerald-300',
    },
    {
      module: 'org',
      view: 'companies' as ActiveNavView,
      label: 'Organization & HR Admin',
      icon: Building2,
      iconBox: 'bg-indigo-500/20 text-indigo-300',
    },
    {
      module: 'personnel',
      view: 'employees' as ActiveNavView,
      label: 'Employee Master',
      icon: Users,
      iconBox: 'bg-emerald-500/20 text-emerald-300',
    },
    {
      module: 'ess',
      view: 'ess-dashboard' as ActiveNavView,
      label: 'Employee Self-Service (ESS)',
      icon: UserCheck,
      iconBox: 'bg-indigo-500/20 text-indigo-300',
    },
    {
      module: 'mss',
      view: 'mss-dashboard' as ActiveNavView,
      label: 'Manager / HOD Portal (MSS)',
      icon: Users,
      iconBox: 'bg-teal-500/20 text-teal-300',
    },
    {
      module: 'documents',
      view: 'documents-dashboard' as ActiveNavView,
      label: 'Employee Documents & Records',
      icon: FolderGit2,
      iconBox: 'bg-sky-500/20 text-sky-300',
    },
    {
      module: 'recruitment',
      view: 'recruitment-dashboard' as ActiveNavView,
      label: 'Recruitment & Hiring',
      icon: Briefcase,
      iconBox: 'bg-indigo-500/20 text-indigo-300',
    },
    {
      module: 'onboarding',
      view: 'onboarding-dashboard' as ActiveNavView,
      label: 'Onboarding & Joining',
      icon: UserPlus,
      iconBox: 'bg-teal-500/20 text-teal-300',
    },
    {
      module: 'attendance',
      view: 'attendance-dashboard' as ActiveNavView,
      label: 'Attendance & Time',
      icon: Clock,
      iconBox: 'bg-amber-500/20 text-amber-300',
    },
    {
      module: 'leave',
      view: 'leave-dashboard' as ActiveNavView,
      label: 'Leave Management',
      icon: Calendar,
      iconBox: 'bg-blue-500/20 text-blue-300',
    },
    {
      module: 'payroll',
      view: 'payroll-dashboard' as ActiveNavView,
      label: 'Payroll & Compensation',
      icon: CreditCard,
      iconBox: 'bg-emerald-500/20 text-emerald-300',
    },
    {
      module: 'performance',
      view: 'performance-dashboard' as ActiveNavView,
      label: 'Performance Management',
      icon: TrendingUp,
      iconBox: 'bg-purple-500/20 text-purple-300',
    },
    {
      module: 'training',
      view: 'training-dashboard' as ActiveNavView,
      label: 'Training & Development',
      icon: GraduationCap,
      iconBox: 'bg-indigo-500/20 text-indigo-300',
    },
    {
      module: 'movement',
      view: 'movement-dashboard' as ActiveNavView,
      label: 'Employee Movement & Career',
      icon: ArrowRightLeft,
      iconBox: 'bg-cyan-500/20 text-cyan-300',
    },
    {
      module: 'assets',
      view: 'assets-dashboard' as ActiveNavView,
      label: 'Assets & Custody',
      icon: Package,
      iconBox: 'bg-blue-500/20 text-blue-300',
    },
    {
      module: 'loans',
      view: 'loans-dashboard' as ActiveNavView,
      label: 'Loans & Advances',
      icon: Banknote,
      iconBox: 'bg-emerald-500/20 text-emerald-300',
    },
    {
      module: 'er',
      view: 'er-dashboard' as ActiveNavView,
      label: 'Employee Relations',
      icon: HeartHandshake,
      iconBox: 'bg-rose-500/20 text-rose-300',
    },
    {
      module: 'discipline',
      view: 'discipline-dashboard' as ActiveNavView,
      label: 'Discipline Management',
      icon: Scale,
      iconBox: 'bg-red-500/20 text-red-300',
    },
    {
      module: 'separation',
      view: 'separation-dashboard' as ActiveNavView,
      label: 'Separation Management',
      icon: UserMinus,
      iconBox: 'bg-amber-500/20 text-amber-300',
    },
    {
      module: 'compliance',
      view: 'compliance-dashboard' as ActiveNavView,
      label: 'Statutory Compliance',
      icon: Shield,
      iconBox: 'bg-indigo-500/20 text-indigo-300',
    },
    {
      module: 'safety',
      view: 'safety-dashboard' as ActiveNavView,
      label: 'Health, Safety & Welfare',
      icon: HeartPulse,
      iconBox: 'bg-teal-500/20 text-teal-300',
    },
    {
      module: 'benefits',
      view: 'benefits-dashboard' as ActiveNavView,
      label: 'Benefits Administration',
      icon: Wallet,
      iconBox: 'bg-violet-500/20 text-violet-300',
    },
    {
      module: 'analytics',
      view: 'analytics-management' as ActiveNavView,
      label: 'HR Reporting & Analytics',
      icon: BarChart3,
      iconBox: 'bg-sky-500/20 text-sky-300',
    },
    {
      module: 'notifications',
      view: 'notifications-inbox' as ActiveNavView,
      label: 'Notifications & Alerts',
      icon: Bell,
      iconBox: 'bg-slate-400/20 text-slate-200',
    },
  ];

  const visibleModules = moduleLaunchers
    .filter((m) => canAccessModule(m.module))
    .map((m) => ({
      ...m,
      view: getFirstPermittedModuleView(currentUser, m.module, m.view),
    }));

  const statCards = [
    {
      label: 'Total Workforce',
      count: stats.employees,
      icon: Users,
      view: 'employees' as ActiveNavView,
      color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    },
    {
      label: 'Legal Entities',
      count: stats.companies,
      icon: Building2,
      view: 'companies' as ActiveNavView,
      color: 'text-indigo-600 bg-indigo-50 border-indigo-100',
    },
    {
      label: 'Plants & Locations',
      count: stats.locations,
      icon: MapPin,
      view: 'locations' as ActiveNavView,
      color: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    },
    {
      label: 'Departments',
      count: stats.departments,
      icon: GitBranch,
      view: 'departments' as ActiveNavView,
      color: 'text-blue-600 bg-blue-50 border-blue-100',
    },
    {
      label: 'Job Positions (Seats)',
      count: stats.positions,
      icon: Briefcase,
      view: 'positions' as ActiveNavView,
      color: 'text-purple-600 bg-purple-50 border-purple-100',
    },
    {
      label: 'Career Grades',
      count: stats.grades,
      icon: Sliders,
      view: 'grades' as ActiveNavView,
      color: 'text-amber-600 bg-amber-50 border-amber-100',
    },
    {
      label: 'Work Shifts',
      count: stats.shifts,
      icon: Clock,
      view: 'shifts' as ActiveNavView,
      color: 'text-rose-600 bg-rose-50 border-rose-100',
    },
    {
      label: 'HR Policies',
      count: stats.policies,
      icon: FileCheck2,
      view: 'policies' as ActiveNavView,
      color: 'text-teal-600 bg-teal-50 border-teal-100',
    },
    {
      label: 'Document Templates',
      count: stats.templates,
      icon: FileText,
      view: 'templates' as ActiveNavView,
      color: 'text-cyan-600 bg-cyan-50 border-cyan-100',
    },
    {
      label: 'Approval Workflows',
      count: stats.workflows,
      icon: UserCheck,
      view: 'approvals' as ActiveNavView,
      color: 'text-violet-600 bg-violet-50 border-violet-100',
    },
  ];

  const visibleStatCards = statCards.filter((card) => canAccessView(card.view));

  const hierarchyTiers = [
    {
      step: 1,
      title: 'Legal Company Entity',
      description: 'Tax registration, NTN, STRN, corporate address',
      badgeClass: 'bg-slate-900 text-white',
      view: 'companies' as ActiveNavView,
    },
    {
      step: 2,
      title: 'Physical Locations & Plants',
      description: 'Head office, factory plants, regional commercial branches',
      badgeClass: 'bg-indigo-600 text-white',
      view: 'locations' as ActiveNavView,
    },
    {
      step: 3,
      title: 'Functional Departments & Sections',
      description: 'Recursive tree hierarchy with sub-department operational units',
      badgeClass: 'bg-blue-600 text-white',
      view: 'departments' as ActiveNavView,
    },
    {
      step: 4,
      title: 'Positions (Seats) & Designations',
      description: 'Sanctioned headcount seats decoupled from job titles',
      badgeClass: 'bg-purple-600 text-white',
      view: 'positions' as ActiveNavView,
    },
  ];

  const visibleHierarchyTiers = hierarchyTiers.filter((tier) => canAccessView(tier.view));

  return (
    <div className="space-y-8">
      {/* Enterprise Header & Symmetrical Module Launcher */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 sm:p-7 text-white shadow-md">
        <div className="max-w-3xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
            {selectedCompany ? selectedCompany.companyName : 'Enterprise HR Administration'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">
            Unified human resource system covering personnel operations, onboarding, biometric attendance,
            leave workflows, and role-authorized enterprise modules.
          </p>
        </div>

        {visibleModules.length > 0 && (
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {visibleModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.module}
                  type="button"
                  onClick={() => onNavigate(mod.view)}
                  className="w-full h-10 px-3 rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 hover:border-white/30 text-white text-xs font-semibold flex items-center gap-2.5 text-left transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <span className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${mod.iconBox}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="truncate whitespace-nowrap flex-1">{mod.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Official Announcements & Circulars Bulletin */}
      {announcements.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Megaphone className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                  Official Company Announcements & Directives
                </h3>
                <p className="text-[11px] text-slate-500">
                  Critical circulars, gazetted holiday schedules, and operational notices
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('notifications-inbox' as ActiveNavView)}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {announcements.map((ann) => {
              const isUrgent = ann.priority === 'URGENT';
              const isImportant = ann.priority === 'IMPORTANT';

              return (
                <div
                  key={ann.id}
                  onClick={() => {
                    setActiveAnnouncement(ann);
                    setIsReaderOpen(true);
                    if (!ann.isRead) {
                      authFetch(`/api/announcements/${ann.id}/read`, { method: 'POST' }).catch(() => {});
                    }
                  }}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer hover:shadow-xs flex flex-col justify-between ${
                    isUrgent
                      ? 'border-rose-300 bg-rose-50/20 hover:border-rose-400'
                      : isImportant
                      ? 'border-amber-300 bg-amber-50/20 hover:border-amber-400'
                      : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                        {formatStatusLabel(ann.category)}
                      </span>
                      {isUrgent && (
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-100 border border-rose-300 px-1.5 py-0.5 rounded animate-pulse">
                          Urgent
                        </span>
                      )}
                      {ann.acknowledgementRequired && !ann.isAcknowledged && (
                        <span className="text-[10px] font-bold text-purple-700 bg-purple-100 border border-purple-200 px-1.5 py-0.5 rounded">
                          Signoff
                        </span>
                      )}
                    </div>

                    <h4 className="text-xs font-bold text-slate-900 line-clamp-2 hover:text-indigo-600 transition-colors">
                      {ann.title}
                    </h4>

                    <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                      {ann.description}
                    </p>
                  </div>

                  <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                    <span>
                      {ann.publishedAt ? formatDate(ann.publishedAt) : ''}
                    </span>
                    <span className="text-indigo-600 font-semibold flex items-center gap-0.5">
                      Read <ArrowRight className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Workplace Polls & Voting Bulletin */}
      {activePolls.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Vote className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                  Active Workplace Ballots & Polls
                </h3>
                <p className="text-[11px] text-slate-500">
                  Participate in company decision-making, surveys, and employee feedback
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('notifications-polls' as ActiveNavView)}
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-800 flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>View All Polls</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {activePolls.map((poll) => {
              const hasVoted = poll.hasVoted;

              return (
                <div
                  key={poll.id}
                  onClick={() => onNavigate('notifications-polls' as ActiveNavView)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer hover:shadow-xs flex flex-col justify-between ${
                    hasVoted
                      ? 'border-emerald-200 bg-emerald-50/20 hover:border-emerald-300'
                      : 'border-indigo-200 bg-indigo-50/20 hover:border-indigo-300'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                        {formatStatusLabel(poll.category)}
                      </span>
                      {poll.isAnonymous && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-300 px-1.5 py-0.5 rounded">
                          Secret Ballot
                        </span>
                      )}
                      {hasVoted ? (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-300 px-1.5 py-0.5 rounded flex items-center gap-1">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Voted
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded">
                          Vote Pending
                        </span>
                      )}
                    </div>

                    <h4 className="text-xs font-bold text-slate-900 line-clamp-2 hover:text-emerald-600 transition-colors">
                      {poll.title}
                    </h4>

                    <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                      {poll.description}
                    </p>
                  </div>

                  <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                    <span>
                      Closes: {poll.closedAt ? formatDate(poll.closedAt) : 'Open'}
                    </span>
                    <span className="text-emerald-600 font-semibold flex items-center gap-0.5">
                      {hasVoted ? 'View Results' : 'Cast Vote'} <ArrowRight className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Metric Counters */}
      {visibleStatCards.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              {canAccessModule('org') ? 'Organizational Structure Metrics' : 'Workforce Summary'}
            </h2>
            {selectedCompany && (
              <span className="text-xs text-indigo-600 font-semibold">
                Filtered to: {selectedCompany.companyCode}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {visibleStatCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  onClick={() => onNavigate(card.view)}
                  className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-indigo-300 cursor-pointer transition-all group flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500 truncate">{card.label}</span>
                    <div className={`p-2 rounded-lg border shrink-0 ${card.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between">
                    <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                      {loading ? '—' : card.count}
                    </span>
                    <span className="text-xs text-indigo-600 font-medium group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5 whitespace-nowrap">
                      Manage <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Enterprise Hierarchy Matrix (Full Width Symmetrical Layout) */}
      {canAccessModule('org') && visibleHierarchyTiers.length > 0 && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Enterprise Hierarchy Matrix</h3>
              <p className="text-xs text-slate-500">Relational data schema maintaining organizational integrity</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {visibleHierarchyTiers.map((tier) => (
              <button
                key={tier.step}
                type="button"
                onClick={() => onNavigate(tier.view)}
                className="flex flex-col justify-between p-4 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200/70 hover:border-indigo-300 text-left transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2.5">
                  <span
                    className={`w-6 h-6 rounded-full ${tier.badgeClass} flex items-center justify-center font-bold text-[11px] tabular-nums`}
                  >
                    {tier.step}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <span className="font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors block mb-1">
                    {tier.title}
                  </span>
                  <p className="text-slate-500 text-[11px] leading-relaxed">{tier.description}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Dashboard Announcement Reader Modal */}
      <AnnouncementReaderModal
        announcement={activeAnnouncement}
        isOpen={isReaderOpen}
        onClose={() => setIsReaderOpen(false)}
        onAcknowledged={(id) => {
          setAnnouncements((prev) =>
            prev.map((a) => (a.id === id ? { ...a, isAcknowledged: true } : a))
          );
        }}
      />
    </div>
  );
};

