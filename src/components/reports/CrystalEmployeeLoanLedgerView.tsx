import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Download,
  FileCheck,
  FileSpreadsheet,
  Filter,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  AlertCircle,
  ChevronsUpDown,
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { useAuth } from '../../context/AuthContext';
import { useCompany } from '../../context/CompanyContext';
import { formatDate, formatDateTime } from '../../utils/dateUtils';
import { exportEmployeeLoanLedgerToPDF } from '../../utils/pdfExport';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect';
import { formatStatusLabel } from '../../utils/uiLabels';

export type FiscalMonthKey =
  | 'jul'
  | 'aug'
  | 'sep'
  | 'oct'
  | 'nov'
  | 'dec'
  | 'jan'
  | 'feb'
  | 'mar'
  | 'apr'
  | 'may'
  | 'jun';

export type LedgerDeductionMode = 'ACTUAL_AND_SCHEDULED' | 'ACTUAL_ONLY';
export type LedgerCellKind = 'NONE' | 'ACTUAL' | 'SCHEDULED' | 'MIXED' | 'DRAFT';

interface FiscalMonthSlot {
  key: FiscalMonthKey;
  label: string;
  monthNum: number;
  yearOffset: 0 | 1;
}

interface MonthlyDeductionCell {
  amount: number;
  actualAmount: number;
  scheduledAmount: number;
  kind: LedgerCellKind;
}

interface EmployeeLoanInstrumentRow {
  id: string;
  itemType: 'LOAN' | 'ADVANCE';
  referenceNumber: string;
  instrumentName: string;
  disbursementDate: string;
  sanctionedAmount: number;
  totalRecovered: number;
  outstandingBalance: number;
  monthlyInstallment: number;
  status: string;
  months: Record<FiscalMonthKey, MonthlyDeductionCell>;
  fyTotalDeduction: number;
  fyActualDeduction: number;
  fyScheduledDeduction: number;
}

interface EmployeeLoanLedgerRow {
  serialNumber: number;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  department: string;
  designation: string;
  station: string;
  companyName: string;
  loanCount: number;
  advanceCount: number;
  instrumentRefs: string[];
  totalSanctioned: number;
  totalRecoveredAllTime: number;
  currentOutstanding: number;
  months: Record<FiscalMonthKey, MonthlyDeductionCell>;
  fyTotalDeduction: number;
  fyActualDeduction: number;
  fyScheduledDeduction: number;
  instruments: EmployeeLoanInstrumentRow[];
}

interface FiscalYearOption {
  id: string;
  fiscalYearCode: string;
  fiscalYearName: string;
  startYear: number;
  endYear: number;
  startDate: string;
  endDate: string;
  status: string;
  isCurrent: boolean;
}

interface EmployeeLookupOption {
  id: string;
  employeeCode: string;
  fullName: string;
  departmentName?: string;
  departmentId?: string | null;
}

interface EmployeeLoanLedgerApiResponse {
  meta: {
    companyId: string | null;
    companyName: string;
    companyCode: string;
    legalName: string;
    fiscalYearId: string | null;
    fiscalStartYear: number;
    fiscalEndYear: number;
    fiscalLabel: string;
    startDate: string;
    endDate: string;
    instrumentType: string;
    statusFilter: string;
    deductionMode: LedgerDeductionMode;
    includeDraft: boolean;
    generatedAt: string;
  };
  fiscalYears: FiscalYearOption[];
  departments: Array<{ id: string; name: string }>;
  employeesLookup: EmployeeLookupOption[];
  monthSlots: FiscalMonthSlot[];
  rows: EmployeeLoanLedgerRow[];
  grandTotals: {
    months: Record<FiscalMonthKey, MonthlyDeductionCell>;
    totalSanctioned: number;
    totalRecoveredAllTime: number;
    currentOutstanding: number;
    fyTotalDeduction: number;
    fyActualDeduction: number;
    fyScheduledDeduction: number;
  };
}

