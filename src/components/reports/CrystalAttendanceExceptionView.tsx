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
  AlertCircle,
  Loader2,
  Filter,
  Clock,
  LogOut,
  Fingerprint,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  type AttendanceExceptionEmployeeSummary,
  type AttendanceExceptionRow,
  type AttendanceExceptionTotals,
  type AttendanceExceptionType,
  buildExceptionDetailMatrix,
  buildExceptionSummaryMatrix,
} from '../../utils/attendanceExceptionReport';
import { formatDate, formatDateRange, formatDateTime } from '../../utils/dateUtils';

interface ExceptionPayload {
  meta: {
    formCode: string;
    title: string;
    type: AttendanceExceptionType;
    fromDate: string;
    toDate: string;
    companyId: string | null;
    companyName: string;
    minMinutes: number;
    missingType: string;
    generatedAt: string;
  };
  companies: { id: string; companyName: string; companyCode?: string }[];
  departments: { id: string; departmentName: string }[];
  shifts: { id: string; shiftName: string; shiftCode?: string }[];
  rows: AttendanceExceptionRow[];
  employeeSummaries: AttendanceExceptionEmployeeSummary[];
  totals: AttendanceExceptionTotals;
}

export interface CrystalAttendanceExceptionViewProps {
  variant: 'late' | 'early' | 'missing';
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialShiftId?: string;
  initialFromDate?: string;
  initialToDate?: string;
  initialMinMinutes?: number;
  initialMissingType?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

function getDefaultRange() {
  const now = new Date();
  return {
    from: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10),
    to: now.toISOString().slice(0, 10),
  };
}

const VARIANT_META: Record<
  'late' | 'early' | 'missing',
  {
    apiType: AttendanceExceptionType;
    formCode: string;
    title: string;
    subtitle: string;
    minuteLabel: string;
    filePrefix: string;
  }
> = {
  late: {
    apiType: 'LATE',
    formCode: 'HR-LAT-01',
    title: 'Late Coming Report',
    subtitle: 'Punctuality & Late Arrival Exception Register',
    minuteLabel: 'Late (Min)',
    filePrefix: 'Late_Coming_Report',
  },
  early: {
    apiType: 'EARLY',
    formCode: 'HR-ERL-01',
    title: 'Early Leaving Report',
    subtitle: 'Early Departure Exception Register',
    minuteLabel: 'Early (Min)',
    filePrefix: 'Early_Leaving_Report',
  },
  missing: {
    apiType: 'MISSING_PUNCH',
    formCode: 'HR-MSP-01',
    title: 'Missing Punch Report',
    subtitle: 'Incomplete Biometric / Attendance Punch Exception Register',
    minuteLabel: 'Missing Type',
    filePrefix: 'Missing_Punch_Report',
  },
};

