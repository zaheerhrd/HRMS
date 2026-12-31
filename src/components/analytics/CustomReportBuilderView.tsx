import React, { useState, useEffect } from 'react';
import {
  SlidersHorizontal,
  Play,
  Save,
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  Filter,
  Eye,
  Database,
  Layers,
  FileText,
  Loader2,
  Plus,
  Trash2,
  Calendar,
  ArrowUpDown,
  Calculator,
  Download,
  Printer,
  Copy,
  Search,
  Lock,
  Globe,
  Tag,
  Building2,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  X,
  Sparkles,
} from 'lucide-react';
import type {
  SavedReportConfig,
  ReportPreviewRequest,
  ReportPreviewResult,
  ReportDatasetMeta,
  ReportFilterItem,
} from '../../types/analytics.ts';
import { exportTableToPDF } from '../../utils/pdfExport.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

export interface CompanyLookupItem {
  id: string;
  companyCode: string;
  companyName: string;
}

interface CustomReportBuilderViewProps {
  savedReports?: SavedReportConfig[];
  onSaveReport?: (report: Partial<SavedReportConfig>) => Promise<void>;
  onRunPreview?: (params: any) => Promise<any>;
  onExport?: (title: string, data: any[]) => void;
}

export const CustomReportBuilderView: React.FC<CustomReportBuilderViewProps> = ({
  savedReports: propSavedReports = [],
  onSaveReport: propOnSaveReport,
}) => {
  const { authFetch, currentUser } = useAuth();

  // Top Tabs: 'fetch' (Run & Fetch Data), 'builder' (Studio Designer), 'library' (Saved Templates)
  const [activeTab, setActiveTab] = useState<'fetch' | 'builder' | 'library'>('fetch');
  const [activeReportKey, setActiveReportKey] = useState<string>('preset:annual-tax');

  // Datasets Metadata
  const [datasetsCatalog, setDatasetsCatalog] = useState<ReportDatasetMeta[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('employees');
  const [loadingDatasets, setLoadingDatasets] = useState<boolean>(true);

  // Field Selection & Aliases
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [columnAliases, setColumnAliases] = useState<Record<string, string>>({});

  // Filter Builder
  const [matchType, setMatchType] = useState<'AND' | 'OR'>('AND');
  const [filterConditions, setFilterConditions] = useState<ReportFilterItem[]>([]);

  // Date Range Presets
  const [datePreset, setDatePreset] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Grouping, Sorting & Summary
  const [groupBy, setGroupBy] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('');
  const [sortDirection, setSortDirection] = useState<'ASC' | 'DESC'>('ASC');
  const [summaryCalculations, setSummaryCalculations] = useState<
    Array<{ field: string; type: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX' }>
  >([]);

  // Preview State
  const [previewResult, setPreviewResult] = useState<ReportPreviewResult | null>(null);
  const [running, setRunning] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);

  // Save Modal State
  const [isSaveModalOpen, setIsSaveModalOpen] = useState<boolean>(false);
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [reportTitle, setReportTitle] = useState<string>('');
  const [reportDescription, setReportDescription] = useState<string>('');
  const [reportCategory, setReportCategory] = useState<string>('CUSTOM');
  const [sharingScope, setSharingScope] = useState<'PRIVATE' | 'ALL_AUTHORIZED'>('PRIVATE');
  const [savingTemplate, setSavingTemplate] = useState<boolean>(false);

  // Saved Templates Library State
  const [savedReportsList, setSavedReportsList] = useState<SavedReportConfig[]>(propSavedReports);
  const [librarySearch, setLibrarySearch] = useState<string>('');
  const [libraryFilter, setLibraryFilter] = useState<'ALL' | 'MINE' | 'SHARED'>('ALL');
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);
  const [exportingCSV, setExportingCSV] = useState<boolean>(false);

  // Master Lookups for Dropdown Filter Selectors
  const [departmentsList, setDepartmentsList] = useState<string[]>([]);
  const [locationsList, setLocationsList] = useState<string[]>([]);
  const [designationsList, setDesignationsList] = useState<string[]>([]);
  const [companiesList, setCompaniesList] = useState<CompanyLookupItem[]>([]);
  const [manualFilterInputMode, setManualFilterInputMode] = useState<Record<number, boolean>>({});

  // 1. Fetch available datasets catalog from backend
  const fetchDatasetsCatalog = async () => {
    try {
      setLoadingDatasets(true);
      const res = await (authFetch ? authFetch('/api/analytics/custom-reports/datasets') : fetch('/api/analytics/custom-reports/datasets'));
      if (res.ok) {
        const data = await res.json();
        setDatasetsCatalog(data);
        if (data.length > 0 && !selectedDatasetId) {
          initDataset(data[0]);
        }
      }
    } catch (err) {
      console.error('Failed to load dataset catalog:', err);
    } finally {
      setLoadingDatasets(false);
    }
  };

  // 2. Fetch saved templates list from backend
  const fetchSavedReports = async () => {
    try {
      const res = await (authFetch ? authFetch('/api/analytics/custom-reports') : fetch('/api/analytics/custom-reports'));
      if (res.ok) {
        const data = await res.json();
        setSavedReportsList(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to load saved reports:', err);
    }
  };

  // 3. Fetch Master Lookups (Departments, Locations, Designations, Companies)
  const fetchMasterLookups = async () => {
    try {
      const [deptRes, locRes, desRes, compRes] = await Promise.all([
        (authFetch ? authFetch('/api/departments') : fetch('/api/departments')).catch(() => null),
        (authFetch ? authFetch('/api/locations') : fetch('/api/locations')).catch(() => null),
        (authFetch ? authFetch('/api/designations') : fetch('/api/designations')).catch(() => null),
        (authFetch ? authFetch('/api/companies') : fetch('/api/companies')).catch(() => null),
      ]);

      if (deptRes && deptRes.ok) {
        const data = await deptRes.json();
        const list = Array.isArray(data) ? data : Array.isArray(data?.departments) ? data.departments : [];
        const names = list.map((d: any) => d.departmentName || d.name).filter(Boolean);
        setDepartmentsList(Array.from(new Set(names)).sort() as string[]);
      }
      if (locRes && locRes.ok) {
        const data = await locRes.json();
        const list = Array.isArray(data) ? data : Array.isArray(data?.locations) ? data.locations : [];
        const names = list.map((l: any) => l.locationName || l.name).filter(Boolean);
        setLocationsList(Array.from(new Set(names)).sort() as string[]);
      }
      if (desRes && desRes.ok) {
        const data = await desRes.json();
        const list = Array.isArray(data) ? data : Array.isArray(data?.designations) ? data.designations : [];
        const names = list.map((d: any) => d.designationName || d.name).filter(Boolean);
        setDesignationsList(Array.from(new Set(names)).sort() as string[]);
      }
      if (compRes && compRes.ok) {
        const data = await compRes.json();
        const list = Array.isArray(data) ? data : Array.isArray(data?.companies) ? data.companies : [];
        const structured: CompanyLookupItem[] = list
          .map((c: any) => ({
            id: c.id,
            companyCode: c.companyCode || c.code || '',
            companyName: c.companyName || c.name || '',
          }))
          .filter((c: CompanyLookupItem) => c.companyName || c.companyCode);
        setCompaniesList(structured);
      }
    } catch (err) {
      console.warn('Could not load master lookups for report builder:', err);
    }
  };

  useEffect(() => {
    fetchDatasetsCatalog();
    fetchSavedReports();
    fetchMasterLookups();
    loadQuickPreset('annual-tax');
  }, []);

  // When selected dataset changes, initialize default columns
  const initDataset = (datasetMeta: ReportDatasetMeta) => {
    setSelectedDatasetId(datasetMeta.id);
    const hasSrNo = datasetMeta.fields.some((f) => f.key === 'srNo');
    const otherCols = datasetMeta.fields.filter((f) => f.key !== 'srNo').slice(0, 5).map((f) => f.key);
    const defaultCols = hasSrNo ? ['srNo', ...otherCols] : otherCols;
    setSelectedColumns(defaultCols);
    setColumnAliases({});
    setFilterConditions([]);
    setDatePreset('ALL');
    setStartDate('');
    setEndDate('');
    setGroupBy('');
    setSortBy(datasetMeta.fields.find((f) => f.key !== 'srNo')?.key || 'employeeId');
    setSortDirection('ASC');
    setSummaryCalculations([]);
    setPreviewResult(null);
  };

  const currentDatasetMeta = datasetsCatalog.find((d) => d.id === selectedDatasetId);

  // Helper to get dropdown options for a field (from catalog meta or master lookups)
  const getFieldOptions = (fieldKey: string): string[] => {
    // 1. Check metadata options
    const fieldMeta = currentDatasetMeta?.fields.find((f) => f.key === fieldKey);
    if (fieldMeta?.options && fieldMeta.options.length > 0) {
      return fieldMeta.options.map((o) => o.label || o.value);
    }

    // 2. Check master lookups
    const k = fieldKey.toLowerCase();
    if (k.includes('department')) return departmentsList;
    if (k.includes('location')) return locationsList;
    if (k.includes('designation')) return designationsList;
    if (k === 'companycode') return Array.from(new Set(companiesList.map((c) => c.companyCode).filter(Boolean)));
    if (k.includes('company')) return Array.from(new Set(companiesList.map((c) => c.companyName).filter(Boolean)));
    if (k === 'gender') return ['Male', 'Female'];
    if (k === 'maritalstatus') return ['Single', 'Married', 'Divorced', 'Widowed'];
    if (k === 'employmentstatus') return ['ACTIVE', 'INACTIVE', 'PROBATION', 'CONFIRMED', 'RESIGNED', 'TERMINATED'];
    if (k === 'employmenttype') return ['PERMANENT', 'CONTRACT', 'PROBATION', 'TEMPORARY', 'DAILY_WAGER'];
    if (k === 'paymentmode') return ['Bank Transfer', 'Cash', 'Cheque'];
    if (k === 'status') return ['ACTIVE', 'INACTIVE', 'PENDING', 'APPROVED', 'REJECTED', 'CLOSED'];
    if (k === 'ispassed') return ['PASSED', 'FAILED'];
    if (k === 'webinallowed' || k === 'weboutallowed') return ['Allowed', 'Blocked'];
    if (k === 'mobileinallowed') return ['Allowed', 'Restricted'];

    return [];
  };

  // Handle Dataset Change
  const handleDatasetChange = (datasetId: string) => {
    const meta = datasetsCatalog.find((d) => d.id === datasetId);
    if (meta) {
      initDataset(meta);
    }
  };

  // Toggle field selection
  const toggleColumn = (key: string) => {
    if (selectedColumns.includes(key)) {
      if (selectedColumns.length > 1) {
        setSelectedColumns(selectedColumns.filter((c) => c !== key));
      }
    } else {
      setSelectedColumns([...selectedColumns, key]);
    }
  };

  // Reorder columns
  const moveColumn = (index: number, direction: 'UP' | 'DOWN') => {
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= selectedColumns.length) return;
    const updated = [...selectedColumns];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setSelectedColumns(updated);
  };

  // Update Custom Column Alias
  const handleAliasChange = (key: string, alias: string) => {
    setColumnAliases((prev) => ({
      ...prev,
      [key]: alias,
    }));
  };

  // Add / Remove Filter Conditions
  const addFilterCondition = () => {
    if (!currentDatasetMeta || currentDatasetMeta.fields.length === 0) return;
    const filterableFields = currentDatasetMeta.fields.filter((f) => f.filterable);
    const defaultField = (filterableFields.find((f) => f.key.includes('department')) || filterableFields[0])?.key || currentDatasetMeta.fields[0].key;
    const opts = getFieldOptions(defaultField);
    setFilterConditions([
      ...filterConditions,
      {
        id: `filter_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        field: defaultField,
        operator: opts.length > 0 ? 'IN' : 'EQUALS',
        value: opts.length > 0 ? [] : '',
      },
    ]);
  };

  const handleFilterFieldChange = (idx: number, newField: string) => {
    const opts = getFieldOptions(newField);
    if (opts.length > 0) {
      updateFilterCondition(idx, { field: newField, operator: 'IN', value: [] });
    } else {
      updateFilterCondition(idx, { field: newField, operator: 'EQUALS', value: '' });
    }
  };

  const removeFilterCondition = (idx: number) => {
    setFilterConditions(filterConditions.filter((_, i) => i !== idx));
  };

  const updateFilterCondition = (idx: number, patch: Partial<ReportFilterItem>) => {
    setFilterConditions((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, ...patch } : c))
    );
  };

  // Toggle summary calculation
  const toggleSummaryCalc = (field: string, type: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX') => {
    const exists = summaryCalculations.some((c) => c.field === field && c.type === type);
    if (exists) {
      setSummaryCalculations(summaryCalculations.filter((c) => !(c.field === field && c.type === type)));
    } else {
      setSummaryCalculations([...summaryCalculations, { field, type }]);
    }
  };

  // Standard Enterprise & Statutory Report Presets
  const standardEnterprisePresets = [
    {
      key: 'preset:annual-tax',
      presetId: 'annual-tax',
      name: 'Annual Employee Income Tax Statement',
      dataset: 'Payroll & Tax',
      description: '12-Month taxable income, gross salary, tax deductions & net pay across all payroll cycles.',
      icon: '📑',
    },
    {
      key: 'preset:monthly-eobi',
      presetId: 'monthly-eobi',
      name: 'Monthly EOBI Statutory Schedule',
      dataset: 'Payroll & Compliance',
      description: 'EOBI registration numbers, employee 1% & employer 5% shares, and total contribution.',
      icon: '🏛️',
    },
    {
      key: 'preset:monthly-pessi',
      presetId: 'monthly-pessi',
      name: 'Monthly PESSI Social Security Register',
      dataset: 'Payroll & Compliance',
      description: 'PESSI registration numbers, wages, employee deduction, and 6% employer social security.',
      icon: '🏥',
    },
    {
      key: 'preset:loan-recoveries',
      presetId: 'loan-recoveries',
      name: 'Monthly Payroll Loan Recovery Ledger',
      dataset: 'Payroll Deductions',
      description: 'Monthly loan installment deductions processed through payroll cycles.',
      icon: '💳',
    },
    {
      key: 'preset:loans-master',
      presetId: 'loans-master',
      name: 'Active Loans & Advances Balance Ledger',
      dataset: 'Loans & Advances',
      description: 'Active company loans, approved principal, recovered amounts to date, and remaining balance.',
      icon: '💰',
    },
    {
      key: 'preset:employee-directory',
      presetId: 'employee-directory',
      name: 'Complete Employee Master Directory',
      dataset: 'Employee Master',
      description: 'Active employee profiles, CNIC, official contact numbers, departments & designations.',
      icon: '👥',
    },
  ];

  // Quick Enterprise Report Presets (1-Click Template Setup)
  const loadQuickPreset = (presetKey: string) => {
    if (presetKey === 'annual-tax') {
      setSelectedDatasetId('payroll');
      setReportTitle('Annual Employee Income Tax Reduction Statement');
      setSelectedColumns([
        'srNo',
        'periodName',
        'employeeId',
        'fullName',
        'cnic',
        'ntn',
        'grossSalary',
        'taxableIncome',
        'taxDeduction',
        'netSalary',
      ]);
      setColumnAliases({
        periodName: 'Salary Month',
        taxDeduction: 'Income Tax Deducted',
        grossSalary: 'Gross Earnings',
        taxableIncome: 'Taxable Base',
      });
      setSortBy('periodName');
      setSortDirection('ASC');
      setSummaryCalculations([
        { field: 'grossSalary', type: 'SUM' },
        { field: 'taxableIncome', type: 'SUM' },
        { field: 'taxDeduction', type: 'SUM' },
        { field: 'netSalary', type: 'SUM' },
      ]);
      setGroupBy('');
      setFilterConditions([]);
    } else if (presetKey === 'monthly-eobi') {
      setSelectedDatasetId('payroll');
      setReportTitle('Monthly EOBI Statutory Contribution Schedule');
      setSelectedColumns([
        'srNo',
        'periodName',
        'employeeId',
        'fullName',
        'cnic',
        'eobiNumber',
        'grossSalary',
        'eobiDeduction',
        'eobiEmployerAmount',
        'totalEobiContribution',
      ]);
      setColumnAliases({
        eobiNumber: 'EOBI Registration #',
        eobiDeduction: 'Emp Share (1%)',
        eobiEmployerAmount: 'Emplr Share (5%)',
        totalEobiContribution: 'Total EOBI (PKR)',
      });
      setSortBy('employeeId');
      setSortDirection('ASC');
      setSummaryCalculations([
        { field: 'grossSalary', type: 'SUM' },
        { field: 'eobiDeduction', type: 'SUM' },
        { field: 'eobiEmployerAmount', type: 'SUM' },
        { field: 'totalEobiContribution', type: 'SUM' },
      ]);
      setGroupBy('');
      setFilterConditions([]);
    } else if (presetKey === 'monthly-pessi') {
      setSelectedDatasetId('payroll');
      setReportTitle('Monthly PESSI Social Security Register');
      setSelectedColumns([
        'srNo',
        'periodName',
        'employeeId',
        'fullName',
        'cnic',
        'pessiNumber',
        'grossSalary',
        'pessiDeduction',
        'pessiEmployerAmount',
      ]);
      setColumnAliases({
        pessiNumber: 'PESSI Registration #',
        pessiEmployerAmount: 'PESSI Contribution (6%)',
      });
      setSortBy('employeeId');
      setSortDirection('ASC');
      setSummaryCalculations([
        { field: 'grossSalary', type: 'SUM' },
        { field: 'pessiDeduction', type: 'SUM' },
        { field: 'pessiEmployerAmount', type: 'SUM' },
      ]);
      setGroupBy('');
      setFilterConditions([]);
    } else if (presetKey === 'loan-recoveries') {
      setSelectedDatasetId('payroll');
      setReportTitle('Monthly Payroll Loan & Advance Recovery Ledger');
      setSelectedColumns([
        'srNo',
        'periodName',
        'employeeId',
        'fullName',
        'loanDeduction',
        'grossSalary',
        'netSalary',
      ]);
      setColumnAliases({
        loanDeduction: 'Loan Installment Deducted',
      });
      setSortBy('periodName');
      setSortDirection('ASC');
      setFilterConditions([
        { id: 'loan-filter-1', field: 'loanDeduction', operator: 'GREATER_THAN', value: '0' },
      ]);
      setSummaryCalculations([{ field: 'loanDeduction', type: 'SUM' }]);
      setGroupBy('');
    } else if (presetKey === 'loans-master') {
      setSelectedDatasetId('loans');
      setReportTitle('Employee Loans & Advances Master Ledger');
      setSelectedColumns([
        'srNo',
        'employeeId',
        'fullName',
        'cnic',
        'departmentName',
        'loanType',
        'loanNumber',
        'approvedAmount',
        'installmentAmount',
        'totalRecovered',
        'outstandingBalance',
        'status',
      ]);
      setColumnAliases({
        approvedAmount: 'Principal Approved',
        totalRecovered: 'Total Recovered',
        outstandingBalance: 'Balance Remaining',
      });
      setSortBy('employeeId');
      setSortDirection('ASC');
      setFilterConditions([
        { id: 'status-active-1', field: 'status', operator: 'EQUALS', value: 'ACTIVE' },
      ]);
      setSummaryCalculations([
        { field: 'approvedAmount', type: 'SUM' },
        { field: 'totalRecovered', type: 'SUM' },
        { field: 'outstandingBalance', type: 'SUM' },
      ]);
      setGroupBy('');
    } else if (presetKey === 'employee-directory') {
      setSelectedDatasetId('employees');
      setReportTitle('Complete Employee Master Directory');
      setSelectedColumns([
        'srNo',
        'employeeId',
        'fullName',
        'cnic',
        'departmentName',
        'designationName',
        'joiningDate',
        'employmentStatus',
        'officialEmail',
        'mobileNumber',
      ]);
      setColumnAliases({});
      setSortBy('employeeId');
      setSortDirection('ASC');
      setFilterConditions([
        { id: 'status-active-emp', field: 'employmentStatus', operator: 'EQUALS', value: 'ACTIVE' },
      ]);
      setSummaryCalculations([]);
      setGroupBy('');
    }
    setPreviewResult(null);
  };

  // Resolve effective filter conditions for preview and export
  const getEffectiveConditions = () => {
    const empSearchTerm = getCriteriaEmployeeValue().trim();
    return filterConditions.filter((c) => {
      if (empSearchTerm && (c.field.toLowerCase().includes('department') || c.field.toLowerCase().includes('company'))) {
        return false; // Skip department and company constraints so specific employee is found across all entities
      }
      return (
        c.operator === 'IS_EMPTY' ||
        c.operator === 'IS_NOT_EMPTY' ||
        (c.value !== undefined && String(c.value).trim() !== '')
      );
    });
  };

  // Execute Live Report Preview
  const handleExecutePreview = async (pageToLoad: number = 1) => {
    if (selectedColumns.length === 0) {
      alert('Please select at least one column to include in the report.');
      return;
    }

    try {
      setRunning(true);
      const effectiveConditions = getEffectiveConditions();

      const payload: ReportPreviewRequest = {
        dataset: selectedDatasetId,
        selectedColumns,
        columnAliases,
        filters: {
          matchType: 'AND',
          conditions: effectiveConditions,
        },
        dateRangeConfig: {
          preset: datePreset,
          startDate: datePreset === 'CUSTOM' ? startDate : undefined,
          endDate: datePreset === 'CUSTOM' ? endDate : undefined,
        },
        groupBy: groupBy || null,
        sortBy: sortBy || null,
        sortDirection,
        summaryCalculations,
        page: pageToLoad,
        pageSize,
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
        setPreviewResult(json);
        setCurrentPage(json.page);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to execute report preview.');
      }
    } catch (err) {
      console.error('Error running report preview:', err);
      alert('Network error while running report preview.');
    } finally {
      setRunning(false);
    }
  };

  // Resolve accurate company name for report headers, letterheads, and exports
  const resolveReportCompanyName = (): { companyName: string; legalName?: string } => {
    // 1. Check if user explicitly filtered by company in runtime criteria
    const criteriaCompanies = getCriteriaCompanyValues();
    if (criteriaCompanies.length === 1) {
      const target = criteriaCompanies[0].toLowerCase().trim();
      const match = companiesList.find(
        (c) =>
          c.companyCode.toLowerCase().trim() === target ||
          c.companyName.toLowerCase().trim() === target
      );
      if (match) {
        return {
          companyName: match.companyName,
          legalName: match.companyCode,
        };
      }
      return {
        companyName: criteriaCompanies[0],
        legalName: criteriaCompanies[0],
      };
    } else if (criteriaCompanies.length > 1) {
      const codes = criteriaCompanies.map((c) => {
        const match = companiesList.find(
          (item) =>
            item.companyCode.toLowerCase().trim() === c.toLowerCase().trim() ||
            item.companyName.toLowerCase().trim() === c.toLowerCase().trim()
        );
        return match?.companyCode || c;
      });
      return {
        companyName: `${codes.join(' & ')} (Consolidated)`,
        legalName: 'Multi-Entity Group Report',
      };
    }

    // 2. Check if all returned rows in the dataset belong to the same company
    if (previewResult?.rows && previewResult.rows.length > 0) {
      const distinctCodes = Array.from(
        new Set(
          previewResult.rows
            .map((r) => r.companyCode || r.companyName)
            .filter((c): c is string => Boolean(c) && c !== 'N/A')
        )
      );

      if (distinctCodes.length === 1) {
        const target = distinctCodes[0].toLowerCase().trim();
        const match = companiesList.find(
          (c) =>
            c.companyCode.toLowerCase().trim() === target ||
            c.companyName.toLowerCase().trim() === target
        );
        if (match) {
          return {
            companyName: match.companyName,
            legalName: match.companyCode,
          };
        }
        return {
          companyName: distinctCodes[0],
          legalName: distinctCodes[0],
        };
      } else if (distinctCodes.length > 1) {
        return {
          companyName: 'Continental Plastic Industries & Affiliates',
          legalName: 'Group Consolidated Report',
        };
      }
    }

    // 3. Fallback to primary enterprise company
    const primary = companiesList.find((c) => c.companyCode.toUpperCase() === 'CPI') || companiesList[0];
    return {
      companyName: primary?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
      legalName: primary?.companyCode || 'CPI',
    };
  };

  // Export to Excel (.xlsx)
  const handleExportExcel = async () => {
    try {
      setExportingExcel(true);
      const effectiveConditions = getEffectiveConditions();
      const compInfo = resolveReportCompanyName();
      const payload: ReportPreviewRequest = {
        dataset: selectedDatasetId,
        selectedColumns,
        columnAliases,
        filters: {
          matchType: 'AND',
          conditions: effectiveConditions,
        },
        dateRangeConfig: {
          preset: datePreset,
          startDate: datePreset === 'CUSTOM' ? startDate : undefined,
          endDate: datePreset === 'CUSTOM' ? endDate : undefined,
        },
        groupBy: groupBy || null,
        sortBy: sortBy || null,
        sortDirection,
        summaryCalculations,
      };

      const res = await (authFetch
        ? authFetch('/api/analytics/custom-reports/export/excel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...payload,
              reportName: reportTitle || `Custom_${selectedDatasetId}_Report`,
              companyName: compInfo.companyName,
            }),
          })
        : fetch('/api/analytics/custom-reports/export/excel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...payload,
              reportName: reportTitle || `Custom_${selectedDatasetId}_Report`,
              companyName: compInfo.companyName,
            }),
          }));

      if (!res.ok) throw new Error('Excel generation failed on server');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(reportTitle || `Custom_${selectedDatasetId}_Report`).replace(/\s+/g, '_')}_${
        new Date().toISOString().split('T')[0]
      }.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error('Excel download failed:', err);
      alert('Failed to download Excel workbook.');
    } finally {
      setExportingExcel(false);
    }
  };

  // Fetch complete dataset (up to 25,000 records) for full-dataset exports (PDF & CSV)
  const fetchAllReportRows = async (): Promise<Record<string, any>[]> => {
    if (!previewResult) return [];
    // If current on-screen preview rows already represent the complete dataset, reuse directly
    if (previewResult.rows.length >= previewResult.totalRecords) {
      return previewResult.rows;
    }

    try {
      const effectiveConditions = getEffectiveConditions();
      const payload: ReportPreviewRequest = {
        dataset: selectedDatasetId,
        selectedColumns,
        columnAliases,
        filters: {
          matchType: 'AND',
          conditions: effectiveConditions,
        },
        dateRangeConfig: {
          preset: datePreset,
          startDate: datePreset === 'CUSTOM' ? startDate : undefined,
          endDate: datePreset === 'CUSTOM' ? endDate : undefined,
        },
        groupBy: groupBy || null,
        sortBy: sortBy || null,
        sortDirection,
        summaryCalculations,
        page: 1,
        pageSize: Math.max(previewResult.totalRecords, 5000),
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
      } else {
        console.warn('Could not fetch full dataset, falling back to preview rows');
        return previewResult.rows;
      }
    } catch (err) {
      console.warn('Error fetching full dataset for export, falling back to preview rows:', err);
      return previewResult.rows;
    }
  };

  // Export to PDF (Full Dataset with Vector Quality, Multi-Page Layout & Corporate Letterhead)
  const handleExportPDF = async () => {
    if (!previewResult || previewResult.rows.length === 0) return;

    try {
      setExportingPDF(true);
      const exportRows = await fetchAllReportRows();
      const compInfo = resolveReportCompanyName();
      const cols = previewResult.columns.map((c) => ({
        header: c.label,
        dataKey: c.key,
        align: c.key === 'srNo' ? ('center' as const) : undefined,
      }));

      // Generate summary cards
      const summaryCards: any[] = [
        { label: 'Company', value: compInfo.legalName ? `${compInfo.legalName}` : compInfo.companyName.split(' ')[0], highlight: true },
        { label: 'Dataset', value: previewResult.dataset.toUpperCase(), highlight: true },
        { label: 'Total Records', value: previewResult.totalRecords, highlight: true },
        { label: 'Columns Included', value: previewResult.columns.length },
      ];

      if (previewResult.summaryTotals) {
        for (const [key, item] of Object.entries(previewResult.summaryTotals)) {
          summaryCards.push({
            label: `${key.replace(/_/g, ' ')}`,
            value: item.value.toLocaleString(),
          });
        }
      }

      // Build clean user-facing filter summary for PDF
      const pdfFilters: Record<string, string> = {};
      const criteriaComps = getCriteriaCompanyValues();
      if (criteriaComps.length > 0) {
        pdfFilters['Company'] = criteriaComps.join(', ');
      }
      const criteriaDepts = getCriteriaDepartmentValues();
      if (criteriaDepts.length > 0) {
        pdfFilters['Department'] = criteriaDepts.join(', ');
      }
      const criteriaEmp = getCriteriaEmployeeValue().trim();
      if (criteriaEmp) {
        pdfFilters['Employee'] = criteriaEmp;
      }
      const otherFilters = filterConditions.filter(
        (c) =>
          !c.field.toLowerCase().includes('company') &&
          !c.field.toLowerCase().includes('department') &&
          c.field !== 'employeeId' &&
          c.field !== 'fullName' &&
          c.value
      );
      if (otherFilters.length > 0) {
        otherFilters.slice(0, 2).forEach((f) => {
          const colMeta = currentDatasetMeta?.fields.find((field) => field.key === f.field);
          const label = colMeta?.label || f.field;
          pdfFilters[label] = Array.isArray(f.value) ? f.value.join(', ') : String(f.value);
        });
      }
      if (Object.keys(pdfFilters).length === 0) {
        pdfFilters['Scope'] = 'All Records';
      }

      await exportTableToPDF({
        title: reportTitle || `Custom ${previewResult.dataset.toUpperCase()} Report`,
        subtitle: `Authoritative Dataset: ${previewResult.dataset.toUpperCase()} • Generated by HR Analytics`,
        orientation: previewResult.columns.length > 6 ? 'landscape' : 'portrait',
        format: previewResult.columns.length > 15 ? 'a3' : 'a4',
        companyName: compInfo.companyName,
        companyLegalName: compInfo.legalName,
        moduleName: 'HR Reporting & Analytics',
        period: datePreset !== 'ALL' ? (datePreset === 'CUSTOM' ? `${startDate || ''} to ${endDate || ''}` : datePreset) : 'All Active Records',
        filters: pdfFilters,
        summaryCards: summaryCards.slice(0, 5),
        columns: cols,
        data: exportRows,
        filename: `${(reportTitle || `Custom_${previewResult.dataset}_Report`).replace(/\s+/g, '_')}_${
          new Date().toISOString().split('T')[0]
        }.pdf`,
      });
    } catch (err: any) {
      console.error('PDF export failed:', err);
      alert('Failed to generate PDF document: ' + (err?.message || 'Please check console.'));
    } finally {
      setExportingPDF(false);
    }
  };

  // Export to CSV (Full Dataset)
  const handleExportCSV = async () => {
    if (!previewResult || previewResult.rows.length === 0) return;
    try {
      setExportingCSV(true);
      const exportRows = await fetchAllReportRows();
      const headers = previewResult.columns.map((c) => `"${c.label}"`).join(',');
      const rows = exportRows.map((row) =>
        previewResult.columns.map((col) => `"${String(row[col.key] !== undefined && row[col.key] !== null ? row[col.key] : '')}"`).join(',')
      );
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `${(reportTitle || `Custom_${previewResult.dataset}_Report`).replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('CSV export failed:', err);
      alert('Failed to generate CSV export.');
    } finally {
      setExportingCSV(false);
    }
  };

  // Open Save Template Modal
  const openSaveModal = (editId?: string) => {
    if (editId) {
      const existing = savedReportsList.find((r) => r.id === editId);
      if (existing) {
        setEditingReportId(existing.id);
        setReportTitle(existing.reportName);
        setReportDescription(existing.description || '');
        setReportCategory(existing.category || 'CUSTOM');
        setSharingScope(existing.sharingScope === 'ALL_AUTHORIZED' ? 'ALL_AUTHORIZED' : 'PRIVATE');
      }
    } else {
      setEditingReportId(null);
      setReportTitle(reportTitle || `${currentDatasetMeta?.label || 'Custom'} Report`);
      setReportDescription('');
      setReportCategory('CUSTOM');
      setSharingScope('PRIVATE');
    }
    setIsSaveModalOpen(true);
  };

  // Submit Save / Update Template
  const handleSaveTemplateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim()) {
      alert('Template name is required.');
      return;
    }

    try {
      setSavingTemplate(true);
      const payload: Partial<SavedReportConfig> = {
        reportName: reportTitle.trim(),
        description: reportDescription.trim() || null,
        category: reportCategory,
        dataset: selectedDatasetId,
        selectedColumns,
        columnAliases,
        filters: {
          matchType,
          conditions: filterConditions,
        },
        dateRangeConfig: {
          preset: datePreset,
          startDate: datePreset === 'CUSTOM' ? startDate : undefined,
          endDate: datePreset === 'CUSTOM' ? endDate : undefined,
        },
        groupBy: groupBy || null,
        sortBy: sortBy || null,
        sortDirection,
        summaryCalculations,
        isShared: sharingScope === 'ALL_AUTHORIZED',
        sharingScope,
      };

      if (editingReportId) {
        // Update
        const res = await (authFetch
          ? authFetch(`/api/analytics/custom-reports/${editingReportId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            })
          : fetch(`/api/analytics/custom-reports/${editingReportId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }));

        if (res.ok) {
          await fetchSavedReports();
          setIsSaveModalOpen(false);
          alert('Report template updated successfully.');
        } else {
          const err = await res.json();
          alert(err.error || 'Failed to update template.');
        }
      } else {
        // Create
        if (propOnSaveReport) {
          await propOnSaveReport(payload);
          await fetchSavedReports();
          setIsSaveModalOpen(false);
          alert('Report template saved successfully.');
        } else {
          const res = await (authFetch
            ? authFetch('/api/analytics/custom-reports', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              })
            : fetch('/api/analytics/custom-reports', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              }));

          if (res.ok) {
            await fetchSavedReports();
            setIsSaveModalOpen(false);
            alert('Report template saved successfully.');
          } else {
            const err = await res.json();
            alert(err.error || 'Failed to save template.');
          }
        }
      }
    } catch (err) {
      console.error('Error saving template:', err);
      alert('Error saving report template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  // Criteria Helpers for Data Fetching Mode
  // 1. Company Scope Helpers
  const getCriteriaCompanyValues = (): string[] => {
    const cond = filterConditions.find((c) => c.field === 'companyCode' || c.field === 'companyName');
    if (!cond || !cond.value) return [];
    if (Array.isArray(cond.value)) return cond.value;
    if (typeof cond.value === 'string') {
      return cond.value.split(/[,|]+/).map((s: string) => s.trim()).filter(Boolean);
    }
    return [];
  };

  const setCriteriaCompanyValues = (comps: string[]) => {
    const existingIdx = filterConditions.findIndex((c) => c.field === 'companyCode' || c.field === 'companyName');
    if (comps.length === 0) {
      if (existingIdx !== -1) {
        setFilterConditions(filterConditions.filter((_, i) => i !== existingIdx));
      }
    } else {
      const cond: ReportFilterItem = {
        id: existingIdx !== -1 ? filterConditions[existingIdx].id : `flt-comp-${Date.now()}`,
        field: 'companyCode',
        operator: 'IN',
        value: comps,
      };
      if (existingIdx !== -1) {
        setFilterConditions(filterConditions.map((c, i) => (i === existingIdx ? cond : c)));
      } else {
        setFilterConditions([...filterConditions, cond]);
      }
    }
  };

  const addCriteriaCompany = (comp: string) => {
    const current = getCriteriaCompanyValues();
    if (!current.includes(comp)) {
      setCriteriaCompanyValues([...current, comp]);
    }
  };

  const removeCriteriaCompany = (comp: string) => {
    const current = getCriteriaCompanyValues();
    setCriteriaCompanyValues(current.filter((c) => c !== comp));
  };

  // 2. Department Scope Helpers
  const getCriteriaDepartmentValues = (): string[] => {
    const cond = filterConditions.find((c) => c.field.toLowerCase().includes('department'));
    if (!cond || !cond.value) return [];
    if (Array.isArray(cond.value)) return cond.value;
    if (typeof cond.value === 'string') {
      return cond.value.split(/[,|]+/).map((s: string) => s.trim()).filter(Boolean);
    }
    return [];
  };

  const setCriteriaDepartmentValues = (depts: string[]) => {
    const existingIdx = filterConditions.findIndex((c) => c.field.toLowerCase().includes('department'));
    if (depts.length === 0) {
      if (existingIdx !== -1) {
        setFilterConditions(filterConditions.filter((_, i) => i !== existingIdx));
      }
    } else {
      const cond: ReportFilterItem = {
        id: existingIdx !== -1 ? filterConditions[existingIdx].id : `flt-${Date.now()}`,
        field: 'departmentName',
        operator: 'IN',
        value: depts,
      };
      if (existingIdx !== -1) {
        setFilterConditions(filterConditions.map((c, i) => (i === existingIdx ? cond : c)));
      } else {
        setFilterConditions([...filterConditions, cond]);
      }
    }
  };

  const addCriteriaDepartment = (dept: string) => {
    const current = getCriteriaDepartmentValues();
    if (!current.includes(dept)) {
      setCriteriaDepartmentValues([...current, dept]);
    }
  };

  const removeCriteriaDepartment = (dept: string) => {
    const current = getCriteriaDepartmentValues();
    setCriteriaDepartmentValues(current.filter((d) => d !== dept));
  };

  const getCriteriaEmployeeValue = (): string => {
    const cond = filterConditions.find((c) => c.field === 'employeeId' || c.field === 'fullName');
    return cond && typeof cond.value === 'string' ? cond.value : '';
  };

  const setCriteriaEmployeeValue = (val: string) => {
    const existingIdx = filterConditions.findIndex((c) => c.field === 'employeeId' || c.field === 'fullName');
    if (!val.trim()) {
      if (existingIdx !== -1) {
        setFilterConditions(filterConditions.filter((_, i) => i !== existingIdx));
      }
    } else {
      const cond: ReportFilterItem = {
        id: existingIdx !== -1 ? filterConditions[existingIdx].id : `flt-emp-${Date.now()}`,
        field: 'employeeId',
        operator: 'CONTAINS',
        value: val.trim(),
      };
      if (existingIdx !== -1) {
        setFilterConditions(filterConditions.map((c, i) => (i === existingIdx ? cond : c)));
      } else {
        setFilterConditions([...filterConditions, cond]);
      }
    }
  };

  // Populate form state from saved template configuration
  const loadTemplateIntoState = (template: SavedReportConfig) => {
    setSelectedDatasetId(template.dataset);
    setSelectedColumns(template.selectedColumns || []);
    setColumnAliases(template.columnAliases || {});
    setReportTitle(template.reportName);

    if (template.filters) {
      if (Array.isArray((template.filters as any).conditions)) {
        setMatchType((template.filters as any).matchType || 'AND');
        setFilterConditions((template.filters as any).conditions);
      } else {
        setFilterConditions([]);
      }
    } else {
      setFilterConditions([]);
    }

    if (template.dateRangeConfig) {
      setDatePreset(template.dateRangeConfig.preset || 'ALL');
      setStartDate(template.dateRangeConfig.startDate || '');
      setEndDate(template.dateRangeConfig.endDate || '');
    } else {
      setDatePreset('ALL');
      setStartDate('');
      setEndDate('');
    }

    setGroupBy(template.groupBy || '');
    setSortBy(template.sortBy || '');
    setSortDirection(template.sortDirection || 'ASC');
    setSummaryCalculations(template.summaryCalculations || []);
  };

  // Switch Active Report Definition in Fetch Data Tab
  const handleSelectReportToRun = (key: string) => {
    setActiveReportKey(key);
    if (key.startsWith('preset:')) {
      const presetName = key.replace('preset:', '');
      loadQuickPreset(presetName);
      setEditingReportId(null);
    } else if (key.startsWith('saved:')) {
      const templateId = key.replace('saved:', '');
      const tmpl = savedReportsList.find((t) => t.id === templateId);
      if (tmpl) {
        loadTemplateIntoState(tmpl);
        setEditingReportId(tmpl.id);
      }
    }
    setPreviewResult(null);
  };

  // Load and Run a Saved Template (switches to Fetch Data tab and immediately runs query)
  const handleLoadAndRunTemplate = async (template: SavedReportConfig) => {
    loadTemplateIntoState(template);
    setActiveReportKey(`saved:${template.id}`);
    setActiveTab('fetch');

    // Run preview automatically
    setTimeout(() => {
      handleExecutePreview(1);
    }, 150);
  };

  // Edit Template Design in Builder Studio
  const handleEditTemplateDesign = (template: SavedReportConfig) => {
    loadTemplateIntoState(template);
    setEditingReportId(template.id);
    setActiveReportKey(`saved:${template.id}`);
    setActiveTab('builder');
  };

  // Duplicate Template
  const handleDuplicateTemplate = async (id: string) => {
    try {
      const res = await (authFetch
        ? authFetch(`/api/analytics/custom-reports/${id}/duplicate`, { method: 'POST' })
        : fetch(`/api/analytics/custom-reports/${id}/duplicate`, { method: 'POST' }));

      if (res.ok) {
        await fetchSavedReports();
        alert('Report template duplicated successfully.');
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to duplicate template.');
      }
    } catch (err) {
      console.error('Failed to duplicate:', err);
      alert('Error duplicating template.');
    }
  };

  // Delete Template
  const handleDeleteTemplate = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete template "${name}"?`)) return;

    try {
      const res = await (authFetch
        ? authFetch(`/api/analytics/custom-reports/${id}`, { method: 'DELETE' })
        : fetch(`/api/analytics/custom-reports/${id}`, { method: 'DELETE' }));

      if (res.ok) {
        await fetchSavedReports();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to delete template.');
      }
    } catch (err) {
      console.error('Failed to delete:', err);
      alert('Error deleting template.');
    }
  };

  // Filtered Saved Templates
  const filteredTemplates = savedReportsList.filter((r) => {
    const matchesSearch =
      r.reportName.toLowerCase().includes(librarySearch.toLowerCase()) ||
      (r.description && r.description.toLowerCase().includes(librarySearch.toLowerCase())) ||
      r.dataset.toLowerCase().includes(librarySearch.toLowerCase());

    if (!matchesSearch) return false;
    if (libraryFilter === 'MINE') return r.isOwner;
    if (libraryFilter === 'SHARED') return r.isShared && !r.isOwner;
    return true;
  });

  // Helper to render Report Output Table, Summary Metrics, and Export Hub
  const renderReportOutputTable = () => {
    if (running) {
      return (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
          <h4 className="text-sm font-bold text-slate-800">Fetching Report Data...</h4>
          <p className="text-xs text-slate-500">Querying authoritative dataset and applying criteria filters...</p>
        </div>
      );
    }

    if (!previewResult) {
      return (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
          <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto">
            <Play className="w-6 h-6 fill-current" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">Ready to Fetch Report Records</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Select your desired criteria above (Date Period, Department, or Employee ID) and click{' '}
            <strong className="text-indigo-700">"Fetch Report Data"</strong> to retrieve live verified records.
          </p>
          <button
            type="button"
            onClick={() => handleExecutePreview(1)}
            disabled={running}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Fetch Report Data Now</span>
          </button>
        </div>
      );
    }

    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden space-y-4 p-5 animate-in fade-in">
        {/* Preview Header & Export Hub */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex flex-wrap items-center gap-2">
              <Eye className="w-4 h-4 text-indigo-600" />
              <span>Report Output ({previewResult.totalRecords} Records)</span>
              <span className="text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md flex items-center gap-1">
                <Building2 className="w-3 h-3 text-indigo-600" />
                <span>{resolveReportCompanyName().companyName}</span>
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Query completed in {previewResult.executionDurationMs}ms • Showing Page {previewResult.page} of {previewResult.totalPages || 1}
            </p>
          </div>

          {/* Export Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exportingExcel}
              className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Export formatted Excel (.xlsx) workbook with styled header and summary totals"
            >
              {exportingExcel ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />}
              <span>Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              disabled={exportingPDF}
              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Export clean vector PDF with corporate letterhead & auto-pagination"
            >
              {exportingPDF ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5 text-rose-600" />}
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={exportingCSV}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Export complete dataset as standard CSV spreadsheet"
            >
              {exportingCSV ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-slate-500" />}
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Print current on-screen page (for complete multi-page document, use Download PDF)"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Summary Totals Ribbon if computed */}
        {previewResult.summaryTotals && Object.keys(previewResult.summaryTotals).length > 0 && (
          <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex flex-wrap items-center gap-4 text-xs">
            <span className="font-bold text-indigo-950 flex items-center gap-1">
              <Calculator className="w-3.5 h-3.5 text-indigo-600" />
              <span>Summary Totals:</span>
            </span>
            {Object.entries(previewResult.summaryTotals).map(([key, calc]) => (
              <div key={key} className="bg-white px-2.5 py-1 rounded-md border border-indigo-100 text-xs">
                <span className="text-slate-500 text-[11px] mr-1">{key.replace(/_/g, ' ')}:</span>
                <strong className="text-indigo-900">{calc.value.toLocaleString()}</strong>
              </div>
            ))}
          </div>
        )}

        {/* Grouped or Flat Table */}
        {previewResult.groups ? (
          <div className="space-y-4">
            {previewResult.groups.map((grp) => (
              <div key={grp.groupValue} className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-100 px-4 py-2.5 flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>Group: {grp.groupKey} = {grp.groupValue} ({grp.recordCount} records)</span>
                  {grp.subtotals && Object.keys(grp.subtotals).length > 0 && (
                    <div className="flex items-center gap-3 text-[11px] font-semibold text-indigo-700">
                      {Object.entries(grp.subtotals).map(([fKey, subVal]) => (
                        <span key={fKey}>Total {fKey}: {subVal.toLocaleString()}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        {previewResult.columns.map((c) => (
                          <th key={c.key} className={`py-2.5 px-3 whitespace-nowrap ${c.key === 'srNo' ? 'w-16 text-center' : ''}`}>{c.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {grp.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/60">
                          {previewResult.columns.map((col) => (
                            <td key={col.key} className={`py-2 px-3 whitespace-nowrap text-slate-800 ${col.key === 'srNo' ? 'text-center font-mono font-bold text-slate-600 bg-slate-50/50 w-16' : ''}`}>
                              {String(row[col.key] !== undefined && row[col.key] !== null ? row[col.key] : '-')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                <tr>
                  {previewResult.columns.map((c) => (
                    <th key={c.key} className={`py-3 px-3.5 whitespace-nowrap ${c.key === 'srNo' ? 'w-16 text-center' : ''}`}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewResult.rows.length === 0 ? (
                  <tr>
                    <td colSpan={previewResult.columns.length} className="py-8 text-center text-slate-400">
                      No records match the selected filter criteria.
                    </td>
                  </tr>
                ) : (
                  previewResult.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50/70 transition-colors">
                      {previewResult.columns.map((col) => (
                        <td key={col.key} className={`py-2.5 px-3.5 text-slate-800 whitespace-nowrap ${col.key === 'srNo' ? 'text-center font-mono font-bold text-slate-600 bg-slate-50/50 w-16' : ''}`}>
                          {String(row[col.key] !== undefined && row[col.key] !== null ? row[col.key] : '-')}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing {previewResult.rows.length} of {previewResult.totalRecords} total matching records
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1 || running}
              onClick={() => handleExecutePreview(currentPage - 1)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer font-medium"
            >
              Previous
            </button>
            <span className="font-semibold text-slate-700">
              Page {currentPage} of {previewResult.totalPages || 1}
            </span>
            <button
              type="button"
              disabled={currentPage >= previewResult.totalPages || running}
              onClick={() => handleExecutePreview(currentPage + 1)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer font-medium"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Mode Switcher */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-indigo-600" />
            <span>Custom Report Builder & Query Studio</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Design self-service tabular reports across authoritative HRMS datasets with customizable columns, multi-condition filters, summary totals, and exports.
          </p>
        </div>

        {/* Tab Switcher: 3 Distinct Operational Views */}
        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('fetch')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'fetch'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Fetch Data & Run Reports</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('builder')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'builder'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Report Builder Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'library'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Saved Templates ({savedReportsList.length})</span>
          </button>
        </div>
      </div>

      {/* TAB 1: RUN REPORTS & FETCH DATA (Clean Runtime Mode without Builder Clutter) */}
      {activeTab === 'fetch' && (
        <div className="space-y-5">
          {/* Report Selector & Runtime Criteria Panel */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-5">
            {/* Report Selector & Quick Actions */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex-1">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1.5 flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-indigo-600" />
                  <span>Select Report or Saved Template:</span>
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <select
                    value={activeReportKey}
                    onChange={(e) => handleSelectReportToRun(e.target.value)}
                    className="px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 max-w-md w-full cursor-pointer"
                  >
                    <optgroup label="⭐ Standard Enterprise & Statutory Reports">
                      {standardEnterprisePresets.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.icon} {p.name} ({p.dataset})
                        </option>
                      ))}
                    </optgroup>
                    {savedReportsList.length > 0 && (
                      <optgroup label={`📚 Saved Custom Templates (${savedReportsList.length})`}>
                        {savedReportsList.map((tmpl) => (
                          <option key={`saved:${tmpl.id}`} value={`saved:${tmpl.id}`}>
                            📄 {tmpl.reportName} ({tmpl.dataset.toUpperCase()})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>

                  <span className="text-[11px] text-slate-500 font-medium hidden sm:inline">
                    Active: <strong className="text-slate-800">{reportTitle || 'Report'}</strong>
                  </span>
                </div>
              </div>

              {/* Action Buttons: Edit Design vs Create New Template */}
              <div className="flex items-center gap-2">
                {activeReportKey.startsWith('saved:') && (
                  <button
                    type="button"
                    onClick={() => {
                      const tmplId = activeReportKey.replace('saved:', '');
                      const tmpl = savedReportsList.find((t) => t.id === tmplId);
                      if (tmpl) handleEditTemplateDesign(tmpl);
                    }}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="Open Report Builder Studio to customize columns, aliases, or formulas for this template"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                    <span>Edit Template Design</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setEditingReportId(null);
                    if (currentDatasetMeta) initDataset(currentDatasetMeta);
                    setActiveTab('builder');
                  }}
                  className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                  title="Create a new report template from scratch in the Studio"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Design New Template</span>
                </button>
              </div>
            </div>

            {/* Runtime Criteria Grid */}
            <div className="space-y-4">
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
                {/* 1. Date Period Preset */}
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
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold text-center transition-all cursor-pointer ${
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

                {/* 2. Company / Employer Scope (CPI, NEX, GPI) */}
                <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                      <span>2. Company Scope:</span>
                      <span className="text-[10px] font-normal text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">Optional</span>
                    </label>
                    {getCriteriaCompanyValues().length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCriteriaCompanyValues([])}
                        className="text-[10px] text-slate-400 hover:text-rose-600 underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    )}
                  </div>

                  {/* Selected Company Chips */}
                  <div className="flex flex-wrap gap-1.5 min-h-[34px] p-1.5 bg-white border border-slate-200 rounded-lg">
                    {getCriteriaCompanyValues().length === 0 ? (
                      <span className="text-[11px] text-slate-400 italic py-0.5 px-1">
                        All Companies (Consolidated)
                      </span>
                    ) : (
                      getCriteriaCompanyValues().map((comp) => {
                        const match = companiesList.find(
                          (c) =>
                            c.companyCode.toLowerCase() === comp.toLowerCase() ||
                            c.companyName.toLowerCase() === comp.toLowerCase()
                        );
                        const displayLabel = match ? `${match.companyCode} - ${match.companyName.split(' ')[0]}` : comp;
                        return (
                          <span
                            key={comp}
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-md text-[11px] font-semibold"
                            title={match?.companyName || comp}
                          >
                            <span>{displayLabel}</span>
                            <button
                              type="button"
                              onClick={() => removeCriteriaCompany(comp)}
                              className="text-indigo-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })
                    )}
                  </div>

                  {/* Company Dropdown to Add */}
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) addCriteriaCompany(e.target.value);
                    }}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <option value="">+ Filter by Company (CPI, NEX, GPI)...</option>
                    {companiesList
                      .filter((c) => !getCriteriaCompanyValues().includes(c.companyCode) && !getCriteriaCompanyValues().includes(c.companyName))
                      .map((c) => (
                        <option key={c.id || c.companyCode} value={c.companyCode}>
                          {c.companyCode} — {c.companyName}
                        </option>
                      ))}
                  </select>
                </div>

                {/* 3. Department Multi-Select Chips (Optional) */}
                <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-indigo-600" />
                      <span>3. Department Scope:</span>
                      <span className="text-[10px] font-normal text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">Optional</span>
                    </label>
                    {getCriteriaDepartmentValues().length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCriteriaDepartmentValues([])}
                        className="text-[10px] text-slate-400 hover:text-rose-600 underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    )}
                  </div>

                  {/* If employee is entered, clarify that search runs across all departments */}
                  {getCriteriaEmployeeValue().trim() && (
                    <div className="p-2 bg-indigo-50/70 border border-indigo-200/80 rounded-lg text-[11px] text-indigo-900 flex items-start gap-1.5">
                      <span className="font-bold text-indigo-700">ℹ Note:</span>
                      <span>Searching employee across <strong>All Departments & Companies</strong>.</span>
                    </div>
                  )}

                  {/* Selected Department Chips */}
                  <div className="flex flex-wrap gap-1.5 min-h-[34px] p-1.5 bg-white border border-slate-200 rounded-lg">
                    {getCriteriaDepartmentValues().length === 0 ? (
                      <span className="text-[11px] text-slate-400 italic py-0.5 px-1">
                        All Departments Included
                      </span>
                    ) : (
                      getCriteriaDepartmentValues().map((dept) => (
                        <span
                          key={dept}
                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-md text-[11px] font-semibold"
                        >
                          <span>{dept}</span>
                          <button
                            type="button"
                            onClick={() => removeCriteriaDepartment(dept)}
                            className="text-indigo-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))
                    )}
                  </div>

                  {/* Department Dropdown to Add */}
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) addCriteriaDepartment(e.target.value);
                    }}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <option value="">+ Add Department Filter...</option>
                    {departmentsList
                      .filter((d) => !getCriteriaDepartmentValues().includes(d))
                      .map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                  </select>
                </div>

                {/* 4. Employee ID / Name Filter & Action */}
                <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 space-y-2.5 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Search className="w-3.5 h-3.5 text-indigo-600" />
                        <span>4. Specific Employee:</span>
                      </label>
                      {getCriteriaEmployeeValue().trim() && (
                        <button
                          type="button"
                          onClick={() => setCriteriaEmployeeValue('')}
                          className="text-[10px] text-slate-400 hover:text-rose-600 underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        value={getCriteriaEmployeeValue()}
                        onChange={(e) => setCriteriaEmployeeValue(e.target.value)}
                        placeholder="Employee ID or Name (e.g. C-10195)..."
                        className="w-full pl-3 pr-8 py-1.5 bg-white border border-slate-300 rounded-lg text-xs placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                      />
                      {getCriteriaEmployeeValue().trim() && (
                        <button
                          type="button"
                          onClick={() => setCriteriaEmployeeValue('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                          title="Clear employee"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 block">
                      {getCriteriaEmployeeValue().trim() ? (
                        <span className="text-indigo-600 font-medium">✓ Direct search active (Searches all companies & departments)</span>
                      ) : (
                        'Leave blank to filter by company / department.'
                      )}
                    </span>
                  </div>

                  {/* Fetch Button */}
                  <button
                    type="button"
                    onClick={() => handleExecutePreview(1)}
                    disabled={running}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center gap-2 cursor-pointer transition-colors mt-2"
                  >
                    {running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                    <span>Fetch Report Data</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Live Data Output Table & Export Ribbon */}
          {renderReportOutputTable()}
        </div>
      )}

      {/* TAB 1: REPORT BUILDER STUDIO */}
      {activeTab === 'builder' && (
        <div className="space-y-5">
          {/* SECTION 1: CHOOSE DATASET & BASIC CONFIG */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Database className="w-4 h-4 text-indigo-600" />
                <span>1. Select Authoritative Dataset</span>
              </h3>
              {currentDatasetMeta && (
                <span className="text-[11px] font-semibold text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
                  {currentDatasetMeta.fields.length} Approved Fields Available
                </span>
              )}
            </div>

            {/* Quick Enterprise Report Presets */}
            <div className="bg-gradient-to-r from-indigo-50/70 via-slate-50 to-blue-50/60 p-3.5 rounded-xl border border-indigo-100/80">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2.5">
                <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Popular Enterprise Presets & Statutory Templates (1-Click Setup):</span>
                </span>
                <span className="text-[10px] text-slate-500 font-medium">Loads authoritative fields, filters & calculations</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => loadQuickPreset('annual-tax')}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-50 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Loads employee annual tax statement across all 12 payroll periods"
                >
                  <span>📑</span>
                  <span>Annual Employee Income Tax Statement</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadQuickPreset('monthly-eobi')}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-50 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Loads monthly EOBI schedule with CNIC, registration number, employee 1% & employer 5% shares"
                >
                  <span>🏛️</span>
                  <span>Monthly EOBI Statutory Schedule</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadQuickPreset('monthly-pessi')}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-50 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Loads monthly PESSI register with registration number, wages, and 6% employer contribution"
                >
                  <span>🏥</span>
                  <span>Monthly PESSI Social Security Register</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadQuickPreset('loan-recoveries')}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-50 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Loads payroll loan installments deducted across payroll cycles"
                >
                  <span>💳</span>
                  <span>Monthly Loan Recovery from Payroll</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadQuickPreset('loans-master')}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-50 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Loads company loans ledger with approved amount, recovered to date, and remaining balance"
                >
                  <span>💰</span>
                  <span>Active Loans & Advances Balance Ledger</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {datasetsCatalog.map((ds) => {
                const isSelected = ds.id === selectedDatasetId;
                return (
                  <button
                    key={ds.id}
                    type="button"
                    onClick={() => handleDatasetChange(ds.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/70 border-indigo-600 ring-2 ring-indigo-500/30 shadow-xs'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-xs font-bold ${isSelected ? 'text-indigo-900' : 'text-slate-900'}`}>
                        {ds.label}
                      </span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-indigo-600" />}
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                      {ds.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* SECTION 2: FIELD SELECTION, REORDERING & CUSTOM DISPLAY HEADERS */}
          {currentDatasetMeta && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
                    <span>2. Choose Columns & Rename Display Headings</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Select fields to output, rearrange column sequence, and customize heading labels.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedColumns.includes('srNo')) {
                        setSelectedColumns(['srNo', ...selectedColumns.filter((c) => c !== 'srNo')]);
                      } else {
                        setSelectedColumns(selectedColumns.filter((c) => c !== 'srNo'));
                      }
                    }}
                    className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer border transition-colors flex items-center gap-1.5 ${
                      selectedColumns.includes('srNo')
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                    title="Toggle Serial Number as the first column in your report"
                  >
                    <span># {selectedColumns.includes('srNo') ? 'Sr. No. Added' : 'Add Sr. No.'}</span>
                  </button>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => setSelectedColumns(currentDatasetMeta.fields.map((f) => f.key))}
                    className="text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
                  >
                    Select All
                  </button>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => setSelectedColumns(['srNo', ...currentDatasetMeta.fields.filter(f => f.key !== 'srNo').slice(0, 5).map(f => f.key)])}
                    className="text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {/* Field Palette Grouped by Category */}
              <div className="space-y-4">
                {Array.from(new Set(currentDatasetMeta.fields.map((f) => f.category))).map((cat) => (
                  <div key={cat} className="space-y-2">
                    <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{cat}</h4>
                    <div className="flex flex-wrap gap-2">
                      {currentDatasetMeta.fields
                        .filter((f) => f.category === cat)
                        .map((f) => {
                          const isSelected = selectedColumns.includes(f.key);
                          return (
                            <button
                              key={f.key}
                              type="button"
                              onClick={() => toggleColumn(f.key)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                                isSelected
                                  ? 'bg-indigo-50 border-indigo-300 text-indigo-900 shadow-2xs ring-1 ring-indigo-400/40'
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] font-bold ${
                                  isSelected ? 'bg-indigo-600 text-white' : 'border border-slate-300'
                                }`}
                              >
                                {isSelected ? '✓' : ''}
                              </span>
                              <span>{f.label}</span>
                              {f.isSensitive && (
                                <Lock className="w-3 h-3 text-amber-500 ml-0.5" title="Confidential / RBAC restricted" />
                              )}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Selected Columns Reordering & Custom Label Editor */}
              <div className="mt-4 pt-4 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-700 block mb-2">
                  Selected Columns Order & Display Heading Aliases ({selectedColumns.length} fields):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {selectedColumns.map((colKey, idx) => {
                    const fieldDef = currentDatasetMeta.fields.find((f) => f.key === colKey);
                    const currentAlias = columnAliases[colKey] !== undefined ? columnAliases[colKey] : (fieldDef?.label || colKey);

                    return (
                      <div
                        key={colKey}
                        className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-800 font-bold text-[10px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={currentAlias}
                            onChange={(e) => handleAliasChange(colKey, e.target.value)}
                            className="text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded px-2 py-1 w-full focus:ring-1 focus:ring-indigo-500"
                            placeholder={fieldDef?.label || colKey}
                            title="Click to rename display column heading"
                          />
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveColumn(idx, 'UP')}
                            className="p-1 rounded hover:bg-slate-200 disabled:opacity-20 text-slate-600 cursor-pointer"
                            title="Move column earlier"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedColumns.length - 1}
                            onClick={() => moveColumn(idx, 'DOWN')}
                            className="p-1 rounded hover:bg-slate-200 disabled:opacity-20 text-slate-600 cursor-pointer"
                            title="Move column later"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleColumn(colKey)}
                            className="p-1 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Remove column"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: MULTI-CONDITION FILTERS & DATE RANGE */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Filter Rules (2 cols) */}
            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Filter className="w-4 h-4 text-indigo-600" />
                    <span>3. Smart Filters ({filterConditions.length})</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">Apply exact match, partial search, or numerical boundaries.</p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setMatchType('AND')}
                      className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                        matchType === 'AND' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      Match All (AND)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMatchType('OR')}
                      className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                        matchType === 'OR' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      Match Any (OR)
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={addFilterCondition}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Filter</span>
                  </button>
                </div>
              </div>

              {filterConditions.length === 0 ? (
                <div className="py-6 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">
                  No active filters applied. All authorized records in dataset will be included.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filterConditions.map((cond, idx) => (
                    <div key={cond.id || idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center gap-2.5 text-xs">
                      {/* Field */}
                      <select
                        value={cond.field}
                        onChange={(e) => handleFilterFieldChange(idx, e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800"
                      >
                        {(currentDatasetMeta?.fields || []).filter((f) => f.filterable).map((f) => (
                          <option key={f.key} value={f.key}>{f.label}</option>
                        ))}
                      </select>

                      {/* Operator */}
                      <select
                        value={cond.operator}
                        onChange={(e) => updateFilterCondition(idx, { operator: e.target.value as any })}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-indigo-700"
                      >
                        <option value="IN">Is One Of (Multi-Select)</option>
                        <option value="NOT_IN">Is Not One Of (Exclude)</option>
                        <option value="EQUALS">Is Equal To</option>
                        <option value="NOT_EQUALS">Not Equal To</option>
                        <option value="CONTAINS">Contains Text</option>
                        <option value="NOT_CONTAINS">Does Not Contain</option>
                        <option value="GREATER_THAN">Greater Than (&gt;)</option>
                        <option value="LESS_THAN">Less Than (&lt;)</option>
                        <option value="BETWEEN">Between Range</option>
                        <option value="BEFORE">Before Date</option>
                        <option value="AFTER">After Date</option>
                        <option value="IS_EMPTY">Is Blank / Empty</option>
                        <option value="IS_NOT_EMPTY">Is Not Blank</option>
                      </select>

                      {/* Value Input */}
                      {cond.operator !== 'IS_EMPTY' && cond.operator !== 'IS_NOT_EMPTY' && (() => {
                        const options = getFieldOptions(cond.field);
                        const isManual = manualFilterInputMode[idx];
                        const isMultiSelect = cond.operator === 'IN' || cond.operator === 'NOT_IN';
                        const currentFieldLabel = currentDatasetMeta?.fields.find((f) => f.key === cond.field)?.label || cond.field;

                        if (options.length > 0 && !isManual) {
                          if (isMultiSelect) {
                            const selectedItems: string[] = Array.isArray(cond.value)
                              ? cond.value
                              : typeof cond.value === 'string' && cond.value
                              ? cond.value.split(/[,|]+/).map((s: string) => s.trim()).filter(Boolean)
                              : [];

                            return (
                              <div className="flex-1 min-w-[280px] flex flex-wrap items-center gap-1.5 p-1.5 bg-white border border-slate-300 rounded-lg">
                                {selectedItems.map((item) => (
                                  <span
                                    key={item}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-md text-[11px] font-semibold"
                                  >
                                    {item}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = selectedItems.filter((i) => i !== item);
                                        updateFilterCondition(idx, { value: next });
                                      }}
                                      className="text-indigo-400 hover:text-indigo-800 cursor-pointer"
                                      title={`Remove ${item}`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))}

                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      const val = e.target.value;
                                      if (!selectedItems.includes(val)) {
                                        updateFilterCondition(idx, { value: [...selectedItems, val] });
                                      }
                                    }
                                  }}
                                  className="px-2 py-1 bg-slate-50 border border-dashed border-slate-300 rounded text-xs text-slate-700 hover:bg-slate-100 cursor-pointer font-medium"
                                >
                                  <option value="">+ Add {currentFieldLabel}...</option>
                                  {options
                                    .filter((opt) => !selectedItems.includes(opt))
                                    .map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                </select>

                                {selectedItems.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => updateFilterCondition(idx, { value: [] })}
                                    className="text-[10px] text-slate-400 hover:text-rose-600 underline ml-auto px-1 cursor-pointer"
                                  >
                                    Clear All
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => setManualFilterInputMode({ ...manualFilterInputMode, [idx]: true })}
                                  className="text-[10px] text-slate-400 hover:text-slate-600 ml-1 px-1 cursor-pointer"
                                  title="Switch to manual text typing"
                                >
                                  Type text
                                </button>
                              </div>
                            );
                          }

                          // Single select mode (EQUALS, NOT_EQUALS)
                          const singleVal = typeof cond.value === 'string' ? cond.value : (cond.value?.[0] || '');
                          return (
                            <div className="flex-1 min-w-[220px] flex items-center gap-1.5">
                              <select
                                value={singleVal}
                                onChange={(e) => updateFilterCondition(idx, { value: e.target.value })}
                                className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs flex-1 font-medium text-slate-800"
                              >
                                <option value="">Select {currentFieldLabel}...</option>
                                {options.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  updateFilterCondition(idx, {
                                    operator: 'IN',
                                    value: singleVal ? [singleVal] : [],
                                  })
                                }
                                className="px-2 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                                title="Select multiple departments"
                              >
                                + Multi-Select
                              </button>
                              <button
                                type="button"
                                onClick={() => setManualFilterInputMode({ ...manualFilterInputMode, [idx]: true })}
                                className="text-[10px] text-slate-400 hover:text-slate-600 px-1 cursor-pointer"
                                title="Switch to manual text typing"
                              >
                                Type text
                              </button>
                            </div>
                          );
                        }

                        // Text input fallback
                        return (
                          <div className="flex-1 min-w-[140px] flex items-center gap-1.5">
                            <input
                              type="text"
                              value={typeof cond.value === 'object' && cond.value !== null ? (Array.isArray(cond.value) ? cond.value.join(', ') : '') : cond.value || ''}
                              onChange={(e) => updateFilterCondition(idx, { value: e.target.value })}
                              placeholder={`Filter value for ${currentFieldLabel}...`}
                              className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs flex-1"
                            />
                            {options.length > 0 && isManual && (
                              <button
                                type="button"
                                onClick={() => setManualFilterInputMode({ ...manualFilterInputMode, [idx]: false })}
                                className="px-2 py-1 bg-slate-100 border border-slate-300 text-slate-700 hover:bg-slate-200 rounded text-[10px] font-semibold whitespace-nowrap cursor-pointer"
                                title="Switch back to dropdown list"
                              >
                                Pick from List
                              </button>
                            )}
                          </div>
                        );
                      })()}

                      {cond.operator === 'BETWEEN' && (
                        <input
                          type="text"
                          value={cond.value2 || ''}
                          onChange={(e) => updateFilterCondition(idx, { value2: e.target.value })}
                          placeholder="Upper bound..."
                          className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs w-28"
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => removeFilterCondition(idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-200 cursor-pointer"
                        title="Remove filter"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Date Range & Period (1 col) */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="pb-3 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  <span>4. Date Period Preset</span>
                </h3>
                <p className="text-[11px] text-slate-500">Filter by relative timeframes or fiscal calendar.</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { key: 'ALL', label: 'All Records' },
                  { key: 'TODAY', label: 'Today' },
                  { key: 'YESTERDAY', label: 'Yesterday' },
                  { key: 'THIS_MONTH', label: 'This Month' },
                  { key: 'LAST_MONTH', label: 'Last Month' },
                  { key: 'CUSTOM', label: 'Custom Range' },
                ].map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setDatePreset(preset.key)}
                    className={`py-2 px-2.5 rounded-xl border text-center font-medium transition-colors cursor-pointer ${
                      datePreset === preset.key
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {datePreset === 'CUSTOM' && (
                <div className="pt-2 space-y-2 border-t border-slate-100 text-xs">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">Start Date:</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">End Date:</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* SECTION 4: GROUPING, SORTING & SUMMARY TOTALS */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
            <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-indigo-600" />
                  <span>5. Grouping, Sorting & Summary Totals</span>
                </h3>
                <p className="text-[11px] text-slate-500">Configure subtotal aggregations (Count, Sum, Avg) and output ordering.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {/* Group By */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Group Records By:</span>
                </label>
                <select
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800"
                >
                  <option value="">None (Flat Tabular List)</option>
                  {(currentDatasetMeta?.fields || []).filter((f) => f.groupable).map((f) => (
                    <option key={f.key} value={f.key}>{f.label}</option>
                  ))}
                </select>
              </div>

              {/* Sort By */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                  <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Primary Sort Order:</span>
                </label>
                <div className="flex gap-2">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800"
                  >
                    <option value="">Default Order</option>
                    {(currentDatasetMeta?.fields || []).filter((f) => f.sortable).map((f) => (
                      <option key={f.key} value={f.key}>{f.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setSortDirection((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'))}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl font-bold text-xs cursor-pointer"
                  >
                    {sortDirection}
                  </button>
                </div>
              </div>

              {/* Summary Calculations Checkboxes */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                  <Calculator className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Calculate Summary Totals:</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(currentDatasetMeta?.fields || []).filter((f) => f.aggregatable).map((f) => {
                    const isSumChecked = summaryCalculations.some((c) => c.field === f.key && c.type === 'SUM');
                    const isAvgChecked = summaryCalculations.some((c) => c.field === f.key && c.type === 'AVG');

                    return (
                      <div key={f.key} className="flex items-center gap-1 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200">
                        <span className="text-[11px] font-bold text-slate-700">{f.label}:</span>
                        <button
                          type="button"
                          onClick={() => toggleSummaryCalc(f.key, 'SUM')}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            isSumChecked ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          Sum
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSummaryCalc(f.key, 'AVG')}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            isAvgChecked ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          Avg
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* ACTIONS BAR */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExecutePreview(1)}
                disabled={running}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-2 cursor-pointer transition-colors"
              >
                {running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                <span>Execute & Preview Output</span>
              </button>

              <button
                type="button"
                onClick={() => openSaveModal()}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>Save as Template</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('fetch')}
                className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Play className="w-3.5 h-3.5 text-indigo-600" />
                <span>Open in Data Fetcher</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (currentDatasetMeta) initDataset(currentDatasetMeta);
              }}
              className="px-3.5 py-2 text-slate-500 hover:text-slate-800 text-xs font-semibold cursor-pointer"
            >
              Reset Configuration
            </button>
          </div>

          {/* SECTION 5: LIVE REPORT PREVIEW TABLE & EXPORTS */}
          {renderReportOutputTable()}
        </div>
      )}

      {/* TAB 2: SAVED TEMPLATES LIBRARY */}
      {activeTab === 'library' && (
        <div className="space-y-4">
          {/* Library Search & Filter Pills */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search templates by name, dataset, or keyword..."
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              {[
                { key: 'ALL', label: `All Templates (${savedReportsList.length})` },
                { key: 'MINE', label: `My Templates` },
                { key: 'SHARED', label: `Shared with Me` },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setLibraryFilter(f.key as any)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                    libraryFilter === f.key
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Templates Grid */}
          {filteredTemplates.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400">
              <FileSpreadsheet className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              <p className="text-sm font-medium text-slate-600">No report templates match your search.</p>
              <p className="text-xs text-slate-400 mt-1">Design a new query in the Report Builder tab and click "Save as Template".</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTemplates.map((template) => (
                <div
                  key={template.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs hover:shadow-md transition-shadow flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {template.dataset}
                      </span>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        {template.isShared ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <Globe className="w-3 h-3" /> Shared
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-500 font-medium bg-slate-100 px-2 py-0.5 rounded-full">
                            <Lock className="w-3 h-3" /> Private
                          </span>
                        )}
                      </div>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900 line-clamp-1">{template.reportName}</h4>
                    {template.description && (
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                        {template.description}
                      </p>
                    )}

                    <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-400 space-y-1">
                      <div>Columns: {template.selectedColumns.length} fields included</div>
                      <div>Created by: {template.createdByName || 'HR User'}</div>
                      <div>Last run: {template.lastRunAt ? formatDate(template.lastRunAt) : 'Never'}</div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleLoadAndRunTemplate(template)}
                      className="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                      title="Load this template into Data Fetcher and query verified records"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Fetch Data</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleEditTemplateDesign(template)}
                      className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                      title="Open in Report Builder Studio to customize columns, aliases, or calculations"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDuplicateTemplate(template.id)}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                      title="Duplicate template"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    {template.isOwner && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(template.id, template.reportName)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete template"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: SAVE / EDIT REPORT TEMPLATE */}
      {isSaveModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Save className="w-4 h-4 text-emerald-600" />
                <span>{editingReportId ? 'Edit Report Template' : 'Save as Reusable Template'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsSaveModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplateSubmit} className="space-y-4 mt-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Report Template Name *</label>
                <input
                  type="text"
                  required
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder="e.g. Operations Active Staff Roster with Allowances"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Description & Purpose</label>
                <textarea
                  rows={2}
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  placeholder="Explain when and why this report template should be run..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Report Category</label>
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    <option value="CUSTOM">Custom Reports</option>
                    <option value="EMPLOYEE_INFO">Workforce & Master</option>
                    <option value="ATTENDANCE">Attendance & Time</option>
                    <option value="PAYROLL">Payroll & Costs</option>
                    <option value="LEAVES">Leaves & Balances</option>
                    <option value="LOANS">Loans & Advances</option>
                    <option value="TRAINING">Training Assessments</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Sharing Access Scope</label>
                  <select
                    value={sharingScope}
                    onChange={(e) => setSharingScope(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    <option value="PRIVATE">Private (Visible Only to Me)</option>
                    <option value="ALL_AUTHORIZED">Shared (All Authorized Users)</option>
                  </select>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-500 leading-relaxed">
                <strong>Data Protection Guarantee:</strong> Saving a template records your query configuration, not static employee records. When other authorized users run a shared template, their own RBAC permissions and company data scope are applied automatically.
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsSaveModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTemplate}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl font-bold shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {savingTemplate ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Template</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
