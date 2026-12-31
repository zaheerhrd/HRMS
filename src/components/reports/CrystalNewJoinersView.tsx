import React, { useState, useEffect, useCallback } from 'react';
import { ReportPdfDownloadButton } from './ReportPdfDownloadButton';
import * as XLSX from '../../utils/excelAdapter.ts';
import {
  ArrowLeft,
  Download,
  Printer,
  RefreshCw,
  Search,
  Building2,
  Calendar,
  MapPin,
  Loader2,
  Filter,
  Users,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  type NewJoinerRow,
  type NewJoinersSummary,
  buildNewJoinersExcelMatrix,
  buildNewJoinersSummaryExcelMatrix,
  formatEmploymentStatusLabel,
  formatJoinDate,
  getDefaultNewJoinersRange,
} from '../../utils/newJoinersReport';

interface NewJoinersMeta {
  formCode: string;
  title: string;
  fromDate: string;
  toDate: string;
  companyId: string | null;
  companyName: string;
  canViewSalary: boolean;
  includeSalary: boolean;
  generatedAt: string;
}

interface NewJoinersPayload {
  meta: NewJoinersMeta;
  companies: { id: string; companyName: string; companyCode?: string }[];
  departments: { id: string; departmentName: string }[];
  locations: { id: string; locationName: string }[];
  grades: { id: string; gradeName: string }[];
  rows: NewJoinerRow[];
  summary: NewJoinersSummary;
}

export interface CrystalNewJoinersViewProps {
  initialFromDate?: string;
  initialToDate?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialLocationId?: string;
  initialGradeId?: string;
  initialEmploymentStatus?: string;
  initialGender?: string;
  initialSearch?: string;
  initialShowSalary?: boolean;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalNewJoinersView: React.FC<CrystalNewJoinersViewProps> = ({
  initialFromDate,
  initialToDate,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialLocationId = 'ALL',
  initialGradeId = 'ALL',
  initialEmploymentStatus = 'ALL',
  initialGender = 'ALL',
  initialSearch = '',
  initialShowSalary = false,
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const defaultRange = getDefaultNewJoinersRange();

  const [fromDate, setFromDate] = useState<string>(initialFromDate || defaultRange.fromDate);
  const [toDate, setToDate] = useState<string>(initialToDate || defaultRange.toDate);
  const [companyId, setCompanyId] = useState<string>(initialCompanyId || '');
  const [departmentId, setDepartmentId] = useState<string>(initialDepartmentId || 'ALL');
  const [locationId, setLocationId] = useState<string>(initialLocationId || 'ALL');
  const [gradeId, setGradeId] = useState<string>(initialGradeId || 'ALL');
  const [employmentStatus, setEmploymentStatus] = useState<string>(initialEmploymentStatus || 'ALL');
  const [gender, setGender] = useState<string>(initialGender || 'ALL');
  const [search, setSearch] = useState<string>(initialSearch || '');
  const [showSalary, setShowSalary] = useState<boolean>(initialShowSalary);
  const [showKpi, setShowKpi] = useState<boolean>(initialShowKpi);
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);

  const [data, setData] = useState<NewJoinersPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);
      if (companyId) params.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') params.set('departmentId', departmentId);
      if (locationId && locationId !== 'ALL') params.set('locationId', locationId);
      if (gradeId && gradeId !== 'ALL') params.set('gradeId', gradeId);
      if (employmentStatus && employmentStatus !== 'ALL') params.set('employmentStatus', employmentStatus);
      if (gender && gender !== 'ALL') params.set('gender', gender);
      if (search.trim()) params.set('search', search.trim());
      params.set('showSalary', showSalary ? 'true' : 'false');

