import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Loader2,
  Play,
  RotateCcw,
  X,
  ShieldAlert,
  FileBarChart,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Printer,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { CompanyProvider } from '../../context/CompanyContext';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect';
import { SavedReportConfig, ReportPreviewResult } from '../../types/analytics';
import { exportAnalyticsToExcel } from '../../utils/analyticsExcelExport';
import { exportTableToPDF, PDFSummaryCard } from '../../utils/pdfExport';
import { formatDate } from '../../utils/dateUtils';
import { CrystalDailyAttendanceView } from './CrystalDailyAttendanceView';
import { CrystalMonthlyMusterRollView } from './CrystalMonthlyMusterRollView';
import { CrystalSalarySlipsView } from './CrystalSalarySlipsView';
import { CrystalYearlyTaxView } from './CrystalYearlyTaxView';
import { CrystalMonthlyEobiView } from './CrystalMonthlyEobiView';
import { CrystalMonthlyPessiView } from './CrystalMonthlyPessiView';
import { CrystalEobiPessiHistoryView } from './CrystalEobiPessiHistoryView';
import { CrystalMonthlySalarySummaryView } from './CrystalMonthlySalarySummaryView';
import { CrystalSalaryStructureView } from './CrystalSalaryStructureView';
import { CrystalMonthlyFuelAllowanceView } from './CrystalMonthlyFuelAllowanceView';
import { CrystalFuelAllocationReportView } from './CrystalFuelAllocationReportView';
import { CrystalAnnualSalaryCertificateView } from './CrystalAnnualSalaryCertificateView';
import { CrystalEmployeeAnnualSalaryView } from './CrystalEmployeeAnnualSalaryView';
import { CrystalHrLetterView } from './CrystalHrLetterView';
import { CrystalLoanRecoveryLedgerView } from './CrystalLoanRecoveryLedgerView';
import { CrystalEmployeeLoanLedgerView } from './CrystalEmployeeLoanLedgerView';
import {
  CrystalLoanAdjustmentReportView,
  CrystalLoanClosureRegisterView,
  CrystalLoanSettlementReportView,
  CrystalSalaryAdvanceRecoveryView,
  CrystalSalaryAdvanceRegisterView,
  CrystalSkippedInstalmentReportView,
} from './CrystalLoanSuiteReportsView';
import { CrystalEmployeeDossierView } from './CrystalEmployeeDossierView';
import { CrystalNewJoinersView } from './CrystalNewJoinersView';
import { CrystalCnicExpiryView } from './CrystalCnicExpiryView';
import { CrystalBloodGroupView } from './CrystalBloodGroupView';
import { CrystalEmployeeListView } from './CrystalEmployeeListView';
import { CrystalEmployeeAttendanceStatementView } from './CrystalEmployeeAttendanceStatementView';
import { CrystalAttendanceExceptionView } from './CrystalAttendanceExceptionView';
import {
  CrystalDepartmentLeaveSummaryView,
  CrystalEmployeeLeaveHistoryView,
  CrystalLeaveBalanceView,
  CrystalLeaveTypeSummaryView,
  CrystalMonthlyLeaveSummaryView,
} from './CrystalLeaveReportsView';
import { CrystalRolesPermissionsAuditView } from './CrystalRolesPermissionsAuditView';
import { CrystalUserLoginAuditView } from './CrystalUserLoginAuditView';
import {
  CrystalMachineSyncReportView,
  CrystalShiftChangeHistoryView,
  CrystalShiftAssignmentRegisterView,
  CrystalHalfDayLeaveReportView,
  CrystalConsecutiveLeaveReportView,
  CrystalLeaveCalendarReportView,
  CrystalAllowancesRegisterView,
  CrystalDeductionRegisterView,
} from './CrystalOperationsReportsView';
import {
  ReportDef,
  ReportParam,
  getReport,
  openViewerWindow,
  savedReportToReportDef,
} from './reportCatalog';
import {
  deduplicateAndFilterPeriods,
  resolveNextSelectedPeriodId,
} from '../../utils/reportPeriodFilter';

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const todayLocal = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD

const offsetDateLocal = (daysAgo: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString('en-CA');
};

const currentFiscalStartYear = () => {
  const now = new Date();
  return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1; // July - June
};

const LIST_KEYS = [
  'companies',
  'departments',
  'locations',
  'shifts',
  'grades',
  'roles',
  'employees',
  'periods',
  'usersList',
  'users',
  'data',
  'items',
] as const;

const toList = (data: any): any[] => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  for (const k of LIST_KEYS) {
    if (Array.isArray(data[k])) return data[k];
  }
  return [];
};

const splitCsv = (val: string | undefined | null): string[] =>
  String(val || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const Centered: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
    <div className="max-w-sm text-center text-slate-600 text-sm space-y-3">{children}</div>
  </div>
);

interface MasterLookups {
  companies: any[];
  departments: any[];
  locations: any[];
  shifts: any[];
  grades: any[];
  roles: any[];
  employees: any[];
  periods: any[];
  users: any[];
}

/* ------------------------------------------------------------------ */
/* Window 2: the filter window                                         */
/* ------------------------------------------------------------------ */