export interface CrystalEmployeeLoanLedgerViewProps {
  initialFiscalStartYear?: number;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialEmployeeId?: string;
  initialType?: string;
  initialStatus?: string;
  initialDeductionMode?: LedgerDeductionMode;
  initialIncludeDraft?: boolean;
  initialSearch?: string;
  initialShowKpiBand?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

const DEFAULT_MONTH_SLOTS: FiscalMonthSlot[] = [
  { key: 'jul', label: 'July', monthNum: 7, yearOffset: 0 },
  { key: 'aug', label: 'Aug', monthNum: 8, yearOffset: 0 },
  { key: 'sep', label: 'Sep', monthNum: 9, yearOffset: 0 },
  { key: 'oct', label: 'Oct', monthNum: 10, yearOffset: 0 },
  { key: 'nov', label: 'Nov', monthNum: 11, yearOffset: 0 },
  { key: 'dec', label: 'Dec', monthNum: 12, yearOffset: 0 },
  { key: 'jan', label: 'Jan', monthNum: 1, yearOffset: 1 },
  { key: 'feb', label: 'Feb', monthNum: 2, yearOffset: 1 },
  { key: 'mar', label: 'March', monthNum: 3, yearOffset: 1 },
  { key: 'apr', label: 'April', monthNum: 4, yearOffset: 1 },
  { key: 'may', label: 'May', monthNum: 5, yearOffset: 1 },
  { key: 'jun', label: 'June', monthNum: 6, yearOffset: 1 },
];

function createEmptyCell(): MonthlyDeductionCell {
  return { amount: 0, actualAmount: 0, scheduledAmount: 0, kind: 'NONE' };
}

function createEmptyMonthCells(): Record<FiscalMonthKey, MonthlyDeductionCell> {
  return {
    jul: createEmptyCell(),
    aug: createEmptyCell(),
    sep: createEmptyCell(),
    oct: createEmptyCell(),
    nov: createEmptyCell(),
    dec: createEmptyCell(),
    jan: createEmptyCell(),
    feb: createEmptyCell(),
    mar: createEmptyCell(),
    apr: createEmptyCell(),
    may: createEmptyCell(),
    jun: createEmptyCell(),
  };
}

function formatFigure(value: number): string {
  const rounded = Math.round(Number(value || 0));
  if (rounded === 0) return '0';
  return rounded.toLocaleString('en-US');
}

function resolveCombinedCellKind(
  actual: number,
  scheduled: number,
  hasDraft: boolean
): LedgerCellKind {
  if (actual <= 0 && scheduled <= 0) return 'NONE';
  if (hasDraft && actual <= 0 && scheduled > 0) return 'DRAFT';
  if (actual > 0 && scheduled > 0) return 'MIXED';
  if (actual > 0) return 'ACTUAL';
  return 'SCHEDULED';
}

function renderCellStyle(cell: MonthlyDeductionCell): string {
  if (!cell || cell.amount <= 0) return 'text-slate-400';
  switch (cell.kind) {
    case 'ACTUAL':
      return 'text-slate-900 font-semibold';
    case 'SCHEDULED':
      return 'text-indigo-700 font-medium italic bg-indigo-50/40';
    case 'MIXED':
      return 'text-teal-800 font-semibold bg-teal-50/40';
    case 'DRAFT':
      return 'text-amber-700 font-medium italic bg-amber-50/50';
    default:
      return 'text-slate-400';
  }
}

export const CrystalEmployeeLoanLedgerView: React.FC<CrystalEmployeeLoanLedgerViewProps> = ({
  initialFiscalStartYear,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialEmployeeId = '',
  initialType = 'ALL',
  initialStatus = 'ALL',
  initialDeductionMode = 'ACTUAL_AND_SCHEDULED',
  initialIncludeDraft = false,
  initialSearch = '',
  initialShowKpiBand = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, user } = useAuth();
  const { selectedCompany } = useCompany();
  const printSheetRef = useRef<HTMLDivElement>(null);

  const [fiscalStartYear, setFiscalStartYear] = useState<string>(
    initialFiscalStartYear ? String(initialFiscalStartYear) : ''
  );
  const [departmentFilter, setDepartmentFilter] = useState<string>(initialDepartmentId || 'ALL');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(initialEmployeeId || '');
  const [typeFilter, setTypeFilter] = useState<string>(initialType || 'ALL');
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus || 'ALL');
  const [deductionMode, setDeductionMode] = useState<LedgerDeductionMode>(
    initialDeductionMode === 'ACTUAL_ONLY' ? 'ACTUAL_ONLY' : 'ACTUAL_AND_SCHEDULED'
  );
  const [includeDraft, setIncludeDraft] = useState<boolean>(!!initialIncludeDraft);
  const [searchQuery, setSearchQuery] = useState<string>(initialSearch || '');
  const [showKpiBand, setShowKpiBand] = useState<boolean>(initialShowKpiBand);
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  const effectiveCompanyId =
    initialCompanyId && initialCompanyId !== 'ALL' ? initialCompanyId : selectedCompany?.id;

