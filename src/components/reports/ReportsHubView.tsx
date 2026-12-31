import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  FileSpreadsheet,
  FileBarChart,
  Users,
  Clock,
  DollarSign,
  CalendarCheck,
  CreditCard,
  GraduationCap,
  Building2,
  Filter,
  Calendar,
  Search,
  RefreshCw,
  Play,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  Eye,
  Edit3,
  Copy,
  Trash2,
  Plus,
  SlidersHorizontal,
  CheckCircle2,
  ArrowRight,
  Shield,
  Layers,
  X,
  Sparkles,
  Loader2,
  Receipt,
  KeyRound,
  Scale,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { filterAccessibleTabs } from '../../utils/rbacRules';
import { SavedReportConfig, ReportPreviewResult, ReportFilterItem } from '../../types/analytics';
import { exportAnalyticsToExcel } from '../../utils/analyticsExcelExport';
import { exportTableToPDF, PDFSummaryCard } from '../../utils/pdfExport';
import { formatDate } from '../../utils/dateUtils';
import { CustomReportBuilderView } from '../analytics/CustomReportBuilderView';
import { CrystalEmployeeDossierView } from './CrystalEmployeeDossierView';
import { CrystalDailyAttendanceView } from './CrystalDailyAttendanceView';
import { CrystalMonthlyMusterRollView } from './CrystalMonthlyMusterRollView';
import { CrystalRolesPermissionsAuditView } from './CrystalRolesPermissionsAuditView';
import { CrystalLoanRecoveryLedgerView } from './CrystalLoanRecoveryLedgerView';
import { CrystalSalarySlipsView } from './CrystalSalarySlipsView';
import { CrystalUserLoginAuditView } from './CrystalUserLoginAuditView';
import { CrystalYearlyTaxView } from './CrystalYearlyTaxView';
import { CrystalEmployeeLoanLedgerView } from './CrystalEmployeeLoanLedgerView';

interface ReportsHubViewProps {
  activeNavView?: string;
  selectedReportId?: string | null;
  onNavigateView?: (view: string) => void;
}

interface CompanyItem {
  id: string;
  companyCode: string;
  companyName: string;
}

interface CategoryTab {
  key: string;
  label: string;
  dataset: string;
  icon: React.ElementType;
  badgeColor: string;
  description: string;
}

const CATEGORY_TABS: CategoryTab[] = [
  {
    key: 'all',
    label: 'All Custom Reports',
    dataset: 'all',
    icon: FileBarChart,
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-200',
    description: 'Comprehensive library of all saved templates across modules',
  },
  {
    key: 'workforce',
    label: 'Workforce & Master',
    dataset: 'employees',
    icon: Users,
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
    description: 'Employee profiles, employee master registers, staffing details, and rosters',
  },
  {
    key: 'attendance',
    label: 'Attendance & Time',
    dataset: 'attendance',
    icon: Clock,
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
    description: 'Daily presence, check-in/out timestamps, shift rosters, and punch logs',
  },
  {
    key: 'payroll',
    label: 'Payroll & Costs',
    dataset: 'payroll',
    icon: DollarSign,
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    description: 'Salary registers, tax deductions, allowances, and statutory contributions',
  },
  {
    key: 'leaves',
    label: 'Leaves & Balances',
    dataset: 'leaves',
    icon: CalendarCheck,
    badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    description: 'Leave balances, quota consumption, annual leaves, and absence summaries',
  },
  {
    key: 'loans',
    label: 'Loans & Advances',
    dataset: 'loans',
    icon: CreditCard,
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-200',
    description: 'Loan disbursements, installments, monthly recovery ledgers, and balances',
  },
  {
    key: 'training',
    label: 'Training Assessments',
    dataset: 'training',
    icon: GraduationCap,
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    description: 'Training program completions, quizzes, assessment scores, and certifications',
  },
];

const CATEGORY_VIEW_MAP: Record<string, string> = {
  all: 'reports-custom',
  workforce: 'reports-workforce',
  attendance: 'reports-attendance',
  payroll: 'reports-payroll',
  leaves: 'reports-leaves',
  loans: 'reports-loans',
  training: 'reports-training',
};

