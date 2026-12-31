import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Calendar,
  Download,
  FileCheck,
  FileSpreadsheet,
  Filter,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
  Scale,
  Search,
  AlertCircle,
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { useAuth } from '../../context/AuthContext';
import { useCompany } from '../../context/CompanyContext';
import { formatDate, formatDateTime } from '../../utils/dateUtils';
import { exportYearlyTaxToPDF } from '../../utils/pdfExport';

interface CrystalYearlyTaxViewProps {
  initialFiscalStartYear?: number;
  initialCompanyId?: string;
  initialStationId?: string;
  initialDepartmentId?: string;
  initialGroupId?: string;
  initialSearch?: string;
  initialIncludeDraft?: boolean;
  initialOnlyTaxable?: boolean;
  initialShowKpiBand?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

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

interface FiscalMonthSlot {
  key: FiscalMonthKey;
  label: string;
  monthNum: number;
  yearOffset: 0 | 1;
}

interface YearlyTaxRow {
  serialNumber: number;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  station: string;
  department: string;
  group: string;
  designation: string;
  months: Record<FiscalMonthKey, number>;
  totalTax: number;
  hasDraftValues: boolean;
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

interface LookupOption {
  id: string;
  code?: string;
  name: string;
}

interface YearlyTaxApiResponse {
  meta: {
    companyId: string | null;
    companyName: string;
    shortCompanyName: string;
    legalName: string;
    fiscalYearId: string | null;
    fiscalStartYear: number;
    fiscalEndYear: number;
    fiscalLabel: string;
    startDate: string;
    endDate: string;
    includeDraft: boolean;
    onlyTaxable: boolean;
    finalizedPeriodsUsed: number;
    draftPeriodsUsed: number;
    generatedAt: string;
  };
  fiscalYears: FiscalYearOption[];
  stations: LookupOption[];
  departments: LookupOption[];
  groups: LookupOption[];
  monthSlots: FiscalMonthSlot[];
  rows: YearlyTaxRow[];
  grandTotals: Record<FiscalMonthKey, number>;
  grandTotalTax: number;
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

function formatTaxFigure(value: number): string {
  const rounded = Math.round(Number(value || 0));
  if (rounded === 0) return '0';
  return rounded.toLocaleString('en-US');
}

export const CrystalYearlyTaxView: React.FC<CrystalYearlyTaxViewProps> = ({
  initialFiscalStartYear,
  initialCompanyId,
  initialStationId = 'ALL',
  initialDepartmentId = 'ALL',
  initialGroupId = 'ALL',
  initialSearch,
  initialIncludeDraft,
  initialOnlyTaxable,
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
  const [stationFilter, setStationFilter] = useState<string>(initialStationId || 'ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>(initialDepartmentId || 'ALL');
  const [groupFilter, setGroupFilter] = useState<string>(initialGroupId || 'ALL');
  const [searchQuery, setSearchQuery] = useState<string>(initialSearch || '');
  const [includeDraft, setIncludeDraft] = useState<boolean>(!!initialIncludeDraft);
  const [onlyTaxable, setOnlyTaxable] = useState<boolean>(!!initialOnlyTaxable);
  const [showKpiBand, setShowKpiBand] = useState<boolean>(initialShowKpiBand);
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);

  const effectiveCompanyId =
    initialCompanyId && initialCompanyId !== 'ALL' ? initialCompanyId : selectedCompany?.id;

  const [reportData, setReportData] = useState<YearlyTaxApiResponse | null>(null);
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
      if (stationFilter !== 'ALL') params.append('stationId', stationFilter);
      if (departmentFilter !== 'ALL') params.append('departmentId', departmentFilter);
      if (groupFilter !== 'ALL') params.append('groupId', groupFilter);
      params.append('includeDraft', includeDraft ? 'true' : 'false');
      params.append('onlyTaxable', 'false');

      const url = `/api/payroll/yearly-tax-report?${params.toString()}`;
      const res = await (authFetch ? authFetch(url) : fetch(url));

      if (res.ok) {
        const json: YearlyTaxApiResponse = await res.json();
        setReportData(json);
        if (!fiscalStartYear && json?.meta?.fiscalStartYear) {
          setFiscalStartYear(String(json.meta.fiscalStartYear));
        }
      } else {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.error || 'Failed to load Employee Yearly Tax Report.');
      }
    } catch (err: any) {
      console.error('Error loading yearly tax report:', err);
      setError(err?.message || 'Network error while fetching Employee Yearly Tax Report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [effectiveCompanyId, fiscalStartYear, stationFilter, departmentFilter, groupFilter, includeDraft]);

  const monthSlots = useMemo(
    () => (reportData?.monthSlots?.length ? reportData.monthSlots : DEFAULT_MONTH_SLOTS),
    [reportData?.monthSlots]
  );

  // Apply live search & hide-zero-tax filtering client-side and recompute S# + Grand Totals
  const { visibleRows, visibleGrandTotals, visibleGrandTotalTax, taxableCount, zeroTaxCount } = useMemo(() => {
    const baseRows = reportData?.rows || [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = baseRows.filter((row) => {
      if (onlyTaxable && row.totalTax <= 0) return false;
      if (!q) return true;
      return (
        (row.employeeCode || '').toLowerCase().includes(q) ||
        (row.fullName || '').toLowerCase().includes(q) ||
        (row.designation || '').toLowerCase().includes(q) ||
        (row.department || '').toLowerCase().includes(q) ||
        (row.station || '').toLowerCase().includes(q) ||
        (row.group || '').toLowerCase().includes(q)
      );
    });

    const totals: Record<FiscalMonthKey, number> = {
      jul: 0,
      aug: 0,
      sep: 0,
      oct: 0,
      nov: 0,
      dec: 0,
      jan: 0,
      feb: 0,
      mar: 0,
      apr: 0,
      may: 0,
      jun: 0,
    };
    let overallTotal = 0;
    let taxable = 0;
    let zeroTax = 0;

    const renumbered = filtered.map((row, idx) => {
      for (const slot of monthSlots) {
        totals[slot.key] = Math.round((totals[slot.key] + (row.months[slot.key] || 0)) * 100) / 100;
      }
      overallTotal = Math.round((overallTotal + (row.totalTax || 0)) * 100) / 100;
      if (row.totalTax > 0) taxable += 1;
      else zeroTax += 1;
      return {
        ...row,
        serialNumber: idx + 1,
      };
    });

    return {
      visibleRows: renumbered,
      visibleGrandTotals: totals,
      visibleGrandTotalTax: overallTotal,
      taxableCount: taxable,
      zeroTaxCount: zeroTax,
    };
  }, [reportData?.rows, searchQuery, onlyTaxable, monthSlots]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = () => {
    if (!reportData) return;
    try {
      setExportingPDF(true);
      exportYearlyTaxToPDF({
        companyName:
          reportData.meta.companyName ||
          selectedCompany?.companyName ||
          'Continental Plastic Industries (Pvt) Ltd.',
        companyCode: selectedCompany?.companyCode || 'CPI',
        fiscalLabel: reportData.meta.fiscalLabel,
        startDate: reportData.meta.startDate,
        endDate: reportData.meta.endDate,
        includeDraft,
        rows: visibleRows,
        grandTotals: visibleGrandTotals,
        grandTotalTax: visibleGrandTotalTax,
        showKpiBand,
        showSignatures,
        generatedBy: user?.firstName || 'HR Administrator',
        filename: `Employee_Yearly_Tax_${reportData.meta.fiscalLabel.replace(/\s+/g, '_')}.pdf`,
      });
    } catch (err) {
      console.error('Yearly Tax PDF generation error:', err);
      window.print();
    } finally {
      setExportingPDF(false);
    }
  };

  const handleExportExcel = () => {
    if (!reportData) return;

    const sheetRows = visibleRows.map((row) => {
      const record: Record<string, string | number> = {
        'S#': row.serialNumber,
        Code: row.employeeCode,
        Name: row.fullName,
        Station: row.station,
        Department: row.department,
        Group: row.group,
        Designation: row.designation,
      };
      for (const slot of monthSlots) {
        record[slot.label] = Math.round(row.months[slot.key] || 0);
      }
      record.Total = Math.round(row.totalTax || 0);
      return record;
    });

    const grandRow: Record<string, string | number> = {
      'S#': '',
      Code: 'Grand Total',
      Name: `${visibleRows.length} Employees`,
      Station: '',
      Department: '',
      Group: '',
      Designation: '',
    };
    for (const slot of monthSlots) {
      grandRow[slot.label] = Math.round(visibleGrandTotals[slot.key] || 0);
    }
    grandRow.Total = Math.round(visibleGrandTotalTax || 0);
    sheetRows.push(grandRow);

    const worksheet = XLSX.utils.json_to_sheet(sheetRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Yearly Tax Report');
    XLSX.writeFile(
      workbook,
      `Employee_Yearly_Tax_${reportData.meta.fiscalLabel.replace(/\s+/g, '_')}.xlsx`
    );
  };

  const companyBadgeCode = (selectedCompany?.companyCode || 'CPI').slice(0, 4).toUpperCase();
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
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-emerald-600 text-white flex items-center gap-1">
                  <Scale className="w-3 h-3" />
                  Crystal Report Engine
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-indigo-300 border border-slate-700">
                  FORM: HR-TAX-01
                </span>
                <h1 className="text-sm font-bold tracking-tight text-white hidden sm:inline">
                  Employee Yearly Tax Report (A4 Landscape Edition)
                </h1>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Fiscal Year Income Tax Deduction Ledger (July – June) • Finalized & Optional Draft Payroll Reconciliation.
              </p>
            </div>
          </div>

          {/* Right: Customization Toggles & Output Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Layout & Data Toggles */}
            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700 text-[11px]">
              <button
                type="button"
                onClick={() => setShowKpiBand(!showKpiBand)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showKpiBand ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle top KPI summary band"
              >
                <Layers className="w-3 h-3" />
                <span>KPIs</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSignatures(!showSignatures)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showSignatures ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle 4-box institutional attestation ledger"
              >
                <FileCheck className="w-3 h-3" />
                <span>Signatures</span>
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
              title="Include tax amounts from active unposted draft payroll batches when a month is not finalized yet"
            >
              {includeDraft ? '✓ Including Drafts' : 'Include Unposted Drafts'}
            </button>

            <button
              type="button"
              aria-pressed={onlyTaxable}
              onClick={() => setOnlyTaxable((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                onlyTaxable
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
              }`}
              title="Hide employees with 0 total yearly tax"
            >
              {onlyTaxable ? '✓ Taxable Only' : 'Hide Zero-Tax Staff'}
            </button>

            <button
              type="button"
              onClick={fetchReport}
              disabled={loading}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Refresh report from payroll ledger"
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
                <label htmlFor="yearly-tax-fy-select" className="text-[11px] text-slate-400">
                  FY:
                </label>
                <select
                  id="yearly-tax-fy-select"
                  value={fiscalStartYear}
                  onChange={(e) => setFiscalStartYear(e.target.value)}
                  className="bg-transparent text-xs text-slate-200 focus:outline-none cursor-pointer font-semibold max-w-[245px]"
                >
                  {(reportData?.fiscalYears || []).map((fy) => (
                    <option key={fy.id} value={String(fy.startYear)} className="bg-slate-900 text-white">
                      {fy.fiscalYearName} ({formatDate(fy.startDate)} – {formatDate(fy.endDate)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Station */}
              <label htmlFor="yearly-tax-station-select" className="sr-only">
                Station
              </label>
              <select
                id="yearly-tax-station-select"
                value={stationFilter}
                onChange={(e) => setStationFilter(e.target.value)}
                className="bg-slate-900 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer max-w-[135px]"
              >
                <option value="ALL">All Stations</option>
                {(reportData?.stations || []).map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.code ? `${st.code} (${st.name})` : st.name}
                  </option>
                ))}
              </select>

              {/* Department */}
              <label htmlFor="yearly-tax-dept-select" className="sr-only">
                Department
              </label>
              <select
                id="yearly-tax-dept-select"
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

              {/* Group */}
              <label htmlFor="yearly-tax-group-select" className="sr-only">
                Group
              </label>
              <select
                id="yearly-tax-group-select"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="bg-slate-900 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer max-w-[120px]"
              >
                <option value="ALL">All Groups</option>
                {(reportData?.groups || []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Search */}
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <label htmlFor="yearly-tax-search-input" className="sr-only">
                Search employee code or name
              </label>
              <input
                id="yearly-tax-search-input"
                type="text"
                placeholder="Search Code or Name..."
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
            <h2 className="text-sm font-bold text-slate-800">Generating Employee Yearly Tax Report...</h2>
            <p className="text-xs text-slate-500">
              Aggregating fiscal year (July – June) payroll tax deductions across monthly salary registers.
            </p>
          </div>
        ) : error ? (
          <div className="w-full bg-white p-12 rounded-xl border border-rose-200 shadow-sm text-center space-y-3 my-8">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <h2 className="text-sm font-bold text-slate-800">Unable to Load Yearly Tax Report</h2>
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
            id="crystal-yearly-tax-print-sheet"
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
                          Enterprise Human Resource Directorate • Taxation &amp; Statutory Payroll Foundation
                        </span>
                      </div>
                    </div>
                    <div className="pt-1.5 flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-extrabold uppercase tracking-wide text-indigo-950 flex items-center gap-1.5">
                        <Scale className="w-4 h-4 text-indigo-600" />
                        <span>YEARLY TAX REPORT</span>
                      </h2>
                      <span className="text-[10px] font-semibold text-slate-500 font-mono">
                        [FISCAL YEAR: {reportData?.meta?.fiscalLabel} • {formatDate(reportData?.meta?.startDate || '')} TO {formatDate(reportData?.meta?.endDate || '')}{includeDraft ? ' • INCL. DRAFT BATCHES' : ''}]
                      </span>
                    </div>
                  </div>

                  {/* Right: Document Control Box */}
                  <div className="border border-slate-300 bg-slate-50/90 p-2 rounded text-[10px] text-right shrink-0 space-y-0.5 font-mono shadow-2xs">
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Doc Form:</span>
                      <strong className="text-slate-900 font-bold">HR-TAX-01 (v1.0)</strong>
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
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-slate-500 uppercase block tracking-wider">
                      Staff Covered
                    </span>
                    <strong className="text-sm font-black text-slate-900 block mt-0.5">
                      {visibleRows.length} Employees
                    </strong>
                    <span className="text-[9px] text-slate-500 block">
                      {taxableCount} Taxable • {zeroTaxCount} Zero-Tax
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-slate-500 uppercase block tracking-wider">
                      Fiscal Year Span
                    </span>
                    <strong className="text-sm font-black text-slate-900 block mt-0.5">
                      {reportData.meta.fiscalLabel}
                    </strong>
                    <span className="text-[9px] text-indigo-700 font-semibold block">
                      {formatDate(reportData.meta.startDate)} – {formatDate(reportData.meta.endDate)}
                    </span>
                  </div>

                  <div className="bg-indigo-50/70 border border-indigo-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-indigo-800 uppercase block tracking-wider">
                      Payroll Cycles Aggregated
                    </span>
                    <strong className="text-sm font-black text-indigo-950 block mt-0.5">
                      {reportData.meta.finalizedPeriodsUsed} Finalized Months
                    </strong>
                    <span className="text-[9px] text-indigo-700 font-medium block">
                      {includeDraft
                        ? `${reportData.meta.draftPeriodsUsed} Draft Period(s) Included`
                        : 'Finalized Payroll Only'}
                    </span>
                  </div>

                  <div className="bg-emerald-50/70 border border-emerald-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-emerald-800 uppercase block tracking-wider">
                      Grand Total Tax Deducted
                    </span>
                    <strong className="text-sm font-black text-emerald-900 font-mono block mt-0.5">
                      PKR {formatTaxFigure(visibleGrandTotalTax)}
                    </strong>
                    <span className="text-[9px] text-emerald-700 font-medium block">
                      Cumulative Fiscal Deduction
                    </span>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------------ */}
              {/* 3. 17-COLUMN FISCAL YEAR TAX LEDGER TABLE                          */}
              {/* ------------------------------------------------------------------ */}
              <div className="border border-slate-300 rounded overflow-x-auto print:overflow-visible shadow-xs">
                <table className="w-full text-left border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-slate-900 text-white font-bold uppercase text-[9px] tracking-tight border-b border-slate-800">
                      <th className="py-2 px-1 text-center w-6 whitespace-nowrap">S#</th>
                      <th className="py-2 px-1.5 whitespace-nowrap">Code</th>
                      <th className="py-2 px-1.5 whitespace-nowrap w-[105px]">Name</th>
                      <th className="py-2 px-1.5 whitespace-nowrap w-[165px]">Detail</th>
                      {monthSlots.map((slot) => (
                        <th key={slot.key} className="py-2 px-1 text-right whitespace-nowrap">
                          {slot.label}
                        </th>
                      ))}
                      <th className="py-2 px-1.5 text-right whitespace-nowrap text-emerald-300">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {visibleRows.length === 0 ? (
                      <tr>
                        <td colSpan={17} className="py-10 text-center text-slate-500 italic">
                          No active employee tax records match the selected fiscal year and filters.
                        </td>
                      </tr>
                    ) : (
                      visibleRows.map((row, idx) => (
                        <tr
                          key={row.employeeId}
                          className={`hover:bg-slate-50/80 transition-colors align-top ${
                            idx % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'
                          }`}
                        >
                          <td className="py-2 px-1 text-center text-slate-500 font-mono text-[9.5px]">
                            {row.serialNumber}
                          </td>
                          <td className="py-2 px-1.5 whitespace-nowrap">
                            <span className="inline-block px-1 py-0.5 rounded font-mono font-bold text-[9.5px] bg-indigo-50 text-indigo-900 border border-indigo-200">
                              {row.employeeCode || '—'}
                            </span>
                          </td>
                          <td className="py-2 px-1.5 font-bold text-slate-900 leading-tight text-[10px]">
                            {row.fullName || '—'}
                          </td>
                          <td className="py-2 px-1.5 text-[9.5px] leading-[1.3] text-slate-700">
                            <div>
                              <span className="font-semibold text-slate-900">Station :</span> {row.station || '—'}
                            </div>
                            <div>
                              <span className="font-semibold text-slate-900">Department :</span> {row.department || '—'}
                            </div>
                            <div>
                              <span className="font-semibold text-slate-900">Group :</span> {row.group || '—'}
                            </div>
                            <div>
                              <span className="font-semibold text-slate-900">Designation :</span> {row.designation || '—'}
                            </div>
                          </td>
                          {monthSlots.map((slot) => {
                            const amt = row.months[slot.key] || 0;
                            return (
                              <td
                                key={slot.key}
                                className={`py-2 px-1 text-right font-mono tabular-nums whitespace-nowrap text-[10px] ${
                                  amt > 0 ? 'text-slate-900 font-semibold' : 'text-slate-400'
                                }`}
                              >
                                {formatTaxFigure(amt)}
                              </td>
                            );
                          })}
                          <td className="py-2 px-1.5 text-right font-mono tabular-nums font-black text-indigo-950 whitespace-nowrap text-[10px]">
                            {formatTaxFigure(row.totalTax)}
                            {row.hasDraftValues && (
                              <span
                                className="ml-0.5 text-[9px] text-amber-700 font-sans print:hidden"
                                title="Includes draft payroll figures"
                              >
                                *
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {visibleRows.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-200/90 font-black text-slate-950 border-t-2 border-slate-900 text-[10px]">
                        <td colSpan={4} className="py-2 px-2 text-left uppercase tracking-wide">
                          Grand Total ({visibleRows.length} Staff)
                        </td>
                        {monthSlots.map((slot) => (
                          <td
                            key={slot.key}
                            className="py-2 px-1 text-right font-mono tabular-nums whitespace-nowrap"
                          >
                            {formatTaxFigure(visibleGrandTotals[slot.key])}
                          </td>
                        ))}
                        <td className="py-2 px-1.5 text-right font-mono tabular-nums text-emerald-900 whitespace-nowrap">
                          {formatTaxFigure(visibleGrandTotalTax)}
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
                    <span>Institutional Attestation &amp; Formal Tax Sign-Off Ledger</span>
                    <span>Document Form: HR-TAX-01 • Classification: Strictly Confidential</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Prepared By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">HR Payroll &amp; Tax Operations</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Payroll Officer Signature &amp; Date</span>
                      </div>
                    </div>

                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Checked By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">Accounts &amp; Statutory Tax Desk</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Tax Accountant Signature</span>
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
                <span>System: HRMS Enterprise Edition (Crystal Yearly Tax Engine)</span>
                <span>Ref: CPI-HR-TAX-01</span>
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
              #crystal-yearly-tax-print-sheet {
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