  const [reportData, setReportData] = useState<EmployeeLoanLedgerApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);

  const fetchReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (effectiveCompanyId) params.append('companyId', effectiveCompanyId);
      if (fiscalStartYear) params.append('fiscalStartYear', fiscalStartYear);
      if (departmentFilter !== 'ALL') params.append('departmentId', departmentFilter);
      if (selectedEmployeeId.trim()) {
        params.append('employeeId', selectedEmployeeId.trim());
        params.append('includeZeroEmployees', 'true');
      }
      if (typeFilter !== 'ALL') params.append('type', typeFilter);
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      params.append('deductionMode', deductionMode);
      params.append('includeDraft', includeDraft ? 'true' : 'false');

      const url = `/api/loans/employee-ledger?${params.toString()}`;
      const res = await (authFetch ? authFetch(url) : fetch(url));

      if (res.ok) {
        const json: EmployeeLoanLedgerApiResponse = await res.json();
        setReportData(json);
        if (!fiscalStartYear && json?.meta?.fiscalStartYear) {
          setFiscalStartYear(String(json.meta.fiscalStartYear));
        }
      } else {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.error || 'Failed to load Employee Loan Ledger.');
      }
    } catch (err: any) {
      console.error('Error loading Employee Loan Ledger:', err);
      setError(err?.message || 'Network error while fetching Employee Loan Ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [
    effectiveCompanyId,
    fiscalStartYear,
    departmentFilter,
    selectedEmployeeId,
    typeFilter,
    statusFilter,
    deductionMode,
    includeDraft,
  ]);

  const monthSlots = useMemo(
    () => (reportData?.monthSlots?.length ? reportData.monthSlots : DEFAULT_MONTH_SLOTS),
    [reportData?.monthSlots]
  );

  // Auto-expand instrument breakdown when filtering down to a single employee
  useEffect(() => {
    if (selectedEmployeeId && reportData?.rows?.length === 1) {
      const onlyRow = reportData.rows[0];
      if (onlyRow.instruments.length > 0) {
        setExpandedRows((prev) => ({ ...prev, [onlyRow.employeeId]: true }));
      }
    }
  }, [selectedEmployeeId, reportData?.rows]);

  const { visibleRows, visibleGrandTotals } = useMemo(() => {
    const baseRows = reportData?.rows || [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = baseRows.filter((row) => {
      if (!q) return true;
      return (
        (row.employeeCode || '').toLowerCase().includes(q) ||
        (row.fullName || '').toLowerCase().includes(q) ||
        (row.department || '').toLowerCase().includes(q) ||
        (row.designation || '').toLowerCase().includes(q) ||
        (row.station || '').toLowerCase().includes(q) ||
        (row.instrumentRefs || []).some((r) => r.toLowerCase().includes(q))
      );
    });

    const totalsMonths = createEmptyMonthCells();
    const draftFlag: Record<FiscalMonthKey, boolean> = {
      jul: false,
      aug: false,
      sep: false,
      oct: false,
      nov: false,
      dec: false,
      jan: false,
      feb: false,
      mar: false,
      apr: false,
      may: false,
      jun: false,
    };
    let totalSanctioned = 0;
    let totalRecoveredAllTime = 0;
    let currentOutstanding = 0;
    let fyTotalDeduction = 0;
    let fyActualDeduction = 0;
    let fyScheduledDeduction = 0;

    const renumbered = filtered.map((row, idx) => {
      for (const slot of monthSlots) {
        const c = row.months[slot.key] || createEmptyCell();
        totalsMonths[slot.key].amount = Math.round((totalsMonths[slot.key].amount + (c.amount || 0)) * 100) / 100;
        totalsMonths[slot.key].actualAmount =
          Math.round((totalsMonths[slot.key].actualAmount + (c.actualAmount || 0)) * 100) / 100;
        totalsMonths[slot.key].scheduledAmount =
          Math.round((totalsMonths[slot.key].scheduledAmount + (c.scheduledAmount || 0)) * 100) / 100;
        if (c.kind === 'DRAFT') draftFlag[slot.key] = true;
      }

      totalSanctioned = Math.round((totalSanctioned + (row.totalSanctioned || 0)) * 100) / 100;
      totalRecoveredAllTime = Math.round((totalRecoveredAllTime + (row.totalRecoveredAllTime || 0)) * 100) / 100;
      currentOutstanding = Math.round((currentOutstanding + (row.currentOutstanding || 0)) * 100) / 100;
      fyTotalDeduction = Math.round((fyTotalDeduction + (row.fyTotalDeduction || 0)) * 100) / 100;
      fyActualDeduction = Math.round((fyActualDeduction + (row.fyActualDeduction || 0)) * 100) / 100;
      fyScheduledDeduction = Math.round((fyScheduledDeduction + (row.fyScheduledDeduction || 0)) * 100) / 100;

      return {
        ...row,
        serialNumber: idx + 1,
      };
    });

    for (const slot of monthSlots) {
      const cell = totalsMonths[slot.key];
      cell.kind = resolveCombinedCellKind(cell.actualAmount, cell.scheduledAmount, draftFlag[slot.key]);
    }

    return {
      visibleRows: renumbered,
      visibleGrandTotals: {
        months: totalsMonths,
        totalSanctioned,
        totalRecoveredAllTime,
        currentOutstanding,
        fyTotalDeduction,
        fyActualDeduction,
        fyScheduledDeduction,
      },
    };
  }, [reportData?.rows, searchQuery, monthSlots]);

  const anyExpandable = useMemo(
    () => visibleRows.some((r) => r.instruments && r.instruments.length > 0),
    [visibleRows]
  );

  const allExpanded = useMemo(() => {
    const expandable = visibleRows.filter((r) => r.instruments && r.instruments.length > 0);
    if (expandable.length === 0) return false;
    return expandable.every((r) => Boolean(expandedRows[r.employeeId]));
  }, [visibleRows, expandedRows]);

  const toggleRowExpand = (employeeId: string) => {
    setExpandedRows((prev) => ({ ...prev, [employeeId]: !prev[employeeId] }));
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedRows({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const r of visibleRows) {
      if (r.instruments && r.instruments.length > 0) {
        next[r.employeeId] = true;
      }
    }
    setExpandedRows(next);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = () => {
    if (!reportData) return;
    try {
      setExportingPDF(true);
      exportEmployeeLoanLedgerToPDF({
        companyName:
          reportData.meta.companyName ||
          selectedCompany?.companyName ||
          'Continental Plastic Industries (Pvt) Ltd.',
        companyCode: reportData.meta.companyCode || selectedCompany?.companyCode || 'CPI',
        fiscalLabel: reportData.meta.fiscalLabel,
        startDate: reportData.meta.startDate,
        endDate: reportData.meta.endDate,
        deductionMode,
        scopeType: typeFilter,
        statusFilter,
        rows: visibleRows,
        grandTotals: visibleGrandTotals,
        showKpiBand,
        showSignatures,
        generatedBy: user?.firstName || 'HR Administrator',
        filename: `Employee_Loan_Ledger_${reportData.meta.fiscalLabel.replace(/\s+/g, '_')}.pdf`,
      });
    } catch (err) {
      console.error('Employee Loan Ledger PDF generation error:', err);
      window.print();
    } finally {
      setExportingPDF(false);
    }
  };

  const handleExportExcel = () => {
    if (!reportData) return;

    // Sheet 1: Employee Monthly Summary Ledger
    const summaryRows: Array<Record<string, string | number>> = visibleRows.map((row) => {
      const rec: Record<string, string | number> = {
        'S#': row.serialNumber,
        Code: row.employeeCode,
        Name: row.fullName,
        Department: row.department,
        Designation: row.designation,
        'Loan / Advance Refs': row.instrumentRefs.join(', '),
        'Principal (PKR)': Math.round(row.totalSanctioned),
      };
      for (const slot of monthSlots) {
        rec[slot.label] = Math.round(row.months[slot.key]?.amount || 0);
      }
      rec['FY Deductions (PKR)'] = Math.round(row.fyTotalDeduction);
      rec['Actual Deducted FY (PKR)'] = Math.round(row.fyActualDeduction);
      rec['Scheduled Remaining FY (PKR)'] = Math.round(row.fyScheduledDeduction);
      rec['Recovered To Date (PKR)'] = Math.round(row.totalRecoveredAllTime);
      rec['Balance (PKR)'] = Math.round(row.currentOutstanding);
      return rec;
    });

    const grandRow: Record<string, string | number> = {
      'S#': '',
      Code: 'GRAND TOTAL',
      Name: `${visibleRows.length} Employees`,
      Department: '',
      Designation: '',
      'Loan / Advance Refs': '',
      'Principal (PKR)': Math.round(visibleGrandTotals.totalSanctioned),
    };
    for (const slot of monthSlots) {
      grandRow[slot.label] = Math.round(visibleGrandTotals.months[slot.key]?.amount || 0);
    }
    grandRow['FY Deductions (PKR)'] = Math.round(visibleGrandTotals.fyTotalDeduction);
    grandRow['Actual Deducted FY (PKR)'] = Math.round(visibleGrandTotals.fyActualDeduction);
    grandRow['Scheduled Remaining FY (PKR)'] = Math.round(visibleGrandTotals.fyScheduledDeduction);
    grandRow['Recovered To Date (PKR)'] = Math.round(visibleGrandTotals.totalRecoveredAllTime);
    grandRow['Balance (PKR)'] = Math.round(visibleGrandTotals.currentOutstanding);
    summaryRows.push(grandRow);

    // Sheet 2: Loan & Advance Instrument Breakdown
    const detailRows: Array<Record<string, string | number>> = [];
    for (const emp of visibleRows) {
      for (const inst of emp.instruments) {
        const item: Record<string, string | number> = {
          'Emp Code': emp.employeeCode,
          'Employee Name': emp.fullName,
          Department: emp.department,
          Type: inst.itemType,
          'Ref #': inst.referenceNumber,
          'Instrument Title': inst.instrumentName,
          Status: inst.status,
          'Disbursed Date': inst.disbursementDate ? formatDate(inst.disbursementDate) : '',
          'Sanctioned (PKR)': Math.round(inst.sanctionedAmount),
        };
        for (const slot of monthSlots) {
          item[slot.label] = Math.round(inst.months[slot.key]?.amount || 0);
        }
        item['FY Deductions (PKR)'] = Math.round(inst.fyTotalDeduction);
        item['Recovered To Date (PKR)'] = Math.round(inst.totalRecovered);
        item['Balance (PKR)'] = Math.round(inst.outstandingBalance);
        detailRows.push(item);
      }
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summaryRows), 'Employee Monthly Ledger');
    if (detailRows.length > 0) {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(detailRows), 'Loan & Advance Breakdown');
    }
    XLSX.writeFile(
      workbook,
      `Employee_Loan_Ledger_${reportData.meta.fiscalLabel.replace(/\s+/g, '_')}.xlsx`
    );
  };

  const selectedEmployeeMeta = useMemo(() => {
    if (!selectedEmployeeId) return null;
    return (
      reportData?.employeesLookup?.find(
        (e) => e.id === selectedEmployeeId || e.employeeCode === selectedEmployeeId
      ) || null
    );
  }, [selectedEmployeeId, reportData?.employeesLookup]);

  const companyBadgeCode = (
    reportData?.meta?.companyCode ||
    selectedCompany?.companyCode ||
    'CPI'
  )
    .slice(0, 4)
    .toUpperCase();
  const fullCompanyName =
    reportData?.meta?.companyName ||
    selectedCompany?.companyName ||
    'CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.';
  const generatedDate = formatDate(reportData?.meta?.generatedAt || new Date());
  const generatedTimestamp = formatDateTime(reportData?.meta?.generatedAt || new Date());

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 pb-16 font-sans">
      {/* 1. CRYSTAL REPORTS STICKY TOOLBAR (Hidden in Print) */}
      <div className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800 print:hidden">
        <div className="max-w-[1440px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Back + Title */}
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Return to reports hub"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-emerald-600 text-white flex items-center gap-1">
                  <CreditCard className="w-3 h-3" />
                  Crystal Report Engine
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-indigo-300 border border-slate-700">
                  FORM: HR-LON-03
                </span>
                <h1 className="text-sm font-bold tracking-tight text-white">
                  Employee Loan Ledger
                </h1>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Per-Employee Monthly Loan &amp; Salary Advance Deduction Ledger (July – June) • Actual Payroll Recoveries &amp; Scheduled Installments.
              </p>
            </div>
          </div>

          {/* Right: Customization Toggles & Export Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700 text-[11px]">
              <button
                type="button"
                aria-pressed={showKpiBand}
                onClick={() => setShowKpiBand((prev) => !prev)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showKpiBand ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle KPI summary cards"
              >
                <Layers className="w-3 h-3" />
                <span>KPIs</span>
              </button>
              <button
                type="button"
                aria-pressed={showSignatures}
                onClick={() => setShowSignatures((prev) => !prev)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showSignatures ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle institutional attestation signatures"
              >
                <FileCheck className="w-3 h-3" />
                <span>Signatures</span>
              </button>
              {anyExpandable && (
                <button
                  type="button"
                  aria-pressed={allExpanded}
                  onClick={toggleExpandAll}
                  className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                    allExpanded ? 'bg-emerald-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Expand or collapse per-loan & advance breakdown for all employees"
                >
                  <ChevronsUpDown className="w-3 h-3" />
                  <span>{allExpanded ? 'Collapse Loans' : 'Expand All Loans'}</span>
                </button>
              )}
            </div>

            {/* Deduction Mode Toggle */}
            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700 text-[11px]">
              <button
                type="button"
                aria-pressed={deductionMode === 'ACTUAL_AND_SCHEDULED'}
                onClick={() => setDeductionMode('ACTUAL_AND_SCHEDULED')}
                className={`px-2 py-1 rounded cursor-pointer transition-colors ${
                  deductionMode === 'ACTUAL_AND_SCHEDULED'
                    ? 'bg-indigo-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Show actual deductions alongside remaining scheduled installments"
              >
                Actual + Scheduled
              </button>
              <button
                type="button"
                aria-pressed={deductionMode === 'ACTUAL_ONLY'}
                onClick={() => setDeductionMode('ACTUAL_ONLY')}
                className={`px-2 py-1 rounded cursor-pointer transition-colors ${
                  deductionMode === 'ACTUAL_ONLY'
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Show only posted/actual payroll and bank loan recoveries"
              >
                Actual Only
              </button>
            </div>

            <button
              type="button"
              aria-pressed={includeDraft}
              onClick={() => setIncludeDraft((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                includeDraft
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
              }`}
              title="Include loan deductions computed in unposted draft payroll runs"
            >
              {includeDraft ? '✓ Including Drafts' : 'Include Unposted Drafts'}
            </button>

            <button
              type="button"
              onClick={fetchReport}
              disabled={loading}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Refresh Employee Loan Ledger"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || !reportData || visibleRows.length === 0}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || !reportData}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4 Ledger</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={loading || !reportData || exportingPDF}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              title="Download Landscape Vector PDF document"
            >
              {exportingPDF ? (
                <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-indigo-600" />
              )}
              <span>{exportingPDF ? 'Rendering...' : 'Download PDF'}</span>
            </button>
          </div>
        </div>

        {/* 1.1 Secondary Parameter Filtering Strip */}
        <div className="bg-slate-950 border-t border-slate-800 px-4 py-2">
          <div className="max-w-[1440px] mx-auto flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider flex items-center gap-1 shrink-0">
                <Filter className="w-3 h-3 text-indigo-400" />
                <span>Filter:</span>
              </span>

              {/* Fiscal Year */}
              <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded border border-slate-700 shrink-0">
                <Calendar className="w-3 h-3 text-indigo-400" />
                <label htmlFor="loan-ledger-fy-select" className="text-[11px] text-slate-400">
                  FY:
                </label>
                <select
                  id="loan-ledger-fy-select"
                  value={fiscalStartYear}
                  onChange={(e) => setFiscalStartYear(e.target.value)}
                  className="bg-transparent text-xs text-slate-200 focus:outline-none cursor-pointer font-semibold max-w-[235px]"
                >
                  {(reportData?.fiscalYears || []).map((fy) => (
                    <option key={fy.id} value={String(fy.startYear)} className="bg-slate-900 text-white">
                      {fy.fiscalYearName} ({formatDate(fy.startDate)} – {formatDate(fy.endDate)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Department */}
              <label htmlFor="loan-ledger-dept-select" className="sr-only">
                Department
              </label>
              <select
                id="loan-ledger-dept-select"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="bg-slate-900 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer max-w-[145px]"
              >
                <option value="ALL">All Departments</option>
                {(reportData?.departments || []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              {/* Employee Selector (Pick Any Employee) */}
              <div className="w-56 sm:w-64 shrink-0">
                <EmployeeSearchSelect
                  id="loan-ledger-employee-select"
                  aria-label="Filter by specific employee"
                  employees={reportData?.employeesLookup || []}
                  value={selectedEmployeeMeta?.id || selectedEmployeeId}
                  onChange={(val) => setSelectedEmployeeId(val)}
                  emptyLabel="All Employees"
                  includeInactive
                  placeholder="Pick Any Employee..."
                  allowClear
                  includeDepartment
                  size="sm"
                  theme="dark"
                />
              </div>

              {/* Instrument Type */}
              <label htmlFor="loan-ledger-type-select" className="sr-only">
                Instrument Type
              </label>
              <select
                id="loan-ledger-type-select"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="bg-slate-900 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer"
              >
                <option value="ALL">Loans &amp; Advances</option>
                <option value="LOAN">Staff Loans Only</option>
                <option value="ADVANCE">Salary Advances Only</option>
              </select>

              {/* Status */}
              <label htmlFor="loan-ledger-status-select" className="sr-only">
                Loan Status
              </label>
              <select
                id="loan-ledger-status-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-slate-900 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active / Running</option>
                <option value="SETTLED">Settled / Closed</option>
                <option value="OVERDUE">Overdue / Defaulted</option>
              </select>
            </div>

            {/* Live Search */}
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <label htmlFor="loan-ledger-search-input" className="sr-only">
                Search employee or loan reference
              </label>
              <input
                id="loan-ledger-search-input"
                type="text"
                placeholder="Search Code, Name, Loan #..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1 bg-slate-900 border border-slate-700 rounded text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 w-48 xl:w-56"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. MAIN REPORT CANVAS */}
      <div className="max-w-[1440px] mx-auto px-4 pt-6 pb-12 flex justify-center print:p-0 print:m-0 print:max-w-none">
        {loading ? (
          <div className="w-full bg-white p-16 rounded-xl border border-slate-200 shadow-sm text-center space-y-3 my-8">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
            <h2 className="text-sm font-bold text-slate-800">Generating Employee Loan Ledger...</h2>
            <p className="text-xs text-slate-500">
              Reconciling fiscal year (July – June) payroll loan deductions, bank settlements, and repayment schedules.
            </p>
          </div>
        ) : error ? (
          <div className="w-full bg-white p-12 rounded-xl border border-rose-200 shadow-sm text-center space-y-3 my-8">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <h2 className="text-sm font-bold text-slate-800">Unable to Load Employee Loan Ledger</h2>
            <p className="text-xs text-slate-500">{error}</p>
            <button
              type="button"
              onClick={fetchReport}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          /* A4 LANDSCAPE CRYSTAL REPORT SHEET */
          <div
            ref={printSheetRef}
            id="crystal-employee-loan-ledger-print-sheet"
            className="w-full bg-white shadow-2xl rounded-sm p-5 sm:p-6 border border-slate-300 relative print:shadow-none print:border-none print:p-0 print:m-0 print:w-full print:max-w-none font-sans text-slate-800"
          >
            <div className="space-y-4">
              {/* ------------------------------------------------------------------ */}
              {/* 1. CRYSTAL REPORT CORPORATE HEADER BAND                            */}
              {/* ------------------------------------------------------------------ */}
              <div className="border-b-2 border-slate-900 pb-3">
                <div className="flex items-start justify-between gap-4">
                  {/* Left: Corporate Branding & Report Title */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-indigo-950 text-white flex items-center justify-center font-black text-sm tracking-wider shadow-xs shrink-0">
                        {companyBadgeCode}
                      </div>
                      <div>
                        <h1 className="text-base font-black tracking-tight text-slate-950 uppercase leading-none">
                          {fullCompanyName}
                        </h1>
                        <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block mt-0.5">
                          Enterprise Human Resource Directorate • Employee Loan &amp; Advance Deduction Ledger
                        </span>
                      </div>
                    </div>
                    <div className="pt-1.5 flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-extrabold uppercase tracking-wide text-indigo-950 flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4 text-indigo-600" />
                        <span>EMPLOYEE LOAN LEDGER</span>
                      </h2>
                      <span className="text-[10px] font-semibold text-slate-500 font-mono">
                        [{reportData?.meta?.fiscalLabel} • {formatDate(reportData?.meta?.startDate || '')} TO{' '}
                        {formatDate(reportData?.meta?.endDate || '')} •{' '}
                        {deductionMode === 'ACTUAL_ONLY' ? 'ACTUAL ONLY' : 'ACTUAL + SCHEDULED'}
                        {selectedEmployeeMeta
                          ? ` • EMP: ${selectedEmployeeMeta.employeeCode} (${selectedEmployeeMeta.fullName})`
                          : ''}
                        {includeDraft ? ' • INCL. DRAFT' : ''}]
                      </span>
                    </div>
                  </div>

                  {/* Right: Document Control Box */}
                  <div className="border border-slate-300 bg-slate-50/90 p-2 rounded text-[10px] text-right shrink-0 space-y-0.5 font-mono shadow-2xs">
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Doc Form:</span>
                      <strong className="text-slate-900 font-bold">HR-LON-03 (v1.0)</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Classification:</span>
                      <strong className="text-rose-700 font-bold">STRICTLY CONFIDENTIAL</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Generated:</span>
                      <span className="text-slate-700">{generatedDate}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* 2. EXECUTIVE KPI SUMMARY BAND                                      */}
              {/* ------------------------------------------------------------------ */}
              {showKpiBand && reportData && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-slate-500 uppercase block tracking-wider">
                      Employees Covered
                    </span>
                    <strong className="text-sm font-black text-slate-900 block mt-0.5">
                      {visibleRows.length} Staff
                    </strong>
                    <span className="text-[9px] text-slate-500 block">
                      {visibleRows.reduce((s, r) => s + r.loanCount + r.advanceCount, 0)} Loan / Adv Instruments
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-slate-500 uppercase block tracking-wider">
                      Sanctioned Principal
                    </span>
                    <strong className="text-sm font-black text-slate-900 font-mono block mt-0.5">
                      PKR {formatFigure(visibleGrandTotals.totalSanctioned)}
                    </strong>
                    <span className="text-[9px] text-slate-500 block">
                      Total Disbursed Value
                    </span>
                  </div>

                  <div className="bg-indigo-50/70 border border-indigo-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-indigo-800 uppercase block tracking-wider">
                      FY Monthly Deductions
                    </span>
                    <strong className="text-sm font-black text-indigo-950 font-mono block mt-0.5">
                      PKR {formatFigure(visibleGrandTotals.fyTotalDeduction)}
                    </strong>
                    <span className="text-[9px] text-indigo-700 font-medium block">
                      Act: {formatFigure(visibleGrandTotals.fyActualDeduction)} • Sch:{' '}
                      {formatFigure(visibleGrandTotals.fyScheduledDeduction)}
                    </span>
                  </div>

                  <div className="bg-emerald-50/70 border border-emerald-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-emerald-800 uppercase block tracking-wider">
                      Recovered To Date
                    </span>
                    <strong className="text-sm font-black text-emerald-900 font-mono block mt-0.5">
                      PKR {formatFigure(visibleGrandTotals.totalRecoveredAllTime)}
                    </strong>
                    <span className="text-[9px] text-emerald-700 font-medium block">
                      Cumulative Lifetime Recovery
                    </span>
                  </div>

                  <div className="bg-rose-50/70 border border-rose-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-rose-800 uppercase block tracking-wider">
                      Outstanding Balance
                    </span>
                    <strong className="text-sm font-black text-rose-900 font-mono block mt-0.5">
                      PKR {formatFigure(visibleGrandTotals.currentOutstanding)}
                    </strong>
                    <span className="text-[9px] text-rose-700 font-medium block">
                      Net Recoverable Balance
                    </span>
                  </div>
                </div>
              )}

              {/* Cell Legend Ribbon */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] bg-slate-50 border border-slate-200 rounded px-3 py-1.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-bold uppercase tracking-wider text-slate-500">Cell Legend:</span>
                  <span className="inline-flex items-center gap-1 text-slate-900 font-semibold">
                    <span className="w-2 h-2 rounded-xs bg-slate-900 inline-block" /> Actual Payroll / Direct Recovery
                  </span>
                  <span className="inline-flex items-center gap-1 text-indigo-700 italic font-medium">
                    <span className="w-2 h-2 rounded-xs bg-indigo-500 inline-block" /> Scheduled Installment
                  </span>
                  <span className="inline-flex items-center gap-1 text-teal-800 font-semibold">
                    <span className="w-2 h-2 rounded-xs bg-teal-600 inline-block" /> Actual + Scheduled Mixed
                  </span>
                  {includeDraft && (
                    <span className="inline-flex items-center gap-1 text-amber-700 italic font-medium">
                      <span className="w-2 h-2 rounded-xs bg-amber-500 inline-block" /> Draft Payroll*
                    </span>
                  )}
                </div>
                <span className="text-slate-500 print:hidden">
                  Click the arrow next to any employee to expand loan &amp; advance details
                </span>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* 3. 19-COLUMN MONTHLY EMPLOYEE LOAN LEDGER TABLE                    */}
              {/* ------------------------------------------------------------------ */}
              <div className="border border-slate-300 rounded overflow-x-auto print:overflow-visible shadow-xs">
                <table className="w-full text-left border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-slate-900 text-white font-bold uppercase text-[9px] tracking-tight border-b border-slate-800">
                      <th className="py-2 px-1 text-center w-6 whitespace-nowrap">S#</th>
                      <th className="py-2 px-1.5 whitespace-nowrap">Code</th>
                      <th className="py-2 px-1.5 whitespace-nowrap min-w-[165px]">
                        Employee / Dept &amp; Loan Refs
                      </th>
                      <th className="py-2 px-1 text-right whitespace-nowrap">Principal</th>
                      {monthSlots.map((slot) => (
                        <th key={slot.key} className="py-2 px-1 text-right whitespace-nowrap">
                          {slot.label}
                        </th>
                      ))}
                      <th className="py-2 px-1.5 text-right whitespace-nowrap text-indigo-200">
                        FY Ded.
                      </th>
                      <th className="py-2 px-1.5 text-right whitespace-nowrap text-emerald-300">
                        Recovered
                      </th>
                      <th className="py-2 px-1.5 text-right whitespace-nowrap text-rose-300">
                        Balance
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {visibleRows.length === 0 ? (
                      <tr>
                        <td colSpan={19} className="py-10 text-center text-slate-500 italic">
                          No employee loan or salary advance deduction records match the selected fiscal year and filters.
                        </td>
                      </tr>
                    ) : (
                      visibleRows.map((row, idx) => {
                        const isExpanded = Boolean(expandedRows[row.employeeId]);
                        const hasInstruments = row.instruments && row.instruments.length > 0;

                        return (
                          <React.Fragment key={row.employeeId}>
                            <tr
                              className={`hover:bg-slate-50/80 transition-colors align-top ${
                                idx % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'
                              } ${isExpanded ? 'bg-indigo-50/30' : ''}`}
                            >
                              <td className="py-2 px-1 text-center text-slate-500 font-mono text-[9.5px]">
                                {row.serialNumber}
                              </td>
                              <td className="py-2 px-1.5 whitespace-nowrap">
                                <span className="inline-block px-1 py-0.5 rounded font-mono font-bold text-[9.5px] bg-indigo-50 text-indigo-900 border border-indigo-200">
                                  {row.employeeCode || '—'}
                                </span>
                              </td>
                              <td className="py-2 px-1.5 leading-tight">
                                <div className="flex items-start gap-1">
                                  {hasInstruments && (
                                    <button
                                      type="button"
                                      onClick={() => toggleRowExpand(row.employeeId)}
                                      aria-expanded={isExpanded}
                                      aria-label={`Toggle loan breakdown for ${row.fullName}`}
                                      className="mt-0.5 p-0.5 rounded hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer shrink-0 print:hidden"
                                    >
                                      {isExpanded ? (
                                        <ChevronDown className="w-3.5 h-3.5 text-indigo-600" />
                                      ) : (
                                        <ChevronRight className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 text-[10px]">
                                      {row.fullName || '—'}
                                    </div>
                                    <div className="text-[9px] text-slate-500">
                                      {[row.designation, row.department].filter(Boolean).join(' • ')}
                                    </div>
                                    {row.instrumentRefs.length > 0 && (
                                      <div className="text-[8.5px] font-mono text-indigo-700 mt-0.5 truncate max-w-[200px]">
                                        {row.instrumentRefs.join(', ')}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-2 px-1 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-slate-800">
                                {formatFigure(row.totalSanctioned)}
                              </td>
                              {monthSlots.map((slot) => {
                                const cell = row.months[slot.key] || createEmptyCell();
                                const cellTitle =
                                  cell.amount > 0
                                    ? `Actual: PKR ${formatFigure(cell.actualAmount)} | Scheduled: PKR ${formatFigure(
                                        cell.scheduledAmount
                                      )} (${cell.kind})`
                                    : 'No deduction in this month';
                                return (
                                  <td
                                    key={slot.key}
                                    title={cellTitle}
                                    className={`py-2 px-1 text-right font-mono tabular-nums whitespace-nowrap text-[10px] ${renderCellStyle(
                                      cell
                                    )}`}
                                  >
                                    {formatFigure(cell.amount)}
                                    {cell.kind === 'DRAFT' && (
                                      <span className="ml-0.5 text-[8.5px] text-amber-700 font-sans">*</span>
                                    )}
                                  </td>
                                );
                              })}
                              <td className="py-2 px-1.5 text-right font-mono tabular-nums font-black text-indigo-950 whitespace-nowrap bg-indigo-50/40">
                                {formatFigure(row.fyTotalDeduction)}
                              </td>
                              <td className="py-2 px-1.5 text-right font-mono tabular-nums font-bold text-emerald-800 whitespace-nowrap">
                                {formatFigure(row.totalRecoveredAllTime)}
                              </td>
                              <td className="py-2 px-1.5 text-right font-mono tabular-nums font-black text-rose-800 whitespace-nowrap">
                                {formatFigure(row.currentOutstanding)}
                              </td>
                            </tr>

                            {/* PER-LOAN / ADVANCE BREAKDOWN SUB-ROWS */}
                            {isExpanded &&
                              hasInstruments &&
                              row.instruments.map((inst) => (
                                <tr
                                  key={`${row.employeeId}-${inst.id}`}
                                  data-testid={`instrument-row-${row.employeeId}`}
                                  className="bg-slate-50/90 border-l-2 border-l-indigo-500 text-[9.5px] text-slate-700"
                                >
                                  <td className="py-1.5 px-1 text-center text-slate-400">↳</td>
                                  <td className="py-1.5 px-1.5 whitespace-nowrap">
                                    <span
                                      className={`px-1 py-0.5 rounded text-[8px] font-extrabold uppercase tracking-wider ${
                                        inst.itemType === 'LOAN'
                                          ? 'bg-blue-100 text-blue-800'
                                          : 'bg-amber-100 text-amber-800'
                                      }`}
                                    >
                                      {inst.itemType === 'LOAN' ? 'LOAN' : 'ADV'}
                                    </span>
                                  </td>
                                  <td className="py-1.5 px-1.5 leading-tight">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-mono font-bold text-slate-900">
                                        {inst.referenceNumber}
                                      </span>
                                      <span className="text-slate-600">{inst.instrumentName}</span>
                                      <span className="px-1 rounded text-[8px] font-semibold bg-slate-200 text-slate-700">
                                        {formatStatusLabel(inst.status)}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-1.5 px-1 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                                    {formatFigure(inst.sanctionedAmount)}
                                  </td>
                                  {monthSlots.map((slot) => {
                                    const cell = inst.months[slot.key] || createEmptyCell();
                                    return (
                                      <td
                                        key={slot.key}
                                        className={`py-1.5 px-1 text-right font-mono tabular-nums whitespace-nowrap ${renderCellStyle(
                                          cell
                                        )}`}
                                      >
                                        {formatFigure(cell.amount)}
                                        {cell.kind === 'DRAFT' && (
                                          <span className="ml-0.5 text-[8px] text-amber-700 font-sans">*</span>
                                        )}
                                      </td>
                                    );
                                  })}
                                  <td className="py-1.5 px-1.5 text-right font-mono tabular-nums font-bold text-indigo-900 whitespace-nowrap">
                                    {formatFigure(inst.fyTotalDeduction)}
                                  </td>
                                  <td className="py-1.5 px-1.5 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                                    {formatFigure(inst.totalRecovered)}
                                  </td>
                                  <td className="py-1.5 px-1.5 text-right font-mono tabular-nums font-bold text-rose-700 whitespace-nowrap">
                                    {formatFigure(inst.outstandingBalance)}
                                  </td>
                                </tr>
                              ))}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                  {visibleRows.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-200/90 font-black text-slate-950 border-t-2 border-slate-900 text-[10px]">
                        <td colSpan={3} className="py-2 px-2 text-left uppercase tracking-wide">
                          Grand Total ({visibleRows.length} Staff)
                        </td>
                        <td className="py-2 px-1 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatFigure(visibleGrandTotals.totalSanctioned)}
                        </td>
                        {monthSlots.map((slot) => (
                          <td
                            key={slot.key}
                            className="py-2 px-1 text-right font-mono tabular-nums whitespace-nowrap"
                          >
                            {formatFigure(visibleGrandTotals.months[slot.key]?.amount || 0)}
                          </td>
                        ))}
                        <td className="py-2 px-1.5 text-right font-mono tabular-nums text-indigo-950 whitespace-nowrap">
                          {formatFigure(visibleGrandTotals.fyTotalDeduction)}
                        </td>
                        <td className="py-2 px-1.5 text-right font-mono tabular-nums text-emerald-900 whitespace-nowrap">
                          {formatFigure(visibleGrandTotals.totalRecoveredAllTime)}
                        </td>
                        <td className="py-2 px-1.5 text-right font-mono tabular-nums text-rose-900 whitespace-nowrap">
                          {formatFigure(visibleGrandTotals.currentOutstanding)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* 4. INSTITUTIONAL ATTESTATION & FORMAL SIGN-OFF LEDGER              */}
              {/* ------------------------------------------------------------------ */}
              {showSignatures && (
                <div className="border-t-2 border-slate-900 pt-3 mt-4 space-y-2">
                  <div className="flex justify-between items-center text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                    <span>Institutional Attestation &amp; Formal Loan Sign-Off Ledger</span>
                    <span>Document Form: HR-LON-03 • Classification: Strictly Confidential</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Prepared By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">HR Payroll &amp; Loan Administration</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Loans Officer Signature &amp; Date</span>
                      </div>
                    </div>

                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Checked By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">Accounts &amp; Recovery Reconciliation Desk</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Accounts Officer Signature</span>
                      </div>
                    </div>

                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Verified By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">HR &amp; Internal Audit Control</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Manager HR / Finance</span>
                      </div>
                    </div>

                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Institutional Approval</span>
                        <p className="text-[8px] text-slate-500 leading-tight">Director / GM Operations</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Executive Authority Signature</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Crystal Document Footer line */}
              <footer className="pt-2 text-[9px] text-slate-400 flex flex-wrap justify-between items-center border-t border-slate-200 font-mono">
                <span>System: HRMS Enterprise Edition (Employee Loan Ledger Engine)</span>
                <span>Ref: {companyBadgeCode}-HR-LON-03</span>
                <span>
                  Printed: {generatedTimestamp} by {user?.firstName || 'HR Administrator'} | Page 1 of 1
                </span>
              </footer>
            </div>
          </div>
        )}
      </div>

      {/* A4 Landscape Print Media Rules */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              body {
                background: #ffffff !important;
                color: #000000 !important;
                margin: 0 !important;
                padding: 0 !important;
              }
              @page {
                size: A4 landscape;
                margin: 6mm;
              }
              #crystal-employee-loan-ledger-print-sheet {
                width: 100% !important;
                max-width: 100% !important;
                box-shadow: none !important;
                border: none !important;
                padding: 0 !important;
                margin: 0 !important;
              }
              thead {
                display: table-header-group !important;
              }
              tfoot {
                display: table-row-group !important;
              }
              tr {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
              * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
            }
          `,
        }}
      />
    </div>
  );
};