export const ReportsHubView: React.FC<ReportsHubViewProps> = ({
  activeNavView = 'reports-custom',
  selectedReportId = null,
  onNavigateView,
}) => {
  const { authFetch, currentUser, hasRole, hasPermission, canAccessView } = useAuth();

  // "Build New Report" permission: Strictly restricted to Super Admins & Report Managers
  const canBuildReports = Boolean(
    currentUser?.isSuperAdmin ||
    hasRole(['SUPER_ADMIN', 'SYS_ADMIN']) ||
    hasPermission(['reports:create', 'analytics:report-builder:manage'])
  );

  // Mode: 'catalog' (Browsing Cards) | 'fetcher' (Running Report & Viewing Output) | 'builder' (Creating/Editing Template) | 'crystal-dossier' | 'crystal-daily-attendance' | 'crystal-monthly-muster' | 'crystal-roles-permissions' | 'crystal-loan-ledger' | 'crystal-employee-loan-ledger' | 'crystal-salary-slips' | 'crystal-login-audit' | 'crystal-yearly-tax'
  const [viewMode, setViewMode] = useState<'catalog' | 'fetcher' | 'builder' | 'crystal-dossier' | 'crystal-daily-attendance' | 'crystal-monthly-muster' | 'crystal-roles-permissions' | 'crystal-loan-ledger' | 'crystal-employee-loan-ledger' | 'crystal-salary-slips' | 'crystal-login-audit' | 'crystal-yearly-tax'>('catalog');
  const [dossierTargetEmployee, setDossierTargetEmployee] = useState<string>('C-10007');
  const [attendanceTargetDate, setAttendanceTargetDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [musterTargetMonth, setMusterTargetMonth] = useState<string>(new Date().toISOString().slice(0, 7));

  // Active Category filter
  const [activeCategoryKey, setActiveCategoryKey] = useState<string>('all');

  const visibleCategoryTabs = useMemo(
    () => filterAccessibleTabs(currentUser, CATEGORY_TABS, (tab) => CATEGORY_VIEW_MAP[tab.key] || `reports-${tab.key}`),
    [currentUser]
  );

  const resolvedCategoryKey = visibleCategoryTabs.some((t) => t.key === activeCategoryKey)
    ? activeCategoryKey
    : (visibleCategoryTabs[0]?.key || 'all');

  useEffect(() => {
    if (visibleCategoryTabs.length > 0 && !visibleCategoryTabs.some((t) => t.key === activeCategoryKey)) {
      setActiveCategoryKey(visibleCategoryTabs[0].key);
    }
  }, [activeCategoryKey, visibleCategoryTabs]);

  useEffect(() => {
    if (viewMode === 'builder' && !canBuildReports) {
      setViewMode('catalog');
    }
  }, [viewMode, canBuildReports]);

  // Reports state
  const [savedReports, setSavedReports] = useState<SavedReportConfig[]>([]);
  const [loadingReports, setLoadingReports] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected report for execution
  const [currentReport, setCurrentReport] = useState<SavedReportConfig | null>(null);

  // Criteria Parameters (Set Criteria & Fetch Data)
  const [datePreset, setDatePreset] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [selectedCompanies, setSelectedCompanies] = useState<string[]>([]);
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [employeeCodeSearch, setEmployeeCodeSearch] = useState<string>('');
  const [isDeptDropdownOpen, setIsDeptDropdownOpen] = useState<boolean>(false);

  // Master Lookups
  const [companiesList, setCompaniesList] = useState<CompanyItem[]>([]);
  const [departmentsList, setDepartmentsList] = useState<string[]>([]);

  // Preview Query Execution State
  const [fetchingData, setFetchingData] = useState<boolean>(false);
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);
  const [previewResult, setPreviewResult] = useState<ReportPreviewResult | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);

  // Synchronize category with activeNavView prop
  useEffect(() => {
    if (activeNavView === 'reports-workforce') setActiveCategoryKey('workforce');
    else if (activeNavView === 'reports-attendance') setActiveCategoryKey('attendance');
    else if (activeNavView === 'reports-crystal-daily') setViewMode('crystal-daily-attendance');
    else if (activeNavView === 'reports-crystal-monthly') setViewMode('crystal-monthly-muster');
    else if (activeNavView === 'reports-crystal-dossier') setViewMode('crystal-dossier');
    else if (activeNavView === 'reports-crystal-roles') setViewMode('crystal-roles-permissions');
    else if (activeNavView === 'reports-crystal-loans') setViewMode('crystal-loan-ledger');
    else if (activeNavView === 'reports-crystal-employee-loan-ledger') setViewMode('crystal-employee-loan-ledger');
    else if (activeNavView === 'reports-crystal-salary-slips' || activeNavView === 'reports-salary-slips' || activeNavView === 'salary-slips-report') setViewMode('crystal-salary-slips');
    else if (activeNavView === 'reports-crystal-yearly-tax' || activeNavView === 'reports-yearly-tax') setViewMode('crystal-yearly-tax');
    else if (activeNavView === 'reports-crystal-logins' || activeNavView === 'reports-login-audit' || activeNavView === 'login-audit-register') setViewMode('crystal-login-audit');
    else if (activeNavView === 'reports-payroll') setActiveCategoryKey('payroll');
    else if (activeNavView === 'reports-leaves') setActiveCategoryKey('leaves');
    else if (activeNavView === 'reports-loans') setActiveCategoryKey('loans');
    else if (activeNavView === 'reports-training') setActiveCategoryKey('training');
    else setActiveCategoryKey('all');
  }, [activeNavView]);

  // Load Saved Reports & Lookups
  const loadSavedReports = async () => {
    try {
      setLoadingReports(true);
      const res = await (authFetch ? authFetch('/api/analytics/custom-reports') : fetch('/api/analytics/custom-reports'));
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setSavedReports(list);

        // If selectedReportId was requested, load it immediately into fetcher mode
        if (selectedReportId) {
          const matched = list.find((r) => r.id === selectedReportId);
          if (matched) {
            handleOpenReportFetcher(matched);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load saved reports:', err);
    } finally {
      setLoadingReports(false);
    }
  };

  const loadLookups = async () => {
    try {
      const [compRes, deptRes] = await Promise.all([
        (authFetch ? authFetch('/api/companies') : fetch('/api/companies')).catch(() => null),
        (authFetch ? authFetch('/api/departments') : fetch('/api/departments')).catch(() => null),
      ]);

      if (compRes && compRes.ok) {
        const compData = await compRes.json();
        const list = Array.isArray(compData) ? compData : Array.isArray(compData?.companies) ? compData.companies : [];
        setCompaniesList(
          list.map((c: any) => ({
            id: c.id,
            companyCode: c.companyCode || c.code || 'CO',
            companyName: c.companyName || c.name || 'Company',
          }))
        );
      }

      if (deptRes && deptRes.ok) {
        const deptData = await deptRes.json();
        const list = Array.isArray(deptData) ? deptData : Array.isArray(deptData?.departments) ? deptData.departments : [];
        const names = list.map((d: any) => d.departmentName || d.name).filter(Boolean);
        setDepartmentsList(Array.from(new Set(names)).sort() as string[]);
      }
    } catch (err) {
      console.error('Failed to load master lookups:', err);
    }
  };

  useEffect(() => {
    loadSavedReports();
    loadLookups();
  }, []);

  // When selectedReportId changes from props
  useEffect(() => {
    if (selectedReportId && savedReports.length > 0) {
      const matched = savedReports.find((r) => r.id === selectedReportId);
      if (matched) {
        handleOpenReportFetcher(matched);
      }
    }
  }, [selectedReportId, savedReports]);

  // Open a report in Fetcher / Runner mode
  const handleOpenReportFetcher = (report: SavedReportConfig) => {
    setCurrentReport(report);
    setViewMode('fetcher');
    setPreviewResult(null);
    setCurrentPage(1);

    // Initialize criteria from template filters
    const reportFilters = report.filters || {};
    setDatePreset(report.dateRangeConfig?.preset || 'ALL');
    setStartDate(report.dateRangeConfig?.startDate || '');
    setEndDate(report.dateRangeConfig?.endDate || '');

    // Reset company and department criteria
    setSelectedCompanies([]);
    setSelectedDepartments([]);
    setEmployeeCodeSearch('');

    // Trigger auto-fetch
    setTimeout(() => {
      fetchReportData(report, 1, 50, {
        datePreset: report.dateRangeConfig?.preset || 'ALL',
        startDate: report.dateRangeConfig?.startDate || '',
        endDate: report.dateRangeConfig?.endDate || '',
        companies: [],
        departments: [],
        employeeCode: '',
      });
    }, 150);
  };

  // Execute Query Preview / Fetch
  const fetchReportData = async (
    report: SavedReportConfig,
    page: number = 1,
    limit: number = 50,
    criteriaOverrides?: {
      datePreset?: string;
      startDate?: string;
      endDate?: string;
      companies?: string[];
      departments?: string[];
      employeeCode?: string;
    }
  ) => {
    setFetchingData(true);
    try {
      const p = criteriaOverrides?.datePreset || datePreset;
      const s = criteriaOverrides?.startDate || startDate;
      const e = criteriaOverrides?.endDate || endDate;
      const comps = criteriaOverrides?.companies || selectedCompanies;
      const depts = criteriaOverrides?.departments || selectedDepartments;
      const empCode = criteriaOverrides?.employeeCode !== undefined ? criteriaOverrides.employeeCode : employeeCodeSearch;

      // Construct dynamic filters
      const dynamicFilters: Record<string, any> = { ...(report.filters || {}) };

      if (comps.length > 0) {
        dynamicFilters['companyName'] = comps;
      }
      if (depts.length > 0) {
        dynamicFilters['department'] = depts;
      }
      if (empCode.trim()) {
        dynamicFilters['employeeId'] = empCode.trim();
      }

      const payload = {
        dataset: report.dataset,
        selectedColumns: report.selectedColumns,
        columnAliases: report.columnAliases || {},
        columnOrder: report.columnOrder || report.selectedColumns,
        filters: dynamicFilters,
        dateRangeConfig: {
          preset: p,
          startDate: s,
          endDate: e,
        },
        groupBy: report.groupBy,
        sortBy: report.sortBy,
        sortDirection: report.sortDirection || 'ASC',
        summaryCalculations: report.summaryCalculations || [],
        page,
        pageSize: limit,
      };

      const res = await (authFetch
        ? authFetch('/api/analytics/custom-reports/preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : fetch('/api/analytics/custom-reports/preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }));

      if (res.ok) {
        const data = await res.json();
        setPreviewResult(data);
        setCurrentPage(page);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to fetch report data');
      }
    } catch (err: any) {
      console.error('Error fetching report data:', err);
      alert('Network error while querying report data');
    } finally {
      setFetchingData(false);
    }
  };

  // Company Name Header for report output and exports
  const reportHeaderCompanyName = useMemo(() => {
    if (selectedCompanies.length === 1) {
      const matched = companiesList.find(
        (c) =>
          c.companyName.toLowerCase() === selectedCompanies[0].toLowerCase() ||
          c.companyCode.toLowerCase() === selectedCompanies[0].toLowerCase()
      );
      return matched ? matched.companyName : selectedCompanies[0];
    }
    if (selectedCompanies.length > 1) {
      return selectedCompanies.join(' & ');
    }
    return 'CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.';
  }, [selectedCompanies, companiesList]);

  // Fetch complete dataset (up to 5,000 records) for full-dataset exports (Excel & PDF)
  const fetchAllReportRows = async (report: SavedReportConfig): Promise<Record<string, any>[]> => {
    if (!previewResult) return [];
    const totalCount = (previewResult as any).totalRecords ?? (previewResult as any).totalRows ?? 0;
    if (previewResult.rows.length >= totalCount) {
      return previewResult.rows;
    }

    try {
      const dynamicFilters: Record<string, any> = { ...(report.filters || {}) };
      if (selectedCompanies.length > 0) dynamicFilters['companyName'] = selectedCompanies;
      if (selectedDepartments.length > 0) dynamicFilters['department'] = selectedDepartments;
      if (employeeCodeSearch.trim()) dynamicFilters['employeeId'] = employeeCodeSearch.trim();

      const payload = {
        dataset: report.dataset,
        selectedColumns: report.selectedColumns,
        columnAliases: report.columnAliases || {},
        columnOrder: report.columnOrder || report.selectedColumns,
        filters: dynamicFilters,
        dateRangeConfig: {
          preset: datePreset,
          startDate,
          endDate,
        },
        groupBy: report.groupBy,
        sortBy: report.sortBy,
        sortDirection: report.sortDirection || 'ASC',
        summaryCalculations: report.summaryCalculations || [],
        page: 1,
        pageSize: Math.max(totalCount || 500, 5000),
      };

      const res = await (authFetch
        ? authFetch('/api/analytics/custom-reports/preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : fetch('/api/analytics/custom-reports/preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }));

      if (res.ok) {
        const json: ReportPreviewResult = await res.json();
        return json.rows;
      }
      return previewResult.rows;
    } catch {
      return previewResult.rows;
    }
  };

  // Export handlers
  const handleExportExcel = async (report: SavedReportConfig) => {
    if (!previewResult || previewResult.rows.length === 0) {
      alert('Please fetch report data first before exporting.');
      return;
    }

    // Fetch full dataset if total records exceeds currently displayed page
    const exportRows = await fetchAllReportRows(report);
    await exportAnalyticsToExcel(report.reportName || 'Custom_Report', exportRows, previewResult.columns);
  };

  const handleExportPDF = async () => {
    if (!currentReport || !previewResult || previewResult.rows.length === 0) {
      alert('Please fetch report data before downloading PDF.');
      return;
    }

    try {
      setExportingPDF(true);
      const rows = await fetchAllReportRows(currentReport);
      const compName = reportHeaderCompanyName;
      const cols = previewResult.columns.map((c) => ({
        header: c.label,
        dataKey: c.key,
        align: c.key === 'srNo' ? ('center' as const) : undefined,
      }));

      const totalCount = (previewResult as any).totalRecords ?? (previewResult as any).totalRows ?? rows.length;

      // Summary cards for PDF header
      const summaryCards: PDFSummaryCard[] = [
        { label: 'Company', value: compName.split('(')[0].trim(), highlight: true },
        { label: 'Dataset', value: currentReport.dataset.toUpperCase(), highlight: true },
        { label: 'Total Records', value: totalCount, highlight: true },
        { label: 'Columns Included', value: previewResult.columns.length },
      ];

      if (previewResult.summaryTotals) {
        for (const [key, item] of Object.entries(previewResult.summaryTotals)) {
          summaryCards.push({
            label: key.replace(/_/g, ' '),
            value: item.value.toLocaleString(),
          });
        }
      }

      const pdfFilters: Record<string, string> = {};
      if (selectedCompanies.length > 0) pdfFilters['Company'] = selectedCompanies.join(', ');
      if (selectedDepartments.length > 0) pdfFilters['Department'] = selectedDepartments.join(', ');
      if (employeeCodeSearch.trim()) pdfFilters['Employee'] = employeeCodeSearch.trim();
      if (datePreset !== 'ALL') pdfFilters['Period'] = datePreset;
      if (Object.keys(pdfFilters).length === 0) pdfFilters['Scope'] = 'All Active Records';

      await exportTableToPDF({
        title: currentReport.reportName || `${currentReport.dataset.toUpperCase()} Report`,
        subtitle: `Authoritative Dataset: ${currentReport.dataset.toUpperCase()} • Generated by HR Analytics`,
        orientation: previewResult.columns.length > 6 ? 'landscape' : 'portrait',
        format: previewResult.columns.length > 15 ? 'a3' : 'a4',
        companyName: compName,
        companyLegalName: compName,
        moduleName: 'HR Reporting & Analytics',
        period: datePreset !== 'ALL' ? (datePreset === 'CUSTOM' ? `${startDate || ''} to ${endDate || ''}` : datePreset) : 'All Active Records',
        filters: pdfFilters,
        summaryCards: summaryCards.slice(0, 5),
        columns: cols,
        data: rows,
        filename: `${(currentReport.reportName || 'Report').replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`,
      });
    } catch (err: any) {
      console.error('Error generating PDF:', err);
      alert('Failed to generate PDF document: ' + (err?.message || 'Please check console.'));
    } finally {
      setExportingPDF(false);
    }
  };

  const handleExportCSV = () => {
    if (!previewResult || previewResult.rows.length === 0) return;
    const headers = previewResult.columns.map((c) => c.label).join(',');
    const rows = previewResult.rows.map((row) =>
      previewResult.columns.map((col) => `"${String(row[col.key] ?? '')}"`).join(',')
    );
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${(currentReport?.reportName || 'Report').replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Duplicate report template
  const handleDuplicate = async (id: string) => {
    try {
      const res = await (authFetch
        ? authFetch(`/api/analytics/custom-reports/${id}/duplicate`, { method: 'POST' })
        : fetch(`/api/analytics/custom-reports/${id}/duplicate`, { method: 'POST' }));
      if (res.ok) {
        await loadSavedReports();
      }
    } catch (err) {
      console.error('Failed to duplicate report:', err);
    }
  };

  // Delete report template
  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete report "${name}"?`)) return;
    try {
      const res = await (authFetch
        ? authFetch(`/api/analytics/custom-reports/${id}`, { method: 'DELETE' })
        : fetch(`/api/analytics/custom-reports/${id}`, { method: 'DELETE' }));
      if (res.ok) {
        await loadSavedReports();
        if (currentReport?.id === id) {
          setViewMode('catalog');
          setCurrentReport(null);
        }
      }
    } catch (err) {
      console.error('Failed to delete report:', err);
    }
  };

  // Filtered reports for catalog
  const filteredReports = useMemo(() => {
    const activeTab = CATEGORY_TABS.find((t) => t.key === resolvedCategoryKey);
    const targetDataset = activeTab?.dataset;

    return savedReports.filter((r) => {
      // Dataset filter
      if (targetDataset && targetDataset !== 'all') {
        if (r.dataset !== targetDataset) return false;
      }
      // Search term
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = r.reportName.toLowerCase().includes(q);
        const matchesDesc = (r.description || '').toLowerCase().includes(q);
        const matchesDataset = r.dataset.toLowerCase().includes(q);
        if (!matchesName && !matchesDesc && !matchesDataset) return false;
      }
      return true;
    });
  }, [savedReports, resolvedCategoryKey, searchQuery]);

  // If in Studio Designer Mode
  if (viewMode === 'builder') {
    if (!canBuildReports) {
      return null;
    }
    return (
      <div className="space-y-4">
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <button
            onClick={() => {
              setViewMode('catalog');
              loadSavedReports();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Back to Reports Catalog
          </button>
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Report Studio Designer
          </span>
        </div>
        <CustomReportBuilderView />
      </div>
    );
  }

  if (viewMode === 'crystal-dossier' && canAccessView('reports-crystal-dossier')) {
    return (
      <CrystalEmployeeDossierView
        initialEmployeeId={dossierTargetEmployee || employeeCodeSearch || 'C-10007'}
        onBack={() => setViewMode(currentReport ? 'fetcher' : 'catalog')}
      />
    );
  }

  if (viewMode === 'crystal-daily-attendance' && canAccessView('reports-crystal-daily')) {
    return (
      <CrystalDailyAttendanceView
        initialDate={attendanceTargetDate || startDate || new Date().toISOString().split('T')[0]}
        onBack={() => setViewMode(currentReport ? 'fetcher' : 'catalog')}
      />
    );
  }

  if (viewMode === 'crystal-monthly-muster' && canAccessView('reports-crystal-monthly')) {
    return (
      <CrystalMonthlyMusterRollView
        initialMonth={musterTargetMonth || (startDate ? startDate.slice(0, 7) : new Date().toISOString().slice(0, 7))}
        onBack={() => setViewMode(currentReport ? 'fetcher' : 'catalog')}
      />
    );
  }

  if (viewMode === 'crystal-roles-permissions' && canAccessView('reports-crystal-roles')) {
    return (
      <CrystalRolesPermissionsAuditView
        onBack={() => setViewMode(currentReport ? 'fetcher' : 'catalog')}
      />
    );
  }

  if (viewMode === 'crystal-loan-ledger' && canAccessView('reports-crystal-loans')) {
    return (
      <CrystalLoanRecoveryLedgerView
        onBack={() => setViewMode(currentReport ? 'fetcher' : 'catalog')}
      />
    );
  }

  if (viewMode === 'crystal-employee-loan-ledger' && canAccessView('reports-crystal-employee-loan-ledger')) {
    return (
      <CrystalEmployeeLoanLedgerView
        onBack={() => setViewMode(currentReport ? 'fetcher' : 'catalog')}
      />
    );
  }

  if (viewMode === 'crystal-salary-slips' && canAccessView('reports-crystal-salary-slips')) {
    return (
      <CrystalSalarySlipsView
        onBack={() => setViewMode(currentReport ? 'fetcher' : 'catalog')}
      />
    );
  }

  if (viewMode === 'crystal-login-audit' && canAccessView('reports-crystal-logins')) {
    return (
      <CrystalUserLoginAuditView
        onBack={() => setViewMode(currentReport ? 'fetcher' : 'catalog')}
      />
    );
  }

  if (viewMode === 'crystal-yearly-tax' && canAccessView('reports-crystal-yearly-tax')) {
    return (
      <CrystalYearlyTaxView
        onBack={() => setViewMode(currentReport ? 'fetcher' : 'catalog')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* ======================================================== */}
      {/* 1. TOP HEADER & NAVIGATION BAR (Catalog Mode Only)       */}
      {/* ======================================================== */}
      {viewMode === 'catalog' && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg border border-emerald-100">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">Enterprise Reports Center</h2>
                <p className="text-xs text-slate-500">
                  Authoritative business intelligence, workforce registers, statutory payroll contributions, and compliance schedules.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadSavedReports}
              className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              title="Refresh Reports"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingReports ? 'animate-spin' : ''}`} />
            </button>

            {/* "Build New Report" is strictly restricted to authorized administrators */}
            {canBuildReports && (
              <button
                onClick={() => setViewMode('builder')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Build New Report
              </button>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* VIEW MODE 1: REPORT FETCHER & VIEWER SCREEN              */}
      {/* ======================================================== */}
      {viewMode === 'fetcher' && currentReport && (
        <div className="space-y-6">
          {/* Active Report Banner */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setViewMode('catalog')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0"
                  title="Back to Reports Catalog"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>All Reports</span>
                </button>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800">
                      {currentReport.dataset}
                    </span>
                    <h3 className="text-base font-bold text-slate-900">{currentReport.reportName}</h3>
                  </div>
                  {currentReport.description && (
                    <p className="text-xs text-slate-500 mt-1">{currentReport.description}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {(currentReport.dataset === 'employees' || currentReport.reportName.includes('Dossier')) && canAccessView('reports-crystal-dossier') && (
                  <button
                    onClick={() => {
                      setDossierTargetEmployee(employeeCodeSearch.trim() || 'C-10007');
                      setViewMode('crystal-dossier');
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                    title="Switch to Crystal Reports Printable Form Edition"
                  >
                    <Printer className="w-3.5 h-3.5 text-white" />
                    <span>Crystal Dossier Form</span>
                  </button>
                )}
                {(currentReport.dataset === 'attendance' || currentReport.reportName.toLowerCase().includes('attendance')) && (
                  <>
                    {canAccessView('reports-crystal-daily') && (
                      <button
                        onClick={() => {
                          setAttendanceTargetDate(startDate || new Date().toISOString().split('T')[0]);
                          setViewMode('crystal-daily-attendance');
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                        title="Switch to Crystal Daily Attendance Ledger Edition"
                      >
                        <Printer className="w-3.5 h-3.5 text-white" />
                        <span>Crystal Daily Attendance</span>
                      </button>
                    )}
                    {canAccessView('reports-crystal-monthly') && (
                      <button
                        onClick={() => {
                          setMusterTargetMonth(startDate ? startDate.slice(0, 7) : new Date().toISOString().slice(0, 7));
                          setViewMode('crystal-monthly-muster');
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                        title="Switch to Crystal Monthly Muster Roll Edition"
                      >
                        <Calendar className="w-3.5 h-3.5 text-white" />
                        <span>Monthly Muster Roll</span>
                      </button>
                    )}
                  </>
                )}
                {(currentReport.dataset === 'admin' || currentReport.reportName.toLowerCase().includes('permission') || currentReport.reportName.toLowerCase().includes('role') || currentReport.reportName.toLowerCase().includes('security')) && canAccessView('reports-crystal-roles') && (
                  <button
                    onClick={() => setViewMode('crystal-roles-permissions')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                    title="Switch to Crystal Roles & Permissions Audit Matrix Edition"
                  >
                    <Shield className="w-3.5 h-3.5 text-white" />
                    <span>Roles Matrix (SEC-AUD-01)</span>
                  </button>
                )}
                {(currentReport.dataset === 'admin' || currentReport.reportName.toLowerCase().includes('login') || currentReport.reportName.toLowerCase().includes('audit') || currentReport.reportName.toLowerCase().includes('security') || currentReport.reportName.toLowerCase().includes('access')) && canAccessView('reports-crystal-logins') && (
                  <button
                    onClick={() => setViewMode('crystal-login-audit')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-black text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                    title="Switch to Crystal User Login & Access Audit Register (SEC-LOG-01)"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-white" />
                    <span>Login Audit (SEC-LOG-01)</span>
                  </button>
                )}
                {(currentReport.dataset === 'loans' || currentReport.reportName.toLowerCase().includes('loan') || currentReport.reportName.toLowerCase().includes('advance')) && canAccessView('reports-crystal-loans') && (
                  <button
                    onClick={() => setViewMode('crystal-loan-ledger')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                    title="Switch to Crystal Staff Loan & Advance Recovery Ledger Edition"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-white" />
                    <span>Loan Recovery Ledger (HR-LON-02)</span>
                  </button>
                )}
                {(currentReport.dataset === 'loans' || currentReport.reportName.toLowerCase().includes('loan') || currentReport.reportName.toLowerCase().includes('advance')) && canAccessView('reports-crystal-employee-loan-ledger') && (
                  <button
                    onClick={() => setViewMode('crystal-employee-loan-ledger')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                    title="Switch to Employee Loan Ledger Monthly Deductions Edition (HR-LON-03)"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-white" />
                    <span>Employee Loan Ledger (HR-LON-03)</span>
                  </button>
                )}
                {(currentReport.dataset === 'payroll' || currentReport.reportName.toLowerCase().includes('salary') || currentReport.reportName.toLowerCase().includes('slip') || currentReport.reportName.toLowerCase().includes('payslip')) && canAccessView('reports-crystal-salary-slips') && (
                  <button
                    onClick={() => setViewMode('crystal-salary-slips')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                    title="Switch to Crystal Monthly Salary Slips Register (HR-PAY-01)"
                  >
                    <Receipt className="w-3.5 h-3.5 text-white" />
                    <span>Salary Slips (HR-PAY-01)</span>
                  </button>
                )}
                {(currentReport.dataset === 'payroll' || currentReport.reportName.toLowerCase().includes('tax') || currentReport.reportName.toLowerCase().includes('salary')) && canAccessView('reports-crystal-yearly-tax') && (
                  <button
                    onClick={() => setViewMode('crystal-yearly-tax')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-700 hover:bg-sky-800 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                    title="Switch to Crystal Employee Yearly Tax Report (HR-TAX-01)"
                  >
                    <Scale className="w-3.5 h-3.5 text-white" />
                    <span>Yearly Tax (HR-TAX-01)</span>
                  </button>
                )}
                <button
                  onClick={() => handleExportExcel(currentReport)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  Excel (.xlsx)
                </button>
                <button
                  onClick={handleExportPDF}
                  disabled={exportingPDF}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  title="Directly download PDF file into your Downloads folder"
                >
                  {exportingPDF ? (
                    <Loader2 className="w-3.5 h-3.5 text-rose-600 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-rose-600" />
                  )}
                  <span>{exportingPDF ? 'Generating...' : 'Download PDF'}</span>
                </button>
              </div>
            </div>

            {/* Set Criteria & Fetch Parameters Panel */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Set Criteria & Fetch Parameters</span>
                </h4>
                <span className="text-[11px] text-slate-400">
                  Specify date period or filter by company (CPI, NEX, GPI), departments & employees
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Date Period */}
                <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 space-y-2.5">
                  <label className="text-xs font-bold text-slate-700 block flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                    <span>1. Date Period:</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { key: 'ALL', label: 'All Records' },
                      { key: 'TODAY', label: 'Today' },
                      { key: 'YESTERDAY', label: 'Yesterday' },
                      { key: 'THIS_MONTH', label: 'This Month' },
                      { key: 'LAST_MONTH', label: 'Last Month' },
                      { key: 'CUSTOM', label: 'Custom' },
                    ].map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setDatePreset(p.key)}
                        className={`py-1 px-1.5 rounded-lg text-[10px] font-semibold text-center transition-all cursor-pointer ${
                          datePreset === p.key
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {datePreset === 'CUSTOM' && (
                    <div className="pt-2 grid grid-cols-2 gap-2 text-xs border-t border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-500 font-medium block">From:</span>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full text-xs px-2 py-1 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 font-medium block">To:</span>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="w-full text-xs px-2 py-1 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Company Scope */}
                <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                      <span>2. Company Scope:</span>
                    </label>
                    {selectedCompanies.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedCompanies([])}
                        className="text-[10px] text-slate-400 hover:text-rose-600 underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {companiesList.map((comp) => {
                      const isSelected = selectedCompanies.includes(comp.companyName);
                      return (
                        <button
                          key={comp.id}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              setSelectedCompanies(selectedCompanies.filter((c) => c !== comp.companyName));
                            } else {
                              setSelectedCompanies([...selectedCompanies, comp.companyName]);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                            isSelected
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {comp.companyCode}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-slate-400">Leave unselected to include all operating entities.</p>
                </div>

                {/* 3. Department Scope */}
                <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 space-y-2.5 relative">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-600" />
                      <span>3. Department Scope:</span>
                    </label>
                    {selectedDepartments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedDepartments([])}
                        className="text-[10px] text-slate-400 hover:text-rose-600 underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1 min-h-[30px] p-1.5 bg-white border border-slate-300 rounded-lg">
                    {selectedDepartments.length === 0 ? (
                      <span className="text-[11px] text-slate-400 italic">All Departments</span>
                    ) : (
                      selectedDepartments.map((dept) => (
                        <span
                          key={dept}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-indigo-50 text-indigo-700 rounded text-[10px] font-medium border border-indigo-200"
                        >
                          {dept}
                          <X
                            className="w-2.5 h-2.5 cursor-pointer hover:text-rose-600"
                            onClick={() => setSelectedDepartments(selectedDepartments.filter((d) => d !== dept))}
                          />
                        </span>
                      ))
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsDeptDropdownOpen(!isDeptDropdownOpen)}
                    className="w-full text-left text-[11px] px-2 py-1 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                  >
                    <span>+ Add Department Filter...</span>
                    <ChevronRight className={`w-3 h-3 transition-transform ${isDeptDropdownOpen ? 'rotate-90' : ''}`} />
                  </button>

                  {isDeptDropdownOpen && (
                    <div className="absolute left-3.5 right-3.5 top-[110px] z-50 bg-white border border-slate-300 rounded-lg shadow-lg p-2 max-h-48 overflow-y-auto space-y-1">
                      {departmentsList.map((dept) => {
                        const isChecked = selectedDepartments.includes(dept);
                        return (
                          <label key={dept} className="flex items-center gap-2 p-1 text-xs hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedDepartments([...selectedDepartments, dept]);
                                } else {
                                  setSelectedDepartments(selectedDepartments.filter((d) => d !== dept));
                                }
                              }}
                            />
                            <span>{dept}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 4. Specific Employee & Run Button */}
                <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 space-y-2.5 flex flex-col justify-between">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block flex items-center gap-1.5 mb-1">
                      <Search className="w-3.5 h-3.5 text-indigo-600" />
                      <span>4. Specific Employee:</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. C-10195 (Optional)"
                      value={employeeCodeSearch}
                      onChange={(e) => setEmployeeCodeSearch(e.target.value)}
                      className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                    <span className="text-[10px] text-slate-400 block mt-1">Leave blank to include all matching records.</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => fetchReportData(currentReport, 1, pageSize)}
                    disabled={fetchingData}
                    className="w-full flex items-center justify-center gap-2 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    {fetchingData ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Querying Engine...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Fetch Report Data</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Report Output Table */}
          {previewResult ? (
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
              {/* Report Header Presentation */}
              <div className="bg-slate-900 text-white p-5 border-b border-slate-800">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold tracking-tight text-white uppercase">{reportHeaderCompanyName}</h3>
                    <p className="text-xs text-slate-400">{currentReport.reportName} • Enterprise HR Analytics</p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-semibold text-rose-400 tracking-wider uppercase block">
                      CONFIDENTIAL - FOR INTERNAL USE ONLY
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Generated On: {formatDate(new Date())}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 font-medium text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    Report Output: <strong>{((previewResult as any).totalRecords ?? (previewResult as any).totalRows ?? previewResult.rows.length)} Records</strong> (Query executed in {previewResult.executionDurationMs}ms)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleExportExcel(currentReport)}
                    className="flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    Download Excel (.xlsx)
                  </button>
                  <button
                    onClick={handleExportPDF}
                    disabled={exportingPDF}
                    className="flex items-center gap-1.5 px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    title="Directly download PDF file into your Downloads folder"
                  >
                    {exportingPDF ? (
                      <Loader2 className="w-3.5 h-3.5 text-rose-600 animate-spin" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-rose-600" />
                    )}
                    <span>{exportingPDF ? 'Generating...' : 'Download PDF'}</span>
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    title="Open browser print dialog"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print
                  </button>
                </div>
              </div>

              {/* Data Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                      <th className="py-2.5 px-3 text-center w-12">Sr.</th>
                      {previewResult.columns.map((col) => (
                        <th key={col.key} className="py-2.5 px-3 whitespace-nowrap">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewResult.rows.length === 0 ? (
                      <tr>
                        <td colSpan={previewResult.columns.length + 1} className="py-8 text-center text-slate-400">
                          No matching records found for the selected criteria.
                        </td>
                      </tr>
                    ) : (
                      previewResult.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">
                            {(currentPage - 1) * pageSize + idx + 1}
                          </td>
                          {previewResult.columns.map((col) => {
                            const val = row[col.key];
                            const strVal = val !== null && val !== undefined ? String(val) : '—';
                            const isMasked = strVal.includes('*** MASKED');
                            const isPunchStatusCol =
                              col.key === 'webInAllowed' ||
                              col.key === 'webOutAllowed' ||
                              col.key === 'mobileInAllowed';
                            const isMachineIdCol = col.key === 'attendanceMachineId';

                            return (
                              <td
                                key={col.key}
                                className={`py-2 px-3 whitespace-nowrap text-slate-700 ${
                                  isMasked ? 'text-amber-700 font-mono italic text-[11px]' : ''
                                } ${isMachineIdCol ? 'font-mono font-semibold text-slate-900' : ''}`}
                              >
                                {isPunchStatusCol && val !== null && val !== undefined ? (
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                      strVal === 'Allowed'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : strVal === 'Blocked'
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                                    }`}
                                  >
                                    {strVal}
                                  </span>
                                ) : (
                                  strVal
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              {previewResult.totalPages > 1 && (
                <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Showing Page {previewResult.page} of {previewResult.totalPages} ({((previewResult as any).totalRecords ?? (previewResult as any).totalRows ?? previewResult.rows.length)} total rows)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => fetchReportData(currentReport, currentPage - 1, pageSize)}
                      disabled={currentPage <= 1}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <span className="px-2 font-bold">{currentPage}</span>
                    <button
                      onClick={() => fetchReportData(currentReport, currentPage + 1, pageSize)}
                      disabled={currentPage >= previewResult.totalPages}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white p-12 rounded-xl border border-slate-200 text-center space-y-3">
              <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto">
                <Play className="w-6 h-6 fill-current" />
              </div>
              <h4 className="text-sm font-bold text-slate-800">Ready to Fetch Report Data</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Specify any desired date range, company, department, or employee filters above and click{' '}
                <strong>"Fetch Report Data"</strong> to generate the authoritative output table.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* VIEW MODE 2: REPORTS CATALOG / DIRECTORY                 */}
      {/* ======================================================== */}
      {viewMode === 'catalog' && (
        <div className="space-y-6">
          {/* FEATURED CRYSTAL REPORTS SHOWCASE BANNER */}
          {(canAccessView('reports-crystal-dossier') ||
            canAccessView('reports-crystal-daily') ||
            canAccessView('reports-crystal-monthly') ||
            canAccessView('reports-crystal-roles') ||
            canAccessView('reports-crystal-loans') ||
            canAccessView('reports-crystal-employee-loan-ledger') ||
            canAccessView('reports-crystal-salary-slips') ||
            canAccessView('reports-crystal-yearly-tax') ||
            canAccessView('reports-crystal-logins')) && (
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-xl p-4 text-white border border-indigo-900/60 shadow-md">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500 text-white shadow-2xs">
                      Crystal Report Engine
                    </span>
                    <h3 className="text-sm font-bold tracking-tight text-white">
                      Institutional A4 Form Editions (Single-Source-of-Truth)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300">
                    Standardized corporate reports featuring institutional sign-off ledgers, document control boxes, and pixel-perfect vector A4 printing.
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {canAccessView('reports-crystal-dossier') && (
                    <button
                      onClick={() => {
                        setDossierTargetEmployee('C-10007');
                        setViewMode('crystal-dossier');
                      }}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Employee Dossier (HR-DOS-01)</span>
                    </button>
                  )}
                  {canAccessView('reports-crystal-daily') && (
                    <button
                      onClick={() => {
                        setAttendanceTargetDate(new Date().toISOString().split('T')[0]);
                        setViewMode('crystal-daily-attendance');
                      }}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Daily Attendance (HR-ATT-01)</span>
                    </button>
                  )}
                  {canAccessView('reports-crystal-monthly') && (
                    <button
                      onClick={() => {
                        setMusterTargetMonth(new Date().toISOString().slice(0, 7));
                        setViewMode('crystal-monthly-muster');
                      }}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Monthly Muster (HR-ATT-02)</span>
                    </button>
                  )}
                  {canAccessView('reports-crystal-roles') && (
                    <button
                      onClick={() => {
                        setViewMode('crystal-roles-permissions');
                      }}
                      className="px-3 py-1.5 bg-purple-700 hover:bg-purple-600 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      title="Open Employee Roles & Permissions Audit Matrix (SEC-AUD-01)"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>Roles Matrix (SEC-AUD-01)</span>
                    </button>
                  )}
                  {canAccessView('reports-crystal-loans') && (
                    <button
                      onClick={() => {
                        setViewMode('crystal-loan-ledger');
                      }}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      title="Open Staff Loan & Advance Recovery Ledger (HR-LON-02)"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Loan Recovery (HR-LON-02)</span>
                    </button>
                  )}
                  {canAccessView('reports-crystal-employee-loan-ledger') && (
                    <button
                      onClick={() => {
                        setViewMode('crystal-employee-loan-ledger');
                      }}
                      className="px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      title="Open Employee Loan Ledger Monthly Deductions Report (HR-LON-03)"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Employee Loan Ledger (HR-LON-03)</span>
                    </button>
                  )}
                  {canAccessView('reports-crystal-salary-slips') && (
                    <button
                      onClick={() => {
                        setViewMode('crystal-salary-slips');
                      }}
                      className="px-3 py-1.5 bg-teal-800 hover:bg-teal-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      title="Open Official Monthly Employee Payslip & Salary Slip Register (HR-PAY-01)"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Salary Slips (HR-PAY-01)</span>
                    </button>
                  )}
                  {canAccessView('reports-crystal-yearly-tax') && (
                    <button
                      onClick={() => {
                        setViewMode('crystal-yearly-tax');
                      }}
                      className="px-3 py-1.5 bg-sky-700 hover:bg-sky-600 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      title="Open Employee Yearly Tax Report (HR-TAX-01 • Employee Yearly Tax.rpt)"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      <span>Yearly Tax (HR-TAX-01)</span>
                    </button>
                  )}
                  {canAccessView('reports-crystal-logins') && (
                    <button
                      onClick={() => {
                        setViewMode('crystal-login-audit');
                      }}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      title="Open Official User Login & Access Audit Register (SEC-LOG-01)"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Login Audit (SEC-LOG-01)</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
          {/* Category Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
            {visibleCategoryTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedCategoryKey === tab.key;
              const count =
                tab.key === 'all'
                  ? savedReports.length
                  : savedReports.filter((r) => r.dataset === tab.dataset).length;

              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveCategoryKey(tab.key)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Stats Bar */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search saved reports by title, dataset, or keywords..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            <div className="text-xs text-slate-500 font-medium">
              Showing <strong>{filteredReports.length}</strong> of {savedReports.length} reports
            </div>
          </div>

          {/* Reports Cards Grid */}
          {filteredReports.length === 0 ? (
            <div className="bg-white p-12 rounded-xl border border-slate-200 text-center space-y-3">
              <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
                <FileBarChart className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-slate-800">No Reports Found in this Category</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {canBuildReports
                  ? 'You can create a new custom report template using the Report Builder and save it under this category.'
                  : 'No custom reports have been configured for your access in this category yet.'}
              </p>
              {canBuildReports && (
                <button
                  onClick={() => setViewMode('builder')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Build Report Template
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredReports.map((report) => (
                <div
                  key={report.id}
                  className="bg-white rounded-xl border border-slate-200 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden group"
                >
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-100">
                        {report.dataset}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {report.selectedColumns?.length || 0} Columns
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                        {report.reportName}
                      </h4>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                        {report.description || 'Custom report template configured for reporting & analytics.'}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                      <span>Created: {formatDate(report.createdAt)}</span>
                      {report.lastRunAt && (
                        <span>Last Run: {formatDate(report.lastRunAt)}</span>
                      )}
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleOpenReportFetcher(report)}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Run & Fetch</span>
                    </button>

                    {(report.dataset === 'employees' || report.reportName.includes('Dossier')) && canAccessView('reports-crystal-dossier') && (
                      <button
                        onClick={() => {
                          setDossierTargetEmployee('C-10007');
                          setViewMode('crystal-dossier');
                        }}
                        className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Open Crystal Reports Printable Form"
                      >
                        <Printer className="w-3.5 h-3.5 text-indigo-600" />
                        <span className="hidden sm:inline">Crystal Form</span>
                      </button>
                    )}

                    {(report.dataset === 'attendance' || report.reportName.toLowerCase().includes('attendance')) && (
                      <>
                        {canAccessView('reports-crystal-daily') && (
                          <button
                            onClick={() => {
                              setAttendanceTargetDate(new Date().toISOString().split('T')[0]);
                              setViewMode('crystal-daily-attendance');
                            }}
                            className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                            title="Open Crystal Daily Attendance Ledger"
                          >
                            <Printer className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="hidden sm:inline">Daily Attendance</span>
                          </button>
                        )}
                        {canAccessView('reports-crystal-monthly') && (
                          <button
                            onClick={() => {
                              setMusterTargetMonth(new Date().toISOString().slice(0, 7));
                              setViewMode('crystal-monthly-muster');
                            }}
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                            title="Open Crystal Monthly Muster Roll"
                          >
                            <Calendar className="w-3.5 h-3.5 text-blue-600" />
                            <span className="hidden sm:inline">Monthly Muster</span>
                          </button>
                        )}
                      </>
                    )}

                    {canBuildReports && (
                      <>
                        <button
                          onClick={() => handleDuplicate(report.id)}
                          className="p-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                          title="Duplicate Template"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => handleDelete(report.id, report.reportName)}
                          className="p-1.5 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                          title="Delete Template"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