export const CrystalAttendanceExceptionView: React.FC<CrystalAttendanceExceptionViewProps> = ({
  variant,
  initialCompanyId = '',
  initialDepartmentId = 'ALL',
  initialShiftId = 'ALL',
  initialFromDate,
  initialToDate,
  initialMinMinutes = 0,
  initialMissingType = 'ALL',
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const cfg = VARIANT_META[variant];
  const { authFetch, currentUser } = useAuth();
  const def = getDefaultRange();

  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [shiftId, setShiftId] = useState(initialShiftId || 'ALL');
  const [fromDate, setFromDate] = useState(initialFromDate || def.from);
  const [toDate, setToDate] = useState(initialToDate || def.to);
  const [minMinutes, setMinMinutes] = useState(String(initialMinMinutes || 0));
  const [missingType, setMissingType] = useState(initialMissingType || 'ALL');
  const [search, setSearch] = useState(initialSearch);
  const [viewMode, setViewMode] = useState<'detail' | 'summary'>('detail');
  const [data, setData] = useState<ExceptionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set('type', cfg.apiType);
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (shiftId && shiftId !== 'ALL') qs.set('shiftId', shiftId);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (variant !== 'missing' && Number(minMinutes) > 0) qs.set('minMinutes', minMinutes);
      if (variant === 'missing' && missingType !== 'ALL') qs.set('missingType', missingType);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/attendance/reports/exceptions?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to load ${cfg.title}`);
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, cfg.apiType, cfg.title, companyId, departmentId, shiftId, fromDate, toDate, variant, minMinutes, missingType, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const companyTitle = data.meta.companyName || 'Consolidated Packaging Industries Ltd.';
    const subtitle = `${cfg.title} (Form ${cfg.formCode}) | ${formatDateRange(data.meta.fromDate, data.meta.toDate)}`;

    const detailMatrix = buildExceptionDetailMatrix(companyTitle, subtitle, cfg.apiType, data.rows, data.totals);
    const summaryMatrix = buildExceptionSummaryMatrix(companyTitle, subtitle, cfg.apiType, data.employeeSummaries, data.totals);

    const wb = XLSX.utils.book_new();
    const wsDetail = XLSX.utils.aoa_to_sheet(detailMatrix);
    wsDetail['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 10 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 10 } },
    ];
    wsDetail['!cols'] = [
      { wch: 6 }, { wch: 12 }, { wch: 11 }, { wch: 11 }, { wch: 22 },
      { wch: 16 }, { wch: 14 }, { wch: 11 }, { wch: 11 }, { wch: 18 }, { wch: 22 },
    ];
    const dRange = XLSX.utils.decode_range(wsDetail['!ref'] || 'A1');
    for (let r = 3; r <= dRange.e.r; r++) {
      const ref = XLSX.utils.encode_cell({ r, c: 3 });
      if (wsDetail[ref] && wsDetail[ref].v !== '') {
        wsDetail[ref].t = 's';
        wsDetail[ref].v = String(wsDetail[ref].v);
        wsDetail[ref].z = '@';
      }
    }
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Detailed Log');

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryMatrix);
    wsSummary['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 9 } },
    ];
    wsSummary['!cols'] = [
      { wch: 6 }, { wch: 11 }, { wch: 22 }, { wch: 16 }, { wch: 14 },
      { wch: 13 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Employee Summary');

    XLSX.writeFile(wb, `${cfg.filePrefix}_${formatDate(data.meta.fromDate)}_${formatDate(data.meta.toDate)}.xlsx`);
  };

  const Icon = variant === 'late' ? Clock : variant === 'early' ? LogOut : Fingerprint;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <div className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 print:hidden">
        <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            <div className="flex items-center gap-2">
              <Icon className="w-4 h-4 text-slate-700" />
              <span className="text-sm font-semibold text-slate-900">{cfg.title}</span>
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                {cfg.formCode}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden text-xs">
              <button
                onClick={() => setViewMode('detail')}
                className={`px-2.5 py-1.5 font-medium ${viewMode === 'detail' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                Detail Log
              </button>
              <button
                onClick={() => setViewMode('summary')}
                className={`px-2.5 py-1.5 font-medium ${viewMode === 'summary' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                Employee Summary
              </button>
            </div>
            <button
              onClick={fetchData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={handleExportExcel}
              disabled={!data || data.rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel
            </button>
            <ReportPdfDownloadButton
              targetId="crystal-attendance-exception-print-sheet"
              title={cfg.title}
              filenameSuffix={`${formatDate(fromDate)}_to_${formatDate(toDate)}`}
              companyName={data?.meta?.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
              orientation="landscape"
              disabled={!data}
            />
            <button
              onClick={() => window.print()}
              disabled={!data}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
          </div>
        </div>

        <div className="max-w-[1400px] mx-auto mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
          <label className="inline-flex items-center gap-1 text-slate-600">
            From
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
            />
          </label>
          <label className="inline-flex items-center gap-1 text-slate-600">
            To
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
            />
          </label>
          <select
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="">All Companies</option>
            {(data?.companies || []).map((c) => (
              <option key={c.id} value={c.id}>{c.companyName}</option>
            ))}
          </select>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="ALL">All Departments</option>
            {(data?.departments || []).map((d) => (
              <option key={d.id} value={d.id}>{d.departmentName}</option>
            ))}
          </select>
          <select
            value={shiftId}
            onChange={(e) => setShiftId(e.target.value)}
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="ALL">All Shifts</option>
            {(data?.shifts || []).map((s) => (
              <option key={s.id} value={s.id}>{s.shiftName}</option>
            ))}
          </select>
          {variant === 'missing' ? (
            <select
              value={missingType}
              onChange={(e) => setMissingType(e.target.value)}
              className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
            >
              <option value="ALL">All Missing Types</option>
              <option value="MISSING_IN">Missing Check-In</option>
              <option value="MISSING_OUT">Missing Check-Out</option>
              <option value="BOTH_MISSING">Both Punches Missing</option>
            </select>
          ) : (
            <label className="inline-flex items-center gap-1 text-slate-600">
              Min Min
              <input
                type="number"
                min={0}
                value={minMinutes}
                onChange={(e) => setMinMinutes(e.target.value)}
                className="w-16 border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800 font-mono"
              />
            </label>
          )}
          <div className="relative flex-1 min-w-[160px] max-w-[240px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, dept..."
              className="w-full border border-slate-300 rounded-md pl-7 pr-2 py-1 bg-white text-slate-800"
            />
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-6 print:p-0">
        {loading && !data ? (
          <div className="max-w-[1400px] mx-auto bg-white rounded-lg border border-slate-200 p-16 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-500 mx-auto mb-2" />
            <p className="text-sm text-slate-600">Generating {cfg.title}...</p>
          </div>
        ) : error ? (
          <div className="max-w-[1400px] mx-auto bg-white rounded-lg border border-red-200 p-10 text-center">
            <AlertCircle className="w-6 h-6 text-red-600 mx-auto mb-2" />
            <p className="text-sm text-red-700 font-medium">{error}</p>
          </div>
        ) : data ? (
          <div
            id="crystal-attendance-exception-print-sheet"
            className="max-w-[1400px] mx-auto bg-white border border-slate-300 shadow-sm print:shadow-none print:border-0"
          >
            <div className="px-6 py-4 border-b-2 border-slate-900 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 uppercase tracking-wider font-semibold">
                  <Building2 className="w-3.5 h-3.5" />
                  {data.meta.companyName}
                </div>
                <h1 className="text-lg font-bold text-slate-900 tracking-tight mt-0.5">
                  {cfg.title}
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  {cfg.subtitle} • {formatDateRange(data.meta.fromDate, data.meta.toDate)}
                </p>
              </div>
              <div className="text-right text-[11px] text-slate-600 font-mono">
                <div className="font-bold text-slate-900">Form: {cfg.formCode}</div>
                <div>Generated: {formatDateTime(data.meta.generatedAt)}</div>
                <div>By: {currentUser?.fullName || 'HR Officer'}</div>
              </div>
            </div>

            {initialShowKpi && (
              <div className="grid grid-cols-2 sm:grid-cols-5 border-b border-slate-200 divide-x divide-slate-200 bg-slate-50">
                <div className="p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Total Incidents</div>
                  <div className="text-lg font-bold font-mono text-slate-900">{data.totals.totalRecords}</div>
                </div>
                <div className="p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Employees Affected</div>
                  <div className="text-lg font-bold font-mono text-slate-900">{data.totals.uniqueEmployees}</div>
                </div>
                {variant === 'missing' ? (
                  <>
                    <div className="p-3">
                      <div className="text-[10px] uppercase tracking-wider text-amber-700 font-semibold">Missing Check-In</div>
                      <div className="text-lg font-bold font-mono text-amber-700">{data.totals.missingInCount}</div>
                    </div>
                    <div className="p-3">
                      <div className="text-[10px] uppercase tracking-wider text-rose-700 font-semibold">Missing Check-Out</div>
                      <div className="text-lg font-bold font-mono text-rose-700">{data.totals.missingOutCount}</div>
                    </div>
                    <div className="p-3">
                      <div className="text-[10px] uppercase tracking-wider text-red-700 font-semibold">Both Missing</div>
                      <div className="text-lg font-bold font-mono text-red-700">{data.totals.bothMissingCount}</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="p-3">
                      <div className="text-[10px] uppercase tracking-wider text-amber-700 font-semibold">Total Minutes</div>
                      <div className="text-lg font-bold font-mono text-amber-700">{data.totals.totalMinutes}</div>
                    </div>
                    <div className="p-3">
                      <div className="text-[10px] uppercase tracking-wider text-slate-600 font-semibold">Avg / Incident</div>
                      <div className="text-lg font-bold font-mono text-slate-900">{data.totals.averageMinutes}</div>
                    </div>
                    <div className="p-3">
                      <div className="text-[10px] uppercase tracking-wider text-red-700 font-semibold">Max Single Min</div>
                      <div className="text-lg font-bold font-mono text-red-700">{data.totals.maxMinutes}</div>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="overflow-x-auto">
              {viewMode === 'detail' ? (
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white uppercase tracking-wider text-[10px]">
                      <th className="px-2 py-2 text-center border-r border-slate-700 w-10">Sr</th>
                      <th className="px-2 py-2 text-center border-r border-slate-700">Date</th>
                      <th className="px-2 py-2 text-left border-r border-slate-700">Day</th>
                      <th className="px-2 py-2 text-left border-r border-slate-700">Emp ID</th>
                      <th className="px-2 py-2 text-left border-r border-slate-700">Employee Name</th>
                      <th className="px-2 py-2 text-left border-r border-slate-700">Department</th>
                      <th className="px-2 py-2 text-left border-r border-slate-700">Shift</th>
                      <th className="px-2 py-2 text-center border-r border-slate-700">
                        {variant === 'late' ? 'Sched In' : variant === 'early' ? 'Sched Out' : 'Check In'}
                      </th>
                      <th className="px-2 py-2 text-center border-r border-slate-700">
                        {variant === 'late' ? 'Actual In' : variant === 'early' ? 'Actual Out' : 'Check Out'}
                      </th>
                      <th className={`px-2 py-2 ${variant === 'missing' ? 'text-left' : 'text-right'} border-r border-slate-700`}>
                        {cfg.minuteLabel}
                      </th>
                      <th className="px-2 py-2 text-left">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.rows.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="px-4 py-10 text-center text-slate-500">
                          No exceptions found for the selected period and filters.
                        </td>
                      </tr>
                    ) : (
                      data.rows.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="px-2 py-1.5 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                          <td className="px-2 py-1.5 text-center font-mono text-slate-900 border-r border-slate-200 whitespace-nowrap">{formatDate(r.attendanceDate)}</td>
                          <td className="px-2 py-1.5 text-slate-600 border-r border-slate-200">{r.dayName}</td>
                          <td className="px-2 py-1.5 font-mono font-semibold text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.employeeCode}</td>
                          <td className="px-2 py-1.5 font-medium text-slate-900 border-r border-slate-200">{r.fullName}</td>
                          <td className="px-2 py-1.5 text-slate-700 border-r border-slate-200">{r.departmentName}</td>
                          <td className="px-2 py-1.5 text-slate-600 border-r border-slate-200">{r.shiftName}</td>
                          <td className="px-2 py-1.5 text-center font-mono text-slate-600 border-r border-slate-200">
                            {variant === 'late' ? r.scheduledIn || '—' : variant === 'early' ? r.scheduledOut || '—' : r.checkIn || '—'}
                          </td>
                          <td className="px-2 py-1.5 text-center font-mono text-slate-900 font-medium border-r border-slate-200">
                            {variant === 'late' ? r.checkIn || '—' : variant === 'early' ? r.checkOut || '—' : r.checkOut || '—'}
                          </td>
                          <td className={`px-2 py-1.5 ${variant === 'missing' ? 'text-left' : 'text-right font-mono font-semibold text-amber-700'} border-r border-slate-200 whitespace-nowrap`}>
                            {variant === 'missing' ? (
                              <span className="inline-block px-1.5 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[10px] font-semibold">
                                {r.missingTypeLabel}
                              </span>
                            ) : variant === 'late' ? (
                              r.lateMinutes
                            ) : (
                              r.earlyMinutes
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-slate-600">{r.remarks || '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white uppercase tracking-wider text-[10px]">
                      <th className="px-2 py-2 text-center border-r border-slate-700 w-10">Sr</th>
                      <th className="px-2 py-2 text-left border-r border-slate-700">Emp ID</th>
                      <th className="px-2 py-2 text-left border-r border-slate-700">Employee Name</th>
                      <th className="px-2 py-2 text-left border-r border-slate-700">Department</th>
                      <th className="px-2 py-2 text-left border-r border-slate-700">Shift</th>
                      <th className="px-2 py-2 text-right border-r border-slate-700">Incidents</th>
                      {variant === 'missing' ? (
                        <>
                          <th className="px-2 py-2 text-right border-r border-slate-700">Missing In</th>
                          <th className="px-2 py-2 text-right border-r border-slate-700">Missing Out</th>
                          <th className="px-2 py-2 text-right border-r border-slate-700">Both</th>
                        </>
                      ) : (
                        <>
                          <th className="px-2 py-2 text-right border-r border-slate-700">Total Min</th>
                          <th className="px-2 py-2 text-right border-r border-slate-700">Avg Min</th>
                          <th className="px-2 py-2 text-right border-r border-slate-700">Max Min</th>
                        </>
                      )}
                      <th className="px-2 py-2 text-center">Last Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.employeeSummaries.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                          No exception summaries found for the selected filters.
                        </td>
                      </tr>
                    ) : (
                      data.employeeSummaries.map((s) => (
                        <tr key={s.employeeDbId} className="hover:bg-slate-50">
                          <td className="px-2 py-1.5 text-center font-mono text-slate-500 border-r border-slate-200">{s.srNo}</td>
                          <td className="px-2 py-1.5 font-mono font-semibold text-slate-900 border-r border-slate-200">{s.employeeCode}</td>
                          <td className="px-2 py-1.5 font-medium text-slate-900 border-r border-slate-200">{s.fullName}</td>
                          <td className="px-2 py-1.5 text-slate-700 border-r border-slate-200">{s.departmentName}</td>
                          <td className="px-2 py-1.5 text-slate-600 border-r border-slate-200">{s.shiftName}</td>
                          <td className="px-2 py-1.5 text-right font-mono font-bold text-slate-900 border-r border-slate-200">{s.occurrences}</td>
                          {variant === 'missing' ? (
                            <>
                              <td className="px-2 py-1.5 text-right font-mono text-amber-700 border-r border-slate-200">{s.missingInCount}</td>
                              <td className="px-2 py-1.5 text-right font-mono text-rose-700 border-r border-slate-200">{s.missingOutCount}</td>
                              <td className="px-2 py-1.5 text-right font-mono text-red-700 border-r border-slate-200">{s.bothMissingCount}</td>
                            </>
                          ) : (
                            <>
                              <td className="px-2 py-1.5 text-right font-mono font-semibold text-amber-700 border-r border-slate-200">{s.totalMinutes}</td>
                              <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{s.averageMinutes}</td>
                              <td className="px-2 py-1.5 text-right font-mono text-red-700 border-r border-slate-200">{s.maxMinutes}</td>
                            </>
                          )}
                          <td className="px-2 py-1.5 text-center font-mono text-slate-600 whitespace-nowrap">{formatDate(s.lastDate)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>

            {initialShowSignatures && (
              <div className="px-6 pt-8 pb-5 border-t border-slate-300 grid grid-cols-3 gap-8 text-[11px] text-slate-700">
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Prepared By</div>
                  <div className="text-slate-500">Timekeeping Officer</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Verified By</div>
                  <div className="text-slate-500">Department Head</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Approved By</div>
                  <div className="text-slate-500">Manager Human Resources</div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