const FilterWindow: React.FC<{ report: ReportDef }> = ({ report }) => {
  const { authFetch } = useAuth();

  const initialValues = useMemo(() => {
    const v: Record<string, string> = {};
    report.params.forEach((p) => {
      if (p.kind === 'date') {
        v[p.key] =
          p.defaultValue === 'FISCAL_START'
            ? `${currentFiscalStartYear()}-07-01`
            : p.defaultValue === 'MONTH_START'
            ? `${todayLocal().slice(0, 7)}-01`
            : todayLocal();
      } else if (p.kind === 'month') v[p.key] = todayLocal().slice(0, 7);
      else if (p.kind === 'fiscalYear') v[p.key] = String(currentFiscalStartYear());
      else if (p.kind === 'yesno') v[p.key] = p.defaultYes ? 'yes' : 'no';
      else if (p.kind === 'select' || p.kind === 'datePreset') v[p.key] = p.defaultValue || '';
      else v[p.key] = '';
    });
    return v;
  }, [report]);

  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [startDate, setStartDate] = useState<string>(() => {
    const dp = report.params.find((p) => p.kind === 'datePreset');
    if (dp?.defaultValue === '30D') return offsetDateLocal(30);
    if (dp?.defaultValue === '7D') return offsetDateLocal(7);
    if (dp?.defaultValue === 'TODAY') return todayLocal();
    return '';
  });
  const [endDate, setEndDate] = useState<string>(() => {
    const dp = report.params.find((p) => p.kind === 'datePreset');
    if (dp?.defaultValue === '30D' || dp?.defaultValue === '7D' || dp?.defaultValue === 'TODAY') {
      return todayLocal();
    }
    return '';
  });
  const [employeeCode, setEmployeeCode] = useState<string>('');
  const [lookups, setLookups] = useState<MasterLookups>({
    companies: [],
    departments: [],
    locations: [],
    shifts: [],
    grades: [],
    roles: [],
    employees: [],
    periods: [],
    users: [],
  });
  const [error, setError] = useState<string>('');
  const [popupBlocked, setPopupBlocked] = useState(false);

  const paramKinds = useMemo(() => new Set(report.params.map((p) => p.kind)), [report]);

  const containerRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setValues(initialValues);
    setEmployeeCode('');
    setError('');
  }, [initialValues]);

  useEffect(() => {
    document.title = `Filter - ${report.title}`;
  }, [report]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined' || !window.opener) return;

    const fitPopupHeight = () => {
      try {
        const chromeH = Math.max(0, window.outerHeight - window.innerHeight);
        const needed = Math.ceil(el.offsetHeight + chromeH + 4);
        const clamped = Math.min(Math.max(300, needed), window.screen.availHeight - 60);
        if (Math.abs(window.outerHeight - clamped) > 4) {
          window.resizeTo(Math.max(window.outerWidth, 540), clamped);
        }
      } catch {
        /* ignore if browser disallows resizeTo */
      }
    };

    const raf = requestAnimationFrame(fitPopupHeight);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fitPopupHeight) : null;
    observer?.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [report, error, popupBlocked, values]);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      const fetchList = async (url: string) => {
        try {
          const res = await authFetch(url);
          if (!res.ok) return [];
          return toList(await res.json());
        } catch {
          return [];
        }
      };

      const needComp =
        paramKinds.has('company') || paramKinds.has('companiesMulti') || paramKinds.has('employee');
      const needDept =
        paramKinds.has('department') || paramKinds.has('departmentsMulti') || paramKinds.has('employee');
      const needLoc = paramKinds.has('location');
      const needShift = paramKinds.has('shift');
      const needGrade = paramKinds.has('grade');
      const needRole = paramKinds.has('role');
      const needEmp = paramKinds.has('employee');
      const needPeriod = paramKinds.has('period');
      const needUser = paramKinds.has('user');

      const [companies, departments, locations, shifts, grades, roles, employees, periods, users] =
        await Promise.all([
          needComp ? fetchList('/api/companies') : Promise.resolve([]),
          needDept ? fetchList('/api/departments') : Promise.resolve([]),
          needLoc ? fetchList('/api/locations') : Promise.resolve([]),
          needShift ? fetchList('/api/shifts') : Promise.resolve([]),
          needGrade ? fetchList('/api/grades') : Promise.resolve([]),
          needRole ? fetchList('/api/roles') : Promise.resolve([]),
          needEmp ? fetchList('/api/employees') : Promise.resolve([]),
          needPeriod ? fetchList('/api/payroll/periods') : Promise.resolve([]),
          needUser ? fetchList('/api/admin/security/login-audit-register?limit=1') : Promise.resolve([]),
        ]);

      if (!active) return;

      const sortedPeriods = [...periods].sort((a, b) =>
        String(a.salaryMonth || '').localeCompare(String(b.salaryMonth || ''))
      );

      setLookups({
        companies,
        departments,
        locations,
        shifts,
        grades,
        roles,
        employees,
        periods: sortedPeriods,
        users,
      });

      const periodParam = report.params.find((p) => p.kind === 'period');
      if (periodParam && sortedPeriods.length > 0) {
        const preferred =
          [...sortedPeriods]
            .reverse()
            .find((p) => ['PAID', 'CLOSED', 'FINALIZED'].includes(String(p.status || '').toUpperCase())) ||
          sortedPeriods[0];
        setValues((prev) =>
          prev[periodParam.key] ? prev : { ...prev, [periodParam.key]: preferred.id }
        );
      }
    };

    loadAll();
    return () => {
      active = false;
    };
  }, [authFetch, paramKinds, report]);

  const setValue = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }));

  // Resolve active company selection (single or multi) for cascading filters
  const selectedCompanyIds = useMemo(() => {
    const ids = new Set<string>();
    const singleVal = values.company;
    if (singleVal) {
      const matched = lookups.companies.find(
        (c) => c.id === singleVal || c.companyName === singleVal || c.companyCode === singleVal
      );
      if (matched?.id) ids.add(matched.id);
    }
    const multiVals = splitCsv(values.companies);
    for (const mv of multiVals) {
      const matched = lookups.companies.find(
        (c) => c.id === mv || c.companyName === mv || c.companyCode === mv
      );
      if (matched?.id) ids.add(matched.id);
    }
    return Array.from(ids);
  }, [values.company, values.companies, lookups.companies]);

  const filteredPeriods = useMemo(
    () => deduplicateAndFilterPeriods(lookups.periods, selectedCompanyIds),
    [lookups.periods, selectedCompanyIds]
  );

  useEffect(() => {
    const periodParam = report.params.find((p) => p.kind === 'period');
    if (!periodParam || filteredPeriods.length === 0) return;
    setValues((prev) => {
      const currentVal = prev[periodParam.key] || '';
      const nextVal = resolveNextSelectedPeriodId(filteredPeriods, lookups.periods, currentVal);
      if (nextVal && nextVal !== currentVal) {
        return { ...prev, [periodParam.key]: nextVal };
      }
      return prev;
    });
  }, [report.params, filteredPeriods, lookups.periods]);

  const filteredDepartments = useMemo(() => {
    const hasCompanyField = lookups.departments.some((d) => Boolean(d.companyId));
    if (selectedCompanyIds.length === 0 || !hasCompanyField) return lookups.departments;
    return lookups.departments.filter(
      (d) => !d.companyId || selectedCompanyIds.includes(d.companyId)
    );
  }, [lookups.departments, selectedCompanyIds]);

  const filteredLocations = useMemo(() => {
    const hasCompanyField = lookups.locations.some((l) => Boolean(l.companyId));
    if (selectedCompanyIds.length === 0 || !hasCompanyField) return lookups.locations;
    return lookups.locations.filter(
      (l) => !l.companyId || selectedCompanyIds.includes(l.companyId)
    );
  }, [lookups.locations, selectedCompanyIds]);

  const filteredShifts = useMemo(() => {
    const hasCompanyField = lookups.shifts.some((s) => Boolean(s.companyId));
    if (selectedCompanyIds.length === 0 || !hasCompanyField) return lookups.shifts;
    return lookups.shifts.filter(
      (s) => !s.companyId || selectedCompanyIds.includes(s.companyId)
    );
  }, [lookups.shifts, selectedCompanyIds]);

  const filteredEmployees = useMemo(() => {
    let list = lookups.employees;
    if (selectedCompanyIds.length > 0) {
      const selectedCompanyNames = new Set(
        lookups.companies
          .filter((c) => selectedCompanyIds.includes(c.id))
          .flatMap((c) => [
            String(c.companyName || '').toLowerCase(),
            String(c.companyCode || '').toLowerCase(),
          ])
          .filter(Boolean)
      );
      list = list.filter((e) => {
        if (e.companyId && selectedCompanyIds.includes(e.companyId)) return true;
        const cName = String(e.companyName || '').toLowerCase();
        const cCode = String(e.companyCode || '').toLowerCase();
        return (cName && selectedCompanyNames.has(cName)) || (cCode && selectedCompanyNames.has(cCode));
      });
    }

    const singleDept = values.department;
    const multiDepts = splitCsv(values.departments);
    const activeDeptTokens = singleDept ? [singleDept] : multiDepts;
    if (activeDeptTokens.length > 0) {
      const tokenSet = new Set(activeDeptTokens.map((t) => t.toLowerCase()));
      list = list.filter((e) => {
        if (e.departmentId && tokenSet.has(String(e.departmentId).toLowerCase())) return true;
        const dName = String(e.departmentName || e.department || '').toLowerCase();
        return dName && tokenSet.has(dName);
      });
    }
    return list;
  }, [lookups.employees, lookups.companies, selectedCompanyIds, values.department, values.departments]);

  const reset = () => {
    setValues(initialValues);
    const dp = report.params.find((p) => p.kind === 'datePreset');
    if (dp?.defaultValue === '30D') {
      setStartDate(offsetDateLocal(30));
      setEndDate(todayLocal());
    } else if (dp?.defaultValue === '7D') {
      setStartDate(offsetDateLocal(7));
      setEndDate(todayLocal());
    } else if (dp?.defaultValue === 'TODAY') {
      setStartDate(todayLocal());
      setEndDate(todayLocal());
    } else {
      setStartDate('');
      setEndDate('');
    }
    setEmployeeCode('');
    setError('');
  };

  const fetchReport = () => {
    for (const p of report.params) {
      if (p.required && !String(values[p.key] || '').trim()) {
        setError(`Please choose: ${p.label.replace(' (optional)', '')}`);
        return;
      }
    }
    setError('');
    const out: Record<string, string> = { ...values };
    report.params.forEach((p) => {
      if (p.kind === 'employee') out[p.key] = employeeCode || values[p.key] || '';
      if (p.kind === 'datePreset') {
        if (startDate) out.startDate = startDate;
        if (endDate) out.endDate = endDate;
      }
    });
    const ok = openViewerWindow(report.id, out);
    setPopupBlocked(!ok);
  };

  const inputCls =
    'w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500';

  const getOptionValue = (item: any, mode: ReportParam['valueMode'], fallbackField: string) => {
    if (mode === 'code') return item.code || item.roleCode || item.companyCode || item.id || '';
    if (mode === 'name') {
      return (
        item[fallbackField] ||
        item.name ||
        item.companyName ||
        item.departmentName ||
        item.locationName ||
        item.shiftName ||
        item.gradeName ||
        item.roleName ||
        item.id ||
        ''
      );
    }
    return item.id || '';
  };

  const renderField = (p: ReportParam) => {
    switch (p.kind) {
      case 'date':
        return (
          <input
            type="date"
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          />
        );
      case 'month':
        return (
          <input
            type="month"
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          />
        );
      case 'fiscalYear': {
        const start = currentFiscalStartYear();
        const years = [start + 1, start, start - 1, start - 2, start - 3, start - 4];
        return (
          <select
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                FY {y}-{y + 1} (July {y} - June {y + 1})
              </option>
            ))}
          </select>
        );
      }
      case 'period':
        return (
          <select
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          >
            {filteredPeriods.length === 0 && <option value="">Loading periods...</option>}
            {filteredPeriods.map((per) => (
              <option key={per.id} value={per.id}>
                {per.periodName || per.salaryMonth}
              </option>
            ))}
          </select>
        );
      case 'company': {
        return (
          <select
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          >
            <option value="">All Companies</option>
            {lookups.companies.map((c) => {
              const val = getOptionValue(c, p.valueMode || 'id', 'companyName');
              const label = c.companyCode ? `${c.companyCode} — ${c.companyName || c.name}` : c.companyName || c.name;
              return (
                <option key={c.id || val} value={val}>
                  {label}
                </option>
              );
            })}
          </select>
        );
      }
      case 'department': {
        const mode = p.valueMode || 'id';
        const seenNames = new Set<string>();
        const opts = filteredDepartments.filter((d) => {
          const val = getOptionValue(d, mode, 'departmentName');
          if (!val) return false;
          if (mode === 'name') {
            const key = String(val).toLowerCase();
            if (seenNames.has(key)) return false;
            seenNames.add(key);
          }
          return true;
        });
        return (
          <select
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          >
            <option value="">All Departments</option>
            {opts.map((d) => {
              const val = getOptionValue(d, mode, 'departmentName');
              const label = d.departmentName || d.name || val;
              return (
                <option key={d.id || val} value={val}>
                  {label}
                </option>
              );
            })}
          </select>
        );
      }
      case 'location': {
        const mode = p.valueMode || 'id';
        return (
          <select
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          >
            <option value="">All Stations / Locations</option>
            {filteredLocations.map((loc) => {
              const val = getOptionValue(loc, mode, 'locationName');
              const name = loc.locationName || loc.name || val;
              const label = loc.locationCode ? `${loc.locationCode} — ${name}` : name;
              return (
                <option key={loc.id || val} value={val}>
                  {label}
                </option>
              );
            })}
          </select>
        );
      }
      case 'shift': {
        const mode = p.valueMode || 'name';
        const seenNames = new Set<string>();
        const opts = filteredShifts.filter((s) => {
          const val = getOptionValue(s, mode, 'shiftName');
          if (!val) return false;
          if (mode === 'name') {
            const k = String(val).toLowerCase();
            if (seenNames.has(k)) return false;
            seenNames.add(k);
          }
          return true;
        });
        return (
          <select
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          >
            <option value="">All Shifts</option>
            {opts.map((s) => {
              const val = getOptionValue(s, mode, 'shiftName');
              const label = s.shiftName || s.name || s.shiftCode || val;
              return (
                <option key={s.id || val} value={val}>
                  {label}
                </option>
              );
            })}
          </select>
        );
      }
      case 'grade': {
        const mode = p.valueMode || 'id';
        return (
          <select
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          >
            <option value="">All Groups / Grades</option>
            {lookups.grades.map((g) => {
              const val = getOptionValue(g, mode, 'gradeName');
              const label = g.gradeName || g.name || val;
              return (
                <option key={g.id || val} value={val}>
                  {label}
                </option>
              );
            })}
          </select>
        );
      }
      case 'role': {
        const mode = p.valueMode || 'code';
        return (
          <select
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          >
            <option value="">All Security Roles</option>
            {lookups.roles.map((r) => {
              const val = getOptionValue(r, mode, 'roleName');
              const label = r.roleName || r.name || r.roleCode || val;
              return (
                <option key={r.id || val} value={val}>
                  {label}
                </option>
              );
            })}
          </select>
        );
      }
      case 'user':
        return (
          <select
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          >
            <option value="">All System Accounts</option>
            {lookups.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} ({u.email})
              </option>
            ))}
          </select>
        );
      case 'select':
        return (
          <select
            aria-label={p.label}
            className={inputCls}
            value={values[p.key] ?? p.defaultValue ?? ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          >
            {(p.options || []).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        );
      case 'search':
        return (
          <input
            type="text"
            aria-label={p.label}
            className={inputCls}
            placeholder={p.placeholder || 'Type to filter...'}
            value={values[p.key] || ''}
            onChange={(e) => setValue(p.key, e.target.value)}
          />
        );
      case 'datePreset': {
        const activePreset = values[p.key] || p.defaultValue || 'ALL';
        const presets = p.options || [];
        return (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {presets.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setValue(p.key, opt.value);
                    if (opt.value === 'TODAY') {
                      setStartDate(todayLocal());
                      setEndDate(todayLocal());
                    } else if (opt.value === 'YESTERDAY') {
                      const y = offsetDateLocal(1);
                      setStartDate(y);
                      setEndDate(y);
                    } else if (opt.value === '7D') {
                      setStartDate(offsetDateLocal(7));
                      setEndDate(todayLocal());
                    } else if (opt.value === '30D') {
                      setStartDate(offsetDateLocal(30));
                      setEndDate(todayLocal());
                    } else if (opt.value === 'ALL') {
                      setStartDate('');
                      setEndDate('');
                    }
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                    activePreset === opt.value
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {activePreset === 'CUSTOM' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <span className="text-[10px] text-slate-500 font-medium block mb-0.5">From Date</span>
                  <input
                    type="date"
                    aria-label="From Date"
                    className={inputCls}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-medium block mb-0.5">To Date</span>
                  <input
                    type="date"
                    aria-label="To Date"
                    className={inputCls}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        );
      }
      case 'companiesMulti': {
        const selected = splitCsv(values[p.key]);
        const items =
          lookups.companies.length > 0
            ? lookups.companies
            : [
                { id: 'CPI', companyCode: 'CPI', companyName: 'Continental Plastic Industries (Pvt) Ltd.' },
                { id: 'GPI', companyCode: 'GPI', companyName: 'Gohar Plastics' },
                { id: 'NEX', companyCode: 'NEX', companyName: 'Nexpak Packaging' },
                { id: 'TW', companyCode: 'TW', companyName: 'Techware' },
              ];
        const toggleCompany = (nameOrCode: string) => {
          const exists = selected.includes(nameOrCode);
          const next = exists ? selected.filter((x) => x !== nameOrCode) : [...selected, nameOrCode];
          setValue(p.key, next.join(','));
        };
        return (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {items.map((comp) => {
                const token = comp.companyName || comp.companyCode;
                const isSelected = selected.includes(token) || selected.includes(comp.companyCode);
                return (
                  <button
                    key={comp.id || comp.companyCode}
                    type="button"
                    title={comp.companyName || comp.companyCode}
                    onClick={() => toggleCompany(token)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {comp.companyCode || comp.companyName}
                  </button>
                );
              })}
              {selected.length > 0 && (
                <button
                  type="button"
                  onClick={() => setValue(p.key, '')}
                  className="text-[11px] text-slate-500 hover:text-rose-600 underline ml-1 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        );
      }
      case 'departmentsMulti': {
        const selected = splitCsv(values[p.key]);
        const uniqueNames = Array.from(
          new Set(
            filteredDepartments
              .map((d) => String(d.departmentName || d.name || '').trim())
              .filter(Boolean)
          )
        ).sort();
        const addDept = (name: string) => {
          if (!name || selected.includes(name)) return;
          setValue(p.key, [...selected, name].join(','));
        };
        const removeDept = (name: string) => {
          setValue(p.key, selected.filter((s) => s !== name).join(','));
        };
        return (
          <div className="space-y-1.5">
            {selected.length > 0 && (
              <div className="flex flex-wrap gap-1 p-1.5 bg-slate-50 border border-slate-200 rounded-md">
                {selected.map((dept) => (
                  <span
                    key={dept}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[11px] font-medium"
                  >
                    <span>{dept}</span>
                    <button
                      type="button"
                      onClick={() => removeDept(dept)}
                      aria-label={`Remove ${dept}`}
                      className="hover:text-rose-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => setValue(p.key, '')}
                  className="text-[10px] text-slate-500 hover:text-rose-600 underline ml-auto px-1 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}
            <select
              aria-label={p.label}
              className={inputCls}
              value=""
              onChange={(e) => addDept(e.target.value)}
            >
              <option value="">
                {selected.length === 0 ? 'All Departments (select to add filter...)' : '+ Add another department...'}
              </option>
              {uniqueNames
                .filter((name) => !selected.includes(name))
                .map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
            </select>
          </div>
        );
      }
      case 'employee':
        return (
          <EmployeeSearchSelect
            employees={filteredEmployees}
            value={values[p.key] || ''}
            aria-label={p.label}
            size="sm"
            includeDepartment
            includeInactive
            onChange={(val, opt) => {
              setValue(p.key, val);
              setEmployeeCode(opt?.code || val || '');
            }}
            placeholder="Search employee code or name..."
            allowClear
          />
        );
      case 'yesno':
        return (
          <div className="inline-flex rounded-md border border-slate-300 overflow-hidden shrink-0">
            {(['yes', 'no'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setValue(p.key, opt)}
                className={`px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  values[p.key] === opt
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt === 'yes' ? 'Yes' : 'No'}
              </button>
            ))}
          </div>
        );
      default:
        return null;
    }
  };

  const mainParams = report.params.filter((p) => p.kind !== 'yesno');
  const toggleParams = report.params.filter((p) => p.kind === 'yesno');

  const isWideParam = (p: ReportParam) =>
    Boolean(
      p.wide ||
        p.kind === 'employee' ||
        p.kind === 'datePreset' ||
        p.kind === 'companiesMulti' ||
        p.kind === 'departmentsMulti' ||
        p.kind === 'search'
    );

  return (
    <div ref={containerRef} className="bg-slate-100 p-2.5">
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-slate-900 text-white px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-semibold uppercase tracking-wider">
              <FileBarChart className="w-3.5 h-3.5" /> Report filter
            </div>
            {(report.formCode || report.badgeLabel) && (
              <span className="text-[10px] text-slate-300 font-mono bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                {report.formCode ? `Form ${report.formCode}` : report.badgeLabel}
              </span>
            )}
          </div>
          <h1 className="text-sm font-bold mt-1">{report.title}</h1>
        </div>

        <div className="p-3.5 space-y-3">
          <p className="text-[11px] text-slate-500 leading-snug">{report.description}</p>

          {report.params.length === 0 && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md p-2.5">
              This report has no filters. Click <b>Fetch Report</b> to open it.
            </p>
          )}

          {mainParams.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {mainParams.map((p) => (
                <div key={p.key} className={`space-y-1 ${isWideParam(p) ? 'sm:col-span-2' : ''}`}>
                  <label className="block text-xs font-semibold text-slate-700">
                    {p.label}
                    {p.required && <span className="text-rose-500"> *</span>}
                  </label>
                  {renderField(p)}
                  {p.help && <p className="text-[10px] text-slate-400">{p.help}</p>}
                </div>
              ))}
            </div>
          )}

          {toggleParams.length > 0 && (
            <div className="bg-slate-50/80 border border-slate-200 rounded-md px-3 py-2 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Display &amp; Print Options
              </div>
              {toggleParams.map((p) => (
                <div key={p.key} className="flex items-center justify-between gap-3 py-0.5">
                  <label className="text-xs font-medium text-slate-700">{p.label}</label>
                  {renderField(p)}
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="flex items-center gap-1.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2.5 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {error}
            </div>
          )}
          {popupBlocked && (
            <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
              Your browser blocked the report window. Allow pop-ups for this site (look for the icon in the address
              bar) and click Fetch Report again.
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={fetchReport}
              className="flex-1 inline-flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-md px-3 py-2 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> Fetch Report
            </button>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 border border-slate-300 hover:bg-slate-50 rounded-md px-2.5 py-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={() => window.close()}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 border border-slate-300 hover:bg-slate-50 rounded-md px-2.5 py-2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Close
            </button>
          </div>
          <p className="text-[10px] text-slate-400 leading-tight">
            Change filters anytime and click Fetch Report to refresh the report window.
          </p>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Saved Custom Report standalone viewer window                        */
/* ------------------------------------------------------------------ */

const SavedReportViewerWindow: React.FC<{
  customReport: SavedReportConfig;
  p: URLSearchParams;
  onClose: () => void;
}> = ({ customReport, p, onClose }) => {
  const { authFetch, currentUser } = useAuth();
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<ReportPreviewResult | null>(null);
  const [companiesList, setCompaniesList] = useState<Array<{ id: string; companyCode: string; companyName: string }>>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);
  const pageSize = 100;

  const datePreset = p.get('datePreset') || customReport.dateRangeConfig?.preset || 'ALL';
  const startDate = p.get('startDate') || customReport.dateRangeConfig?.startDate || '';
  const endDate = p.get('endDate') || customReport.dateRangeConfig?.endDate || '';
  const selectedCompanies = useMemo(() => splitCsv(p.get('companies')), [p]);
  const selectedDepartments = useMemo(() => splitCsv(p.get('departments')), [p]);
  const employeeCode = (p.get('employee') || '').trim();

  useEffect(() => {
    (async () => {
      try {
        const res = await authFetch('/api/companies');
        if (res.ok) {
          const raw = toList(await res.json());
          setCompaniesList(
            raw.map((c: any) => ({
              id: c.id,
              companyCode: c.companyCode || c.code || '',
              companyName: c.companyName || c.name || '',
            }))
          );
        }
      } catch {
        /* ignore */
      }
    })();
  }, [authFetch]);

  const resolvedCompanyNames = useMemo(() => {
    if (selectedCompanies.length === 0) return [];
    return selectedCompanies.map((token) => {
      const matched = companiesList.find(
        (c) =>
          c.companyName.toLowerCase() === token.toLowerCase() ||
          c.companyCode.toLowerCase() === token.toLowerCase()
      );
      return matched ? matched.companyName : token;
    });
  }, [selectedCompanies, companiesList]);

  const buildPayload = useCallback(
    (page: number, limit: number) => {
      const dynamicFilters: Record<string, any> = { ...(customReport.filters || {}) };
      if (resolvedCompanyNames.length > 0) dynamicFilters.companyName = resolvedCompanyNames;
      if (selectedDepartments.length > 0) dynamicFilters.department = selectedDepartments;
      if (employeeCode) dynamicFilters.employeeId = employeeCode;

      return {
        dataset: customReport.dataset,
        selectedColumns: customReport.selectedColumns,
        columnAliases: customReport.columnAliases || {},
        columnOrder: customReport.columnOrder || customReport.selectedColumns,
        filters: dynamicFilters,
        dateRangeConfig: {
          preset: datePreset,
          startDate,
          endDate,
        },
        groupBy: customReport.groupBy,
        sortBy: customReport.sortBy,
        sortDirection: customReport.sortDirection || 'ASC',
        summaryCalculations: customReport.summaryCalculations || [],
        page,
        pageSize: limit,
      };
    },
    [
      customReport,
      resolvedCompanyNames,
      selectedDepartments,
      employeeCode,
      datePreset,
      startDate,
      endDate,
    ]
  );

  const fetchPreview = useCallback(
    async (page: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await authFetch('/api/analytics/custom-reports/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildPayload(page, pageSize)),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setError(err.error || 'Failed to fetch custom report data.');
        } else {
          const data: ReportPreviewResult = await res.json();
          setPreviewResult(data);
          setCurrentPage(page);
        }
      } catch (e: any) {
        setError(e?.message || 'Network error while fetching report data.');
      } finally {
        setLoading(false);
      }
    },
    [authFetch, buildPayload]
  );

  useEffect(() => {
    fetchPreview(1);
  }, [fetchPreview]);

  const fetchAllRows = async (): Promise<Record<string, any>[]> => {
    if (!previewResult) return [];
    const totalCount = (previewResult as any).totalRecords ?? (previewResult as any).totalRows ?? 0;
    if (previewResult.rows.length >= totalCount) return previewResult.rows;

    try {
      const res = await authFetch('/api/analytics/custom-reports/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(1, Math.max(totalCount || 500, 5000))),
      });
      if (res.ok) {
        const data: ReportPreviewResult = await res.json();
        return data.rows || [];
      }
    } catch {
      /* fallback to current page */
    }
    return previewResult.rows;
  };

  const reportHeaderCompanyName = useMemo(() => {
    if (resolvedCompanyNames.length === 1) return resolvedCompanyNames[0];
    if (resolvedCompanyNames.length > 1) return resolvedCompanyNames.join(' & ');
    return 'CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.';
  }, [resolvedCompanyNames]);

  const handleExportExcel = async () => {
    if (!previewResult || previewResult.rows.length === 0) return;
    setExportingExcel(true);
    try {
      const rows = await fetchAllRows();
      await exportAnalyticsToExcel(
        customReport.reportName || 'Custom_Report',
        rows,
        previewResult.columns
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportPDF = async () => {
    if (!previewResult || previewResult.rows.length === 0) return;
    setExportingPDF(true);
    try {
      const rows = await fetchAllRows();
      const cols = previewResult.columns.map((c) => ({
        header: c.label,
        dataKey: c.key,
        align: c.key === 'srNo' ? ('center' as const) : undefined,
      }));
      const totalCount = (previewResult as any).totalRecords ?? (previewResult as any).totalRows ?? rows.length;
      const summaryCards: PDFSummaryCard[] = [
        { label: 'Company', value: reportHeaderCompanyName.split('(')[0].trim(), highlight: true },
        { label: 'Dataset', value: customReport.dataset.toUpperCase(), highlight: true },
        { label: 'Total Records', value: totalCount, highlight: true },
        { label: 'Columns Included', value: previewResult.columns.length },
      ];
      const pdfFilters: Record<string, string> = {};
      if (resolvedCompanyNames.length > 0) pdfFilters.Company = resolvedCompanyNames.join(', ');
      if (selectedDepartments.length > 0) pdfFilters.Department = selectedDepartments.join(', ');
      if (employeeCode) pdfFilters.Employee = employeeCode;
      if (datePreset !== 'ALL') {
        pdfFilters.Period =
          datePreset === 'CUSTOM' ? `${startDate || ''} to ${endDate || ''}` : datePreset;
      }
      if (Object.keys(pdfFilters).length === 0) pdfFilters.Scope = 'All Active Records';

      await exportTableToPDF({
        title: customReport.reportName || `${customReport.dataset.toUpperCase()} Report`,
        subtitle: `Authoritative Dataset: ${customReport.dataset.toUpperCase()} • Enterprise HR Analytics`,
        orientation: previewResult.columns.length > 6 ? 'landscape' : 'portrait',
        format: previewResult.columns.length > 15 ? 'a3' : 'a4',
        companyName: reportHeaderCompanyName,
        companyLegalName: reportHeaderCompanyName,
        moduleName: 'HR Reporting & Analytics',
        generatedBy: currentUser?.email || 'HR Administrator',
        period:
          datePreset !== 'ALL'
            ? datePreset === 'CUSTOM'
              ? `${startDate || ''} to ${endDate || ''}`
              : datePreset
            : 'All Active Records',
        filters: pdfFilters,
        summaryCards,
        columns: cols,
        data: rows,
        filename: `${(customReport.reportName || 'Report').replace(/\s+/g, '_')}_${todayLocal()}.pdf`,
      });
    } finally {
      setExportingPDF(false);
    }
  };

  const totalRecords =
    (previewResult as any)?.totalRecords ??
    (previewResult as any)?.totalRows ??
    previewResult?.rows.length ??
    0;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 pb-12 font-sans">
      {/* Toolbar */}
      <div className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800 print:hidden">
        <div className="max-w-[1440px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-emerald-600 text-white">
                  {customReport.dataset.toUpperCase()}
                </span>
                <h1 className="text-sm font-bold tracking-tight text-white">{customReport.reportName}</h1>
              </div>
              <p className="text-[11px] text-slate-400">
                {previewResult
                  ? `${totalRecords.toLocaleString()} matching record${totalRecords === 1 ? '' : 's'} • ${previewResult.columns.length} columns`
                  : 'Loading custom analytics report...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || exportingExcel || !previewResult || previewResult.rows.length === 0}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{exportingExcel ? 'Exporting...' : 'Download Excel (.xlsx)'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={loading || exportingPDF || !previewResult || previewResult.rows.length === 0}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{exportingPDF ? 'Rendering PDF...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || !previewResult || previewResult.rows.length === 0}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Applied Filters Ribbon */}
        <div className="bg-slate-950 border-t border-slate-800 px-4 py-1.5">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1 text-slate-400 font-semibold uppercase text-[10px]">
              <Filter className="w-3 h-3 text-indigo-400" /> Active Filters:
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
              Period:{' '}
              <b className="text-white">
                {datePreset === 'CUSTOM' ? `${startDate || '—'} to ${endDate || '—'}` : datePreset}
              </b>
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
              Companies:{' '}
              <b className="text-white">
                {resolvedCompanyNames.length > 0 ? resolvedCompanyNames.join(', ') : 'All'}
              </b>
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
              Departments:{' '}
              <b className="text-white">
                {selectedDepartments.length > 0 ? selectedDepartments.join(', ') : 'All'}
              </b>
            </span>
            {employeeCode && (
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                Employee: <b className="text-white">{employeeCode}</b>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Sheet */}
      <div className="max-w-[1440px] mx-auto px-4 pt-5 print:p-0 print:max-w-none">
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-16 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">Generating {customReport.reportName}...</div>
            <div className="text-xs text-slate-500">Applying report criteria and formatting columns.</div>
          </div>
        ) : error ? (
          <div className="bg-white rounded-xl border border-rose-200 p-10 text-center space-y-2">
            <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
            <div className="text-sm font-bold text-slate-800">Report Error</div>
            <div className="text-xs text-slate-500">{error}</div>
          </div>
        ) : previewResult ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden print:border-none print:shadow-none">
            <div className="bg-slate-900 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold uppercase tracking-tight">
                  {reportHeaderCompanyName}
                </h2>
                <p className="text-xs text-slate-300">
                  {customReport.reportName} • Enterprise HR Analytics
                </p>
              </div>
              <div className="text-right text-[11px] font-mono text-slate-300">
                <div>Generated On: {formatDate(new Date())}</div>
                <div>Records: {totalRecords.toLocaleString()}</div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold uppercase text-[10px]">
                    <th className="py-2 px-3 border-r border-slate-200 text-center w-12">Sr.</th>
                    {previewResult.columns
                      .filter((c) => c.key !== 'srNo')
                      .map((col) => (
                        <th key={col.key} className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">
                          {col.label}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {previewResult.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={previewResult.columns.length + 1}
                        className="py-12 text-center text-slate-500"
                      >
                        No records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    previewResult.rows.map((row, idx) => (
                      <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                        <td className="py-1.5 px-3 border-r border-slate-200 text-center font-mono text-[11px] text-slate-500">
                          {(currentPage - 1) * pageSize + idx + 1}
                        </td>
                        {previewResult.columns
                          .filter((c) => c.key !== 'srNo')
                          .map((col) => {
                            const val = row[col.key];
                            const text =
                              val === null || val === undefined || val === ''
                                ? '—'
                                : typeof val === 'boolean'
                                ? val
                                  ? 'Yes'
                                  : 'No'
                                : String(val);
                            return (
                              <td
                                key={col.key}
                                className="py-1.5 px-3 border-r border-slate-200 whitespace-nowrap text-slate-800"
                              >
                                {text}
                              </td>
                            );
                          })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs print:hidden">
                <span className="text-slate-600">
                  Page <b>{currentPage}</b> of <b>{totalPages}</b> ({totalRecords.toLocaleString()} records)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => fetchPreview(currentPage - 1)}
                    className="px-2 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => fetchPreview(currentPage + 1)}
                    className="px-2 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Window 3: the report window                                         */
/* ------------------------------------------------------------------ */

const boolParam = (p: URLSearchParams, key: string, defaultVal: boolean): boolean => {
  const v = p.get(key);
  if (v === null) return defaultVal;
  return v === 'yes' || v === 'true' || v === '1';
};

const ReportBody: React.FC<{
  report: ReportDef;
  customReport?: SavedReportConfig | null;
  p: URLSearchParams;
}> = ({ report, customReport, p }) => {
  const close = () => window.close();
  const employee = p.get('employee') || '';

  if (customReport) {
    return <SavedReportViewerWindow customReport={customReport} p={p} onClose={close} />;
  }

  switch (report.id) {
    case 'daily-attendance':
      return (
        <CrystalDailyAttendanceView
          initialDate={p.get('date') || undefined}
          initialCompany={p.get('company') || 'ALL'}
          initialDepartment={p.get('department') || 'ALL'}
          initialShift={p.get('shift') || 'ALL'}
          initialStatus={p.get('status') || 'ALL'}
          initialSearch={employee}
          initialShowSummaryCards={boolParam(p, 'showSummary', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          initialCompactRows={boolParam(p, 'compactRows', false)}
          onBack={close}
        />
      );
    case 'monthly-muster-roll':
      return (
        <CrystalMonthlyMusterRollView
          initialMonth={p.get('month') || undefined}
          initialCompany={p.get('company') || 'ALL'}
          initialDepartment={p.get('department') || 'ALL'}
          initialShift={p.get('shift') || 'ALL'}
          initialSearch={employee}
          initialShowSummaryCards={boolParam(p, 'showSummary', true)}
          initialShowLegend={boolParam(p, 'showLegend', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'salary-slips':
      return (
        <CrystalSalarySlipsView
          initialPeriodId={p.get('period') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || undefined}
          initialPaymentMethod={p.get('paymentMethod') || 'ALL'}
          initialViewMode={(p.get('viewMode') as 'single' | 'batch') || 'single'}
          initialEmployeeId={employee || undefined}
          initialShowBankDetails={boolParam(p, 'showBank', true)}
          initialShowEmployerContrib={boolParam(p, 'showEmployer', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          initialShowWatermark={boolParam(p, 'showWatermark', true)}
          onBack={close}
        />
      );
    case 'yearly-tax':
      return (
        <CrystalYearlyTaxView
          initialFiscalStartYear={p.get('fiscalYear') ? Number(p.get('fiscalYear')) : undefined}
          initialCompanyId={p.get('company') || undefined}
          initialStationId={p.get('station') || 'ALL'}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialGroupId={p.get('group') || 'ALL'}
          initialSearch={employee}
          initialIncludeDraft={boolParam(p, 'includeDraft', false)}
          initialOnlyTaxable={boolParam(p, 'onlyTaxable', false)}
          initialShowKpiBand={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'employee-annual-salary':
      return (
        <CrystalEmployeeAnnualSalaryView
          initialFiscalStartYear={p.get('fiscalYear') ? Number(p.get('fiscalYear')) : undefined}
          initialCompanyId={p.get('company') || undefined}
          initialSalaryBasis={
            String(p.get('salaryBasis') || '').toUpperCase() === 'GROSS' ? 'GROSS' : 'NET'
          }
          initialDepartmentId={p.get('department') || 'ALL'}
          initialDesignationId={p.get('designation') || 'ALL'}
          initialSearch={employee}
          initialShowEmptyMonths={p.get('monthsDisplay') === 'ALL'}
          initialIncludeDraft={boolParam(p, 'includeDraft', false)}
          onBack={close}
        />
      );
    case 'salary-certificate':
    case 'salary-verification-letter':
    case 'experience-certificate':
    case 'service-certificate':
    case 'employment-certificate':
    case 'appointment-letter':
    case 'confirmation-letter':
    case 'promotion-letter':
    case 'increment-letter':
    case 'transfer-letter':
      return (
        <CrystalHrLetterView
          letterType={report.id}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialEmployeeId={employee || undefined}
          initialPurpose={p.get('purpose') || undefined}
          initialAddressee={p.get('addressee') || undefined}
          initialEffectiveDate={p.get('effectiveDate') || ''}
          initialBatchMode={boolParam(p, 'batchMode', false)}
          initialShowIds={boolParam(p, 'showIds', true)}
          initialShowSalary={p.has('showSalary') ? boolParam(p, 'showSalary', true) : undefined}
          initialShowBank={p.has('showBank') ? boolParam(p, 'showBank', false) : undefined}
          initialShowTerms={p.has('showTerms') ? boolParam(p, 'showTerms', true) : undefined}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'monthly-eobi':
      return (
        <CrystalMonthlyEobiView
          initialPeriodId={p.get('period') || undefined}
          initialMonth={p.get('month') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialSearch={employee}
          initialOnlyWithEobi={boolParam(p, 'onlyWithEobi', true)}
          initialIncludeDraft={boolParam(p, 'includeDraft', false)}
          onBack={close}
        />
      );
    case 'monthly-pessi':
      return (
        <CrystalMonthlyPessiView
          initialPeriodId={p.get('period') || undefined}
          initialMonth={p.get('month') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialSearch={employee}
          initialOnlyWithPessi={boolParam(p, 'onlyWithPessi', true)}
          initialIncludeDraft={boolParam(p, 'includeDraft', false)}
          onBack={close}
        />
      );
    case 'eobi-pessi-history':
      return (
        <CrystalEobiPessiHistoryView
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialEmployeeId={employee || undefined}
          initialContributionType={
            p.get('contributionType') === 'EOBI' || p.get('contributionType') === 'PESSI'
              ? (p.get('contributionType') as 'EOBI' | 'PESSI')
              : 'ALL'
          }
          initialOnlyWithContributions={boolParam(p, 'onlyWithContributions', true)}
          initialIncludeDraft={boolParam(p, 'includeDraft', false)}
          onBack={close}
        />
      );
    case 'monthly-salary-summary':
      return (
        <CrystalMonthlySalarySummaryView
          variant="summary"
          initialPeriodId={p.get('period') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialPaymentMethod={p.get('paymentMethod') || 'ALL'}
          initialSearch={p.get('search') || employee}
          initialIncludeDraft={boolParam(p, 'includeDraft', false)}
          initialShowEmployerCost={boolParam(p, 'showEmployerCost', true)}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'monthly-salary-report':
      return (
        <CrystalMonthlySalarySummaryView
          variant="register"
          initialPeriodId={p.get('period') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialPaymentMethod={p.get('paymentMethod') || 'ALL'}
          initialSearch={p.get('search') || employee}
          initialIncludeDraft={boolParam(p, 'includeDraft', false)}
          initialShowEmployerCost={boolParam(p, 'showEmployerCost', true)}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'salary-structure':
      return (
        <CrystalSalaryStructureView
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialGradeId={p.get('grade') || 'ALL'}
          initialPaymentMethod={p.get('paymentMethod') || 'ALL'}
          initialEmploymentStatus={p.get('employmentStatus') || 'ACTIVE_ONLY'}
          initialSearch={p.get('search') || employee}
          initialOnlyConfigured={boolParam(p, 'onlyConfigured', true)}
          initialShowBank={boolParam(p, 'showBank', false)}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'monthly-fuel-allowance':
      return (
        <CrystalMonthlyFuelAllowanceView
          initialPeriodId={p.get('period') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialFuelType={p.get('fuelType') || 'ALL'}
          initialSearch={p.get('search') || employee}
          initialOnlyWithAmount={boolParam(p, 'onlyWithAmount', true)}
          initialIncludeDraft={boolParam(p, 'includeDraft', false)}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'fuel-allocation-report':
      return (
        <CrystalFuelAllocationReportView
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialFuelType={p.get('fuelType') || 'ALL'}
          initialStatusFilter={p.get('statusFilter') || 'ALL'}
          initialChangeType={p.get('changeType') || 'ALL'}
          initialFromDate={p.get('fromDate') || ''}
          initialToDate={p.get('toDate') || ''}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'annual-salary-certificate':
      return (
        <CrystalAnnualSalaryCertificateView
          initialEmployeeId={employee || undefined}
          initialFiscalStartYear={p.get('fiscalYear') ? Number(p.get('fiscalYear')) : undefined}
          initialCompanyId={p.get('company') || undefined}
          initialPurpose={p.get('purpose') || undefined}
          initialIncludeDraft={boolParam(p, 'includeDraft', false)}
          initialShowComponents={boolParam(p, 'showComponents', true)}
          initialShowMonthly={boolParam(p, 'showMonthly', true)}
          initialShowIds={boolParam(p, 'showIds', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'loan-recovery-ledger':
      return (
        <CrystalLoanRecoveryLedgerView
          initialPeriod={p.get('period') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialType={p.get('type') || 'ALL'}
          initialStatus={p.get('status') || 'ALL'}
          initialSearch={employee}
          initialShowKpiBand={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'employee-loan-ledger':
      return (
        <CrystalEmployeeLoanLedgerView
          initialFiscalStartYear={p.get('fiscalYear') ? Number(p.get('fiscalYear')) : undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialEmployeeId={employee}
          initialType={p.get('type') || 'ALL'}
          initialStatus={p.get('status') || 'ALL'}
          initialDeductionMode={
            p.get('deductionMode') === 'ACTUAL_ONLY' ? 'ACTUAL_ONLY' : 'ACTUAL_AND_SCHEDULED'
          }
          initialIncludeDraft={boolParam(p, 'includeDraft', false)}
          initialShowKpiBand={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'salary-advance-register':
      return (
        <CrystalSalaryAdvanceRegisterView
          initialCompanyId={p.get('company') || 'ALL'}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialFromDate={p.get('fromDate') || ''}
          initialToDate={p.get('toDate') || ''}
          initialStatus={p.get('status') || 'ALL'}
          initialRecoveryMethod={p.get('recoveryMethod') || 'ALL'}
          initialSearch={employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'salary-advance-recovery':
      return (
        <CrystalSalaryAdvanceRecoveryView
          initialCompanyId={p.get('company') || 'ALL'}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialFromDate={p.get('fromDate') || ''}
          initialToDate={p.get('toDate') || ''}
          initialStatus={p.get('status') || 'ALL'}
          initialRecoveryType={p.get('recoveryType') || 'ALL'}
          initialSearch={employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'loan-settlement-report':
      return (
        <CrystalLoanSettlementReportView
          initialCompanyId={p.get('company') || 'ALL'}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialFromDate={p.get('fromDate') || ''}
          initialToDate={p.get('toDate') || ''}
          initialStatus={p.get('status') || 'ALL'}
          initialSettlementType={p.get('settlementType') || 'ALL'}
          initialSearch={employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'loan-adjustment-report':
      return (
        <CrystalLoanAdjustmentReportView
          initialCompanyId={p.get('company') || 'ALL'}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialFromDate={p.get('fromDate') || ''}
          initialToDate={p.get('toDate') || ''}
          initialStatus={p.get('status') || 'ALL'}
          initialAdjustmentSource={p.get('adjustmentSource') || 'ALL'}
          initialAdjustmentType={p.get('adjustmentType') || 'ALL'}
          initialSearch={employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'skipped-instalment-report':
      return (
        <CrystalSkippedInstalmentReportView
          initialCompanyId={p.get('company') || 'ALL'}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialFromDate={p.get('fromDate') || ''}
          initialToDate={p.get('toDate') || ''}
          initialAsOfDate={p.get('asOfDate') || new Date().toISOString().slice(0, 10)}
          initialCategory={p.get('category') || 'ALL'}
          initialSearch={employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'loan-closure-register':
      return (
        <CrystalLoanClosureRegisterView
          initialCompanyId={p.get('company') || 'ALL'}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialFromDate={p.get('fromDate') || ''}
          initialToDate={p.get('toDate') || ''}
          initialClosureMode={p.get('closureMode') || 'ALL'}
          initialSearch={employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'employee-dossier':
      return (
        <CrystalEmployeeDossierView
          initialEmployeeId={employee}
          initialScalePreset={(p.get('scale') as '100' | '90' | '80') || '100'}
          initialShowBankDetails={boolParam(p, 'showBank', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          initialShowWatermark={boolParam(p, 'showWatermark', true)}
          onBack={close}
        />
      );
    case 'new-joiners':
      return (
        <CrystalNewJoinersView
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialLocationId={p.get('location') || 'ALL'}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialGradeId={p.get('grade') || 'ALL'}
          initialEmploymentStatus={p.get('employmentStatus') || 'ALL'}
          initialGender={p.get('gender') || 'ALL'}
          initialSearch={p.get('search') || employee}
          initialShowSalary={boolParam(p, 'showSalary', false)}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'cnic-expiry':
      return (
        <CrystalCnicExpiryView
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialLocationId={p.get('location') || 'ALL'}
          initialExpiryStatus={p.get('expiryStatus') || 'ALL'}
          initialDaysHorizon={p.get('daysHorizon') ? Number(p.get('daysHorizon')) : 90}
          initialEmploymentStatus={p.get('employmentStatus') || 'ACTIVE_ONLY'}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'blood-group':
      return (
        <CrystalBloodGroupView
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialLocationId={p.get('location') || 'ALL'}
          initialBloodGroup={p.get('bloodGroup') || 'ALL'}
          initialEmploymentStatus={p.get('employmentStatus') || 'ACTIVE_ONLY'}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'department-employee-list':
    case 'designation-employee-list':
    case 'location-employee-list':
    case 'company-employee-list': {
      const groupByMap = {
        'department-employee-list': 'department',
        'designation-employee-list': 'designation',
        'location-employee-list': 'location',
        'company-employee-list': 'company',
      } as const;
      return (
        <CrystalEmployeeListView
          groupBy={groupByMap[report.id]}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialDesignationId={p.get('designation') || 'ALL'}
          initialLocationId={p.get('location') || 'ALL'}
          initialEmploymentStatus={p.get('employmentStatus') || 'ACTIVE_ONLY'}
          initialGender={p.get('gender') || 'ALL'}
          initialSearch={p.get('search') || employee}
          initialViewMode={p.get('viewMode') === 'summary' ? 'summary' : 'detailed'}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    }
    case 'employee-attendance-statement':
      return (
        <CrystalEmployeeAttendanceStatementView
          initialCompanyId={p.get('company') || undefined}
          initialEmployeeId={employee || undefined}
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'late-coming':
      return (
        <CrystalAttendanceExceptionView
          variant="late"
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialShiftId={p.get('shift') || 'ALL'}
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialMinMinutes={p.get('minMinutes') ? Number(p.get('minMinutes')) : 0}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'early-leaving':
      return (
        <CrystalAttendanceExceptionView
          variant="early"
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialShiftId={p.get('shift') || 'ALL'}
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialMinMinutes={p.get('minMinutes') ? Number(p.get('minMinutes')) : 0}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'missing-punch':
      return (
        <CrystalAttendanceExceptionView
          variant="missing"
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialShiftId={p.get('shift') || 'ALL'}
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialMissingType={p.get('missingType') || 'ALL'}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'employee-leave-history':
      return (
        <CrystalEmployeeLeaveHistoryView
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialLeaveTypeId={p.get('leaveType') || 'ALL'}
          initialEmployeeId={employee || undefined}
          initialStatus={p.get('status') || 'ALL'}
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialSearch={p.get('search') || ''}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'monthly-leave-summary':
      return (
        <CrystalMonthlyLeaveSummaryView
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialLeaveTypeId={p.get('leaveType') || 'ALL'}
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'department-leave-summary':
      return (
        <CrystalDepartmentLeaveSummaryView
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialLeaveTypeId={p.get('leaveType') || 'ALL'}
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'leave-type-summary':
      return (
        <CrystalLeaveTypeSummaryView
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialPaidOrUnpaid={p.get('paidOrUnpaid') || 'ALL'}
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'leave-balance':
      return (
        <CrystalLeaveBalanceView
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialLeaveTypeId={p.get('leaveType') || 'ALL'}
          initialLeaveYearId={p.get('leaveYear') || ''}
          initialEmploymentStatus={p.get('employmentStatus') || 'ACTIVE_ONLY'}
          initialOnlyWithActivity={boolParam(p, 'onlyWithActivity', false)}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'attendance-machine-sync':
      return (
        <CrystalMachineSyncReportView
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialStatus={p.get('status') || 'ALL'}
          initialSearch={p.get('search') || ''}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'shift-change-history':
      return (
        <CrystalShiftChangeHistoryView
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'shift-assignment-register':
      return (
        <CrystalShiftAssignmentRegisterView
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialShiftId={p.get('shift') || 'ALL'}
          initialEmploymentStatus={p.get('employmentStatus') || 'ACTIVE_ONLY'}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'half-day-leave':
      return (
        <CrystalHalfDayLeaveReportView
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialHalfDayType={p.get('halfDayType') || 'ALL'}
          initialStatus={p.get('status') || 'ALL'}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'consecutive-leave':
      return (
        <CrystalConsecutiveLeaveReportView
          initialFromDate={p.get('fromDate') || undefined}
          initialToDate={p.get('toDate') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialMinDays={Number(p.get('minDays') || 3) || 3}
          initialBridgeWeekends={boolParam(p, 'bridgeWeekends', true)}
          initialStatus={p.get('status') || 'APPROVED'}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'leave-calendar':
      return (
        <CrystalLeaveCalendarReportView
          initialMonth={p.get('month') || undefined}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialOnlyOnLeave={boolParam(p, 'onlyOnLeave', false)}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'allowances-register':
      return (
        <CrystalAllowancesRegisterView
          initialPeriodId={p.get('period') || ''}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialIncludeDraft={boolParam(p, 'includeDraft', true)}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'deduction-register':
      return (
        <CrystalDeductionRegisterView
          initialPeriodId={p.get('period') || ''}
          initialCompanyId={p.get('company') || undefined}
          initialDepartmentId={p.get('department') || 'ALL'}
          initialIncludeDraft={boolParam(p, 'includeDraft', true)}
          initialSearch={p.get('search') || employee}
          initialShowKpi={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          onBack={close}
        />
      );
    case 'roles-permissions-audit':
      return (
        <CrystalRolesPermissionsAuditView
          initialRole={p.get('role') || 'ALL'}
          initialDepartment={p.get('department') || 'ALL'}
          initialSearch={p.get('search') || ''}
          initialShowKpiBand={boolParam(p, 'showKpi', true)}
          initialShowLegend={boolParam(p, 'showLegend', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          initialShowWatermark={boolParam(p, 'showWatermark', true)}
          onBack={close}
        />
      );
    case 'user-login-audit':
      return (
        <CrystalUserLoginAuditView
          initialDatePreset={(p.get('datePreset') as 'ALL' | 'TODAY' | '7D' | '30D' | 'CUSTOM') || '30D'}
          initialStartDate={p.get('startDate') ?? undefined}
          initialEndDate={p.get('endDate') ?? undefined}
          initialStatus={p.get('status') || 'ALL'}
          initialUserId={p.get('userId') || 'ALL'}
          initialSearch={p.get('search') || ''}
          initialShowKpiBand={boolParam(p, 'showKpi', true)}
          initialShowSignatures={boolParam(p, 'showSignatures', true)}
          initialShowWatermark={boolParam(p, 'showWatermark', true)}
          onBack={close}
        />
      );
    default:
      return <Centered>This report is not available yet.</Centered>;
  }
};

/* ------------------------------------------------------------------ */
/* Entry point used by App.tsx when the URL contains ?rw=...           */
/* ------------------------------------------------------------------ */

export const ReportWindowGate: React.FC = () => {
  const { isLoading, isAuthenticated, currentUser, canAccessView, authFetch } = useAuth();
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const mode = params.get('rw');
  const reportId = params.get('report');
  const staticReport = getReport(reportId);
  const isCustomId = Boolean(reportId && reportId.startsWith('custom:'));

  const [customConfig, setCustomConfig] = useState<SavedReportConfig | null>(null);
  const [loadingCustom, setLoadingCustom] = useState<boolean>(isCustomId);

  useEffect(() => {
    if (isLoading) return;
    if (!isCustomId || !reportId || !isAuthenticated) {
      setLoadingCustom(false);
      return;
    }
    const targetId = reportId.slice('custom:'.length);
    let active = true;
    setLoadingCustom(true);
    (async () => {
      try {
        const res = await authFetch('/api/analytics/custom-reports');
        if (res.ok && active) {
          const list = await res.json();
          if (Array.isArray(list)) {
            const matched = list.find((r: SavedReportConfig) => r.id === targetId) || null;
            setCustomConfig(matched);
          }
        }
      } catch {
        /* ignore */
      } finally {
        if (active) setLoadingCustom(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isCustomId, reportId, isAuthenticated, authFetch]);

  const report = useMemo(() => {
    if (staticReport) return staticReport;
    if (customConfig) return savedReportToReportDef(customConfig);
    return undefined;
  }, [staticReport, customConfig]);

  useEffect(() => {
    if (report && mode === 'view') document.title = report.title;
  }, [report, mode]);

  if (isLoading || (isAuthenticated && loadingCustom)) {
    return (
      <Centered>
        <Loader2 className="w-6 h-6 animate-spin mx-auto text-indigo-500" />
        <div>Opening secure report window...</div>
      </Centered>
    );
  }

  if (!isAuthenticated) {
    return (
      <Centered>
        <ShieldAlert className="w-8 h-8 mx-auto text-amber-500" />
        <div>Please log in in the main window, then reload.</div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="bg-indigo-600 text-white text-sm font-semibold rounded-lg px-4 py-2 cursor-pointer"
        >
          Reload
        </button>
      </Centered>
    );
  }

  if (currentUser?.forcePasswordChange) {
    return (
      <Centered>
        <div>Please change your temporary password in the main HRMS window first.</div>
      </Centered>
    );
  }

  if (!report || (mode !== 'filter' && mode !== 'view')) {
    return <Centered>Report not found.</Centered>;
  }

  if (!canAccessView(report.viewKey)) {
    return (
      <Centered>
        <ShieldAlert className="w-8 h-8 mx-auto text-rose-500" />
        <div>You do not have permission to open this report.</div>
      </Centered>
    );
  }

  return (
    <CompanyProvider>
      {mode === 'filter' ? (
        <FilterWindow report={report} />
      ) : (
        <div className="min-h-screen bg-slate-50 p-3">
          <ReportBody report={report} customReport={customConfig} p={params} />
        </div>
      )}
    </CompanyProvider>
  );
};
