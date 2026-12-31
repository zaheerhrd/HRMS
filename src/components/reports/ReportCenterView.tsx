import React, { useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  DollarSign,
  Clock,
  FileX2,
  CreditCard,
  Users,
  ShieldCheck,
  ChevronRight,
  ArrowLeft,
  FileBarChart,
  Inbox,
  CalendarDays,
  Search,
  X,
  Receipt,
  Calculator,
  Landmark,
  History,
  FileSpreadsheet,
  Table2,
  Layers,
  Fuel,
  Award,
  CalendarCheck,
  CalendarRange,
  Building2,
  CalendarClock,
  Fingerprint,
  LogOut,
  AlertCircle,
  BookOpen,
  UserCheck,
  IdCard,
  HeartPulse,
  KeyRound,
  Wallet,
  Briefcase,
  MapPin,
  Cpu,
  ArrowRightLeft,
  ClipboardCheck,
  Calendar,
  TrendingDown,
  FileText,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { SavedReportConfig } from '../../types/analytics';
import {
  REPORTS,
  REPORT_CATEGORIES,
  ReportCategoryKey,
  ReportDef,
  openFilterWindow,
  savedReportToReportDef,
} from './reportCatalog';

const CATEGORY_ICONS: Record<ReportCategoryKey, React.ElementType> = {
  recruitment: UserPlus,
  payroll: DollarSign,
  attendance: Clock,
  leaves: CalendarDays,
  settlements: FileX2,
  loans: CreditCard,
  workforce: Users,
  'hr-letters': FileText,
  security: ShieldCheck,
};

const REPORT_ICONS: Record<string, React.ElementType> = {
  // Payroll
  'salary-slips': Receipt,
  'yearly-tax': Calculator,
  'monthly-eobi': Landmark,
  'monthly-pessi': ShieldCheck,
  'eobi-pessi-history': History,
  'monthly-salary-summary': FileSpreadsheet,
  'monthly-salary-report': Table2,
  'salary-structure': Layers,
  'monthly-fuel-allowance': Fuel,
  'fuel-allocation-report': Fuel,
  'annual-salary-certificate': Award,
  'employee-annual-salary': FileSpreadsheet,
  'salary-certificate': Receipt,
  'salary-verification-letter': ShieldCheck,
  'experience-certificate': Award,
  'service-certificate': History,
  'employment-certificate': UserCheck,
  'appointment-letter': Briefcase,
  'confirmation-letter': ClipboardCheck,
  'promotion-letter': Award,
  'increment-letter': DollarSign,
  'transfer-letter': ArrowRightLeft,
  'allowances-register': DollarSign,
  'deduction-register': TrendingDown,
  // Attendance
  'daily-attendance': CalendarCheck,
  'monthly-muster-roll': CalendarRange,
  'employee-attendance-statement': UserCheck,
  'late-coming': Clock,
  'early-leaving': LogOut,
  'missing-punch': AlertCircle,
  'attendance-machine-sync': Cpu,
  'shift-change-history': ArrowRightLeft,
  'shift-assignment-register': ClipboardCheck,
  // Leave Management
  'employee-leave-history': CalendarClock,
  'monthly-leave-summary': CalendarRange,
  'department-leave-summary': Building2,
  'leave-type-summary': Layers,
  'leave-balance': CalendarCheck,
  'half-day-leave': CalendarCheck,
  'consecutive-leave': CalendarDays,
  'leave-calendar': Calendar,
  // Loans
  'loan-recovery-ledger': Wallet,
  'employee-loan-ledger': BookOpen,
  'salary-advance-register': CreditCard,
  'salary-advance-recovery': History,
  'loan-settlement-report': ClipboardCheck,
  'loan-adjustment-report': ArrowRightLeft,
  'skipped-instalment-report': AlertCircle,
  'loan-closure-register': FileX2,
  // Employee Records
  'employee-dossier': IdCard,
  'new-joiners': UserPlus,
  'cnic-expiry': Fingerprint,
  'blood-group': HeartPulse,
  'department-employee-list': Building2,
  'designation-employee-list': Briefcase,
  'location-employee-list': MapPin,
  'company-employee-list': Landmark,
  // Security & Audit
  'roles-permissions-audit': KeyRound,
  'user-login-audit': ShieldCheck,
};

export const ReportCenterView: React.FC = () => {
  const { authFetch, canAccessView } = useAuth();
  const [categoryKey, setCategoryKey] = useState<ReportCategoryKey | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [customReports, setCustomReports] = useState<ReportDef[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await (authFetch
          ? authFetch('/api/analytics/custom-reports')
          : fetch('/api/analytics/custom-reports'));
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setCustomReports(data.map((r: SavedReportConfig) => savedReportToReportDef(r)));
          }
        }
      } catch {
        /* fallback gracefully to static Crystal reports */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authFetch]);

  const allReports = useMemo(() => [...customReports, ...REPORTS], [customReports]);

  const visibleReports = useMemo(
    () =>
      allReports.filter((r) =>
        r.customReportId
          ? canAccessView(r.viewKey) || canAccessView('reports-custom')
          : canAccessView(r.viewKey)
      ),
    [allReports, canAccessView]
  );

  const category = REPORT_CATEGORIES.find((c) => c.key === categoryKey) || null;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const categoryReports = useMemo(() => {
    const base = visibleReports.filter((r) => r.category === categoryKey);
    if (!normalizedQuery) return base;
    return base.filter(
      (r) =>
        r.title.toLowerCase().includes(normalizedQuery) ||
        r.description.toLowerCase().includes(normalizedQuery) ||
        (r.formCode && r.formCode.toLowerCase().includes(normalizedQuery))
    );
  }, [visibleReports, categoryKey, normalizedQuery]);

  const globalSearchResults = useMemo(() => {
    if (category || !normalizedQuery) return [];
    return visibleReports.filter(
      (r) =>
        r.title.toLowerCase().includes(normalizedQuery) ||
        r.description.toLowerCase().includes(normalizedQuery) ||
        (r.formCode && r.formCode.toLowerCase().includes(normalizedQuery))
    );
  }, [visibleReports, category, normalizedQuery]);

  const openReport = (report: ReportDef) => {
    setPopupBlocked(!openFilterWindow(report.id, report));
  };

  const selectCategory = (key: ReportCategoryKey | null) => {
    setCategoryKey(key);
    setSearchQuery('');
  };

  const renderReportCard = (r: ReportDef) => {
    const Icon = REPORT_ICONS[r.id] || CATEGORY_ICONS[r.category];
    return (
      <button
        key={r.id}
        type="button"
        onClick={() => openReport(r)}
        className="group w-full text-left bg-white border border-slate-200 hover:border-indigo-300 hover:bg-slate-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded-lg px-3.5 py-2.5 transition-colors duration-150 flex items-center gap-3 cursor-pointer min-w-0"
      >
        <div className="w-8 h-8 rounded-md bg-slate-100 text-slate-600 group-hover:bg-slate-900 group-hover:text-emerald-400 transition-colors duration-150 flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-slate-900 truncate">
              {r.title}
            </span>
            <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-600 group-hover:text-indigo-700 whitespace-nowrap">
              Filters <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>

          <p className="text-[11.5px] text-slate-500 truncate mt-0.5" title={r.description}>
            {r.description}
          </p>

          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400 mt-1 tabular-nums truncate">
            {r.formCode && (
              <>
                <span className="font-mono font-medium text-slate-500">{r.formCode}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>
              {r.params.length} {r.params.length === 1 ? 'filter' : 'filters'}
            </span>
            {r.badgeLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-emerald-700">{r.badgeLabel}</span>
              </>
            )}
            {!category && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500">
                  {REPORT_CATEGORIES.find((c) => c.key === r.category)?.label}
                </span>
              </>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-emerald-700">
            <FileBarChart className="w-3.5 h-3.5" />
            <span>Report Center</span>
            {category && (
              <>
                <span className="text-slate-300" aria-hidden="true">/</span>
                <span className="text-slate-600 tabular-nums">
                  {categoryReports.length} {categoryReports.length === 1 ? 'report' : 'reports'}
                </span>
              </>
            )}
          </div>
          <h1 className="text-lg font-bold text-slate-900 mt-0.5 truncate">
            {category ? category.label : 'All Reports'}
          </h1>
          <p className="text-xs text-slate-500 truncate">
            {category
              ? category.description
              : 'Select a category or search across reports. Each report opens in its own filter and viewer windows.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={category ? `Filter ${category.label.toLowerCase()}...` : 'Search all reports...'}
              aria-label="Search reports"
              className="w-56 sm:w-60 border border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 rounded-lg pl-8 pr-7 py-1.5 text-xs bg-white text-slate-800 placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {category && (
            <button
              type="button"
              onClick={() => selectCategory(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg px-3 py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All categories
            </button>
          )}
        </div>
      </div>

      {popupBlocked && (
        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
          Your browser blocked the new window. Allow pop-ups for this site (look for the icon in the address bar),
          then click the report again.
        </div>
      )}

      {/* Quick global search results when on Level 1 */}
      {!category && normalizedQuery && (
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-slate-500 tabular-nums">
            {globalSearchResults.length} {globalSearchResults.length === 1 ? 'report matches' : 'reports match'} “{searchQuery.trim()}”
          </div>
          {globalSearchResults.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-lg py-8 px-4 text-center">
              <Inbox className="w-6 h-6 text-slate-300 mx-auto" />
              <div className="text-xs font-semibold text-slate-700 mt-2">No matching reports</div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-2 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {globalSearchResults.map(renderReportCard)}
            </div>
          )}
        </div>
      )}

      {/* Level 1: compact categories grid */}
      {!category && !normalizedQuery && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {REPORT_CATEGORIES.map((c) => {
            const Icon = CATEGORY_ICONS[c.key];
            const count = visibleReports.filter((r) => r.category === c.key).length;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => selectCategory(c.key)}
                className="group text-left bg-white border border-slate-200 hover:border-indigo-300 hover:bg-slate-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded-lg px-4 py-3.5 transition-colors duration-150 cursor-pointer flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-md bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">{c.label}</span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-indigo-500 shrink-0" />
                  </div>
                  <p className="text-[11.5px] text-slate-500 line-clamp-2 mt-0.5 leading-snug">
                    {c.description}
                  </p>
                  <div className="text-[11px] mt-1.5 tabular-nums">
                    {count > 0 ? (
                      <span className="font-medium text-emerald-700">
                        {count} {count === 1 ? 'report' : 'reports'}
                      </span>
                    ) : (
                      <span className="text-slate-400">Reports coming next</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Level 2: compact 2-column reports grid for the chosen category */}
      {category && (
        <div>
          {categoryReports.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-lg p-8 text-center">
              <Inbox className="w-7 h-7 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-700 mt-2.5">
                {normalizedQuery ? 'No reports match your search' : 'No reports here yet'}
              </div>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {normalizedQuery
                  ? `No ${category.label.toLowerCase()} reports match “${searchQuery.trim()}”.`
                  : `No ${category.label.toLowerCase()} reports have been added to the Report Center yet, or you do not have permission to open them.`}
              </p>
              {normalizedQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-3 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {categoryReports.map(renderReportCard)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