      const res = await authFetch(`/api/employees/reports/new-joiners?${params.toString()}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Failed to load New Joiners Report');
      }
      const json: NewJoinersPayload = await res.json();
      setData(json);
    } catch (err: any) {
      setError(err?.message || 'Unable to fetch New Joiners Report.');
    } finally {
      setLoading(false);
    }
  }, [
    authFetch,
    fromDate,
    toDate,
    companyId,
    departmentId,
    locationId,
    gradeId,
    employmentStatus,
    gender,
    search,
    showSalary,
  ]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleCompanyChange = (nextCompanyId: string) => {
    setCompanyId(nextCompanyId);
    setDepartmentId('ALL');
    setLocationId('ALL');
    setGradeId('ALL');
  };

  const canDisplaySalary = Boolean(showSalary && data?.meta.canViewSalary);

  const handleExportExcel = () => {
    if (!data) return;
    const companyName = data.meta.companyName || 'All Companies';
    const subtitle = `New Joiners Report — ${formatJoinDate(data.meta.fromDate)} to ${formatJoinDate(
      data.meta.toDate
    )}`;

    const matrix = buildNewJoinersExcelMatrix(
      companyName,
      subtitle,
      data.rows,
      data.summary,
      canDisplaySalary
    );
    const ws = XLSX.utils.aoa_to_sheet(matrix);
    const colCount = matrix[2]?.length || 1;
    const lastRow = matrix.length;

    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
    ];
    ws['!cols'] = [
      { wch: 7 },  // Sr. No.
      { wch: 11 }, // Emp. ID
      { wch: 24 }, // Employee Name
      { wch: 22 }, // Father's Name
      { wch: 17 }, // CNIC
      { wch: 9 },  // Gender
      { wch: 13 }, // Joining Date
      { wch: 18 }, // Department
      { wch: 20 }, // Designation
      { wch: 18 }, // Location
      { wch: 12 }, // Grade
      { wch: 16 }, // Employment Type
      { wch: 20 }, // Reporting To
      { wch: 15 }, // Mobile No.
      { wch: 26 }, // Email
      { wch: 14 }, // Status
      ...(canDisplaySalary ? [{ wch: 16 }, { wch: 16 }] : []),
    ];

    for (let r = 3; r < lastRow; r++) {
      // Force Emp. ID (1), CNIC (4), Mobile No. (13) as text to keep leading zeros intact
      for (const textColIdx of [1, 4, 13]) {
        if (r >= lastRow - 1) continue;
        const ref = XLSX.utils.encode_cell({ r, c: textColIdx });
        if (ws[ref]) {
          ws[ref].t = 's';
          ws[ref].v = String(ws[ref].v ?? '');
          ws[ref].z = '@';
        }
      }
      if (canDisplaySalary) {
        for (const salIdx of [16, 17]) {
          const ref = XLSX.utils.encode_cell({ r, c: salIdx });
          if (ws[ref] && typeof ws[ref].v === 'number') {
            ws[ref].z = '#,##0';
          }
        }
      }
    }

    const endColLetter = XLSX.utils.encode_col(colCount - 1);
    ws['!autofilter'] = { ref: `A3:${endColLetter}${Math.max(3, lastRow - 1)}` };

    const summaryMatrix = buildNewJoinersSummaryExcelMatrix(
      companyName,
      `${subtitle} — Summary`,
      data.summary
    );
    const summaryWs = XLSX.utils.aoa_to_sheet(summaryMatrix);
    summaryWs['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 1 } },
    ];
    summaryWs['!cols'] = [{ wch: 28 }, { wch: 14 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'New Joiners');
    XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary');

    const safeComp = companyName
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 22);
    const safeRange = `${data.meta.fromDate}_to_${data.meta.toDate}`.replace(/[^0-9a-zA-Z_-]/g, '');
    XLSX.writeFile(wb, `New_Joiners_Report_${safeComp}_${safeRange}.xlsx`);
  };

  const handlePrint = () => {
    window.print();
  };

  const rows = data?.rows || [];
  const summary: NewJoinersSummary = data?.summary || {
    totalJoiners: 0,
    probationCount: 0,
    confirmedOrActiveCount: 0,
    separatedCount: 0,
    maleCount: 0,
    femaleCount: 0,
    otherGenderCount: 0,
    departmentCount: 0,
    totalBasicSalary: 0,
    totalGrossSalary: 0,
    averageGrossSalary: 0,
    byDepartment: [],
    byMonth: [],
  };

  const companyHeading = data?.meta.companyName || 'ALL OPERATING ENTITIES';
  const dateSubtitle = `${formatJoinDate(data?.meta.fromDate || fromDate)} to ${formatJoinDate(
    data?.meta.toDate || toDate
  )}`;

  const statusBadgeCls = (st: string) => {
    if (st === 'PROBATION') return 'bg-amber-100 text-amber-800 border-amber-300';
    if (st === 'CONFIRMED' || st === 'ACTIVE') return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    if (['RESIGNED', 'TERMINATED', 'RETIRED', 'INACTIVE', 'FORMER_EMPLOYEE'].includes(st)) {
      return 'bg-rose-100 text-rose-800 border-rose-300';
    }
    return 'bg-slate-100 text-slate-700 border-slate-300';
  };

  return (
    <div className="space-y-4">
      {/* Control Toolbar (hidden in print) */}
      <div className="bg-slate-900 text-white rounded-xl p-4 shadow-sm border border-slate-800 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">New Joiners Report</h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  HR-NJR-01
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Register of employees who joined within the selected date range with department, location, and onboarding status details
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchReport}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!data || rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel (.xlsx)
            </button>
            <ReportPdfDownloadButton
              targetId="crystal-new-joiners-print-sheet"
              title="New_Joiners_Report"
              filenameSuffix={`${fromDate}_to_${toDate}`}
              companyName={companyHeading}
              orientation="landscape"
              variant="dark"
              disabled={!data || rows.length === 0}
            />
            <button
              type="button"
              onClick={handlePrint}
              disabled={!data || rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
          </div>
        </div>

        {/* Inline Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-2.5 pt-2 border-t border-slate-800">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="njr-from-date"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Calendar className="w-3 h-3" /> From Date
            </label>
            <input
              id="njr-from-date"
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="njr-to-date"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Calendar className="w-3 h-3" /> To Date
            </label>
            <input
              id="njr-to-date"
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="njr-company-select"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Building2 className="w-3 h-3" /> Company
            </label>
            <select
              id="njr-company-select"
              value={companyId}
              onChange={(e) => handleCompanyChange(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              <option value="">All Companies</option>
              {(data?.companies || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="njr-dept-select"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Filter className="w-3 h-3" /> Department
            </label>
            <select
              id="njr-dept-select"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              <option value="ALL">All Departments</option>
              {(data?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="njr-location-select"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <MapPin className="w-3 h-3" /> Location
            </label>
            <select
              id="njr-location-select"
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              <option value="ALL">All Locations</option>
              {(data?.locations || []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.locationName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="njr-status-select"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <UserCheck className="w-3 h-3" /> Status
            </label>
            <select
              id="njr-status-select"
              value={employmentStatus}
              onChange={(e) => setEmploymentStatus(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              <option value="ALL">All Statuses</option>
              <option value="PROBATION">Probation</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="ACTIVE">Active</option>
              <option value="NOTICE_PERIOD">Notice Period</option>
              <option value="RESIGNED">Resigned</option>
              <option value="TERMINATED">Terminated</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="njr-gender-select"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Users className="w-3 h-3" /> Gender
            </label>
            <select
              id="njr-gender-select"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              <option value="ALL">All Genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="njr-search-input"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Search className="w-3 h-3" /> Search
            </label>
            <input
              id="njr-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ID, Name, CNIC, Phone..."
              className="bg-slate-800 border border-slate-700 text-slate-100 placeholder-slate-500 rounded-lg px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-[11px] pt-1">
          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showSalary}
              onChange={(e) => setShowSalary(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 accent-emerald-500"
            />
            <span>Include salary columns</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showKpi}
              onChange={(e) => setShowKpi(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 accent-indigo-500"
            />
            <span>Show KPI summary</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showSignatures}
              onChange={(e) => setShowSignatures(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 accent-indigo-500"
            />
            <span>Include sign-off block</span>
          </label>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs font-medium print:hidden">
          {error}
        </div>
      )}

      {/* Printable & On-Screen Official New Joiners Sheet */}
      <div
        id="crystal-new-joiners-print-sheet"
        className="bg-white border border-slate-300 rounded-lg shadow-xs overflow-hidden print:border-none print:shadow-none print:rounded-none"
      >
        <div className="text-center px-6 pt-5 pb-3 border-b border-slate-300 bg-white">
          <h1 className="text-lg font-extrabold text-slate-900 tracking-wide uppercase">
            {companyHeading.toUpperCase()}
          </h1>
          <p className="text-xs font-semibold text-slate-800 mt-0.5">New Joiners Report (HR-NJR-01)</p>
          <p className="text-[11px] text-slate-600 mt-0.5">Joining Period: {dateSubtitle}</p>
        </div>

        {/* KPI Summary Strip */}
        {showKpi && !loading && data && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 px-4 py-3 bg-slate-50 border-b border-slate-200">
            <div className="bg-slate-900 border border-slate-900 rounded-md px-3 py-2 text-white">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Total New Joiners
              </div>
              <div className="text-base font-bold tabular-nums mt-0.5">
                {summary.totalJoiners.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-300">
                {summary.departmentCount} department{summary.departmentCount === 1 ? '' : 's'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                On Probation
              </div>
              <div className="text-base font-bold text-amber-700 tabular-nums mt-0.5">
                {summary.probationCount.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500">Awaiting confirmation</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Confirmed / Active
              </div>
              <div className="text-base font-bold text-emerald-700 tabular-nums mt-0.5">
                {summary.confirmedOrActiveCount.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500">
                {summary.separatedCount} separated
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Gender Split
              </div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {summary.maleCount} M / {summary.femaleCount} F
              </div>
              <div className="text-[10px] text-slate-500">
                {summary.otherGenderCount > 0 ? `${summary.otherGenderCount} other` : 'Active headcount'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md px-3 py-2 col-span-2 sm:col-span-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {canDisplaySalary ? 'Total Gross Salary' : 'Top Department'}
              </div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5 truncate">
                {canDisplaySalary
                  ? summary.totalGrossSalary.toLocaleString()
                  : summary.byDepartment[0]?.label || '—'}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                {canDisplaySalary
                  ? `Avg: ${summary.averageGrossSalary.toLocaleString()}`
                  : summary.byDepartment[0]
                  ? `${summary.byDepartment[0].count} joiner${summary.byDepartment[0].count === 1 ? '' : 's'}`
                  : 'No records'}
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600" />
            <span>Loading New Joiners Report...</span>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse text-[10.5px] text-slate-900">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-900">
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-center w-8">Sr.</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left whitespace-nowrap">Emp. ID</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Employee Name</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Father&apos;s Name</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left whitespace-nowrap">CNIC</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-center">Gender</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-center whitespace-nowrap">Joining Date</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Department</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Designation</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Location</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-center">Grade</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Type</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Reporting To</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left whitespace-nowrap">Mobile No.</th>
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-center">Status</th>
                    {canDisplaySalary && (
                      <>
                        <th className="border border-slate-400 px-1.5 py-2 font-bold text-right">Basic</th>
                        <th className="border border-slate-400 px-1.5 py-2 font-bold text-right bg-slate-200/70">Gross</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={15 + (canDisplaySalary ? 2 : 0)}
                        className="border border-slate-300 py-10 text-center text-slate-500"
                      >
                        No new joiners found between {dateSubtitle} for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80">
                        <td className="border border-slate-300 px-1.5 py-1 text-center tabular-nums">{r.srNo}</td>
                        <td className="border border-slate-300 px-1.5 py-1 text-left font-mono whitespace-nowrap">
                          {r.empId}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap font-medium">
                          {r.fullName}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                          {r.fatherName}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-left font-mono whitespace-nowrap">
                          {r.cnic || '—'}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-center">{r.gender}</td>
                        <td className="border border-slate-300 px-1.5 py-1 text-center whitespace-nowrap tabular-nums">
                          {r.joiningDateLabel}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                          {r.departmentName}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                          {r.designationName}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                          {r.locationName}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-center whitespace-nowrap">
                          {r.gradeName}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                          {r.employmentTypeName}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                          {r.reportingManagerName}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-left font-mono whitespace-nowrap">
                          {r.mobileNumber || '—'}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold border ${statusBadgeCls(
                              r.employmentStatus
                            )}`}
                          >
                            {formatEmploymentStatusLabel(r.employmentStatus)}
                          </span>
                        </td>
                        {canDisplaySalary && (
                          <>
                            <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums whitespace-nowrap">
                              {r.basicSalary.toLocaleString()}
                            </td>
                            <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums font-semibold bg-slate-50 whitespace-nowrap">
                              {r.grossSalary.toLocaleString()}
                            </td>
                          </>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-200 font-bold text-slate-900">
                      <td colSpan={15} className="border border-slate-400 px-2 py-1.5 text-right">
                        Total New Joiners: {summary.totalJoiners}
                      </td>
                      {canDisplaySalary && (
                        <>
                          <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                            {summary.totalBasicSalary.toLocaleString()}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                            {summary.totalGrossSalary.toLocaleString()}
                          </td>
                        </>
                      )}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Department & Month Breakdown */}
            {rows.length > 0 && (summary.byDepartment.length > 0 || summary.byMonth.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-4 py-3 border-t border-slate-200 bg-slate-50/70">
                <div>
                  <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Department-wise Joiners
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {summary.byDepartment.map((d) => (
                      <span
                        key={d.label}
                        className="inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded px-2 py-0.5 text-[10.5px] text-slate-800"
                      >
                        <span className="font-medium">{d.label}</span>
                        <span className="font-bold tabular-nums text-slate-900">{d.count}</span>
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Month-wise Joiners
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {summary.byMonth.map((m) => (
                      <span
                        key={m.label}
                        className="inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded px-2 py-0.5 text-[10.5px] text-slate-800"
                      >
                        <span className="font-medium">{m.label}</span>
                        <span className="font-bold tabular-nums text-slate-900">{m.count}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Institutional Sign-off Block */}
            {showSignatures && rows.length > 0 && (
              <div className="grid grid-cols-3 gap-8 px-8 pt-10 pb-6 border-t border-slate-200 bg-white">
                {['Prepared By (HR)', 'Verified By (HR Manager)', 'Approved By (GM / Director)'].map((role) => (
                  <div key={role} className="text-center">
                    <div className="border-t border-slate-700 pt-1.5 text-[10px] font-semibold text-slate-700 uppercase tracking-wider">
                      {role}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
