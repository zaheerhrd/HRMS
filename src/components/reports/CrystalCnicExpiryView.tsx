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
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  type CnicExpiryRow,
  type CnicExpirySummary,
  buildCnicExpiryDetailMatrix,
  buildCnicExpirySummaryMatrix,
  formatReportDate,
} from '../../utils/cnicExpiryReport';

interface CnicExpiryPayload {
  meta: {
    formCode: string;
    title: string;
    asOfDate: string;
    expiryStatus: string;
    daysHorizon: number;
    employmentStatus: string;
    companyId: string | null;
    companyName: string;
    generatedAt: string;
  };
  companies: { id: string; companyName: string; companyCode?: string }[];
  departments: { id: string; departmentName: string }[];
  locations: { id: string; locationName: string }[];
  rows: CnicExpiryRow[];
  summary: CnicExpirySummary;
}

export interface CrystalCnicExpiryViewProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialLocationId?: string;
  initialExpiryStatus?: string;
  initialDaysHorizon?: number;
  initialEmploymentStatus?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

const STATUS_BADGE_CLASSES: Record<string, string> = {
  EXPIRED: 'bg-red-50 text-red-700 border-red-200',
  EXPIRING_30: 'bg-amber-50 text-amber-800 border-amber-200',
  EXPIRING_60: 'bg-orange-50 text-orange-700 border-orange-200',
  EXPIRING_90: 'bg-yellow-50 text-yellow-800 border-yellow-200',
  MISSING_CNIC: 'bg-rose-50 text-rose-700 border-rose-200',
  MISSING_EXPIRY: 'bg-slate-100 text-slate-700 border-slate-300',
  VALID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

function formatCnicTextColumns(ws: XLSX.WorkSheet, matrix: (string | number)[][], isDetail: boolean) {
  const colCount = matrix[2]?.length || 1;
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
  ];
  ws['!cols'] = isDetail
    ? [
        { wch: 6 }, { wch: 11 }, { wch: 22 }, { wch: 20 }, { wch: 16 },
        { wch: 16 }, { wch: 14 }, { wch: 18 }, { wch: 12 }, { wch: 12 },
        { wch: 10 }, { wch: 20 }, { wch: 16 }, { wch: 12 },
      ]
    : [{ wch: 24 }, { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 18 }, { wch: 12 }];

  if (!isDetail) return;
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  for (let r = 3; r <= range.e.r; r++) {
    for (const c of [1, 7, 12]) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (ws[ref] && ws[ref].v !== '') {
        ws[ref].t = 's';
        ws[ref].v = String(ws[ref].v);
        ws[ref].z = '@';
      }
    }
  }
}

export const CrystalCnicExpiryView: React.FC<CrystalCnicExpiryViewProps> = ({
  initialCompanyId = '',
  initialDepartmentId = 'ALL',
  initialLocationId = 'ALL',
  initialExpiryStatus = 'ALL',
  initialDaysHorizon = 90,
  initialEmploymentStatus = 'ACTIVE_ONLY',
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, currentUser } = useAuth();
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [locationId, setLocationId] = useState(initialLocationId || 'ALL');
  const [expiryStatus, setExpiryStatus] = useState(initialExpiryStatus || 'ALL');
  const [daysHorizon, setDaysHorizon] = useState(String(initialDaysHorizon || 90));
  const [employmentStatus, setEmploymentStatus] = useState(initialEmploymentStatus || 'ACTIVE_ONLY');
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<CnicExpiryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (locationId && locationId !== 'ALL') qs.set('locationId', locationId);
      if (expiryStatus) qs.set('expiryStatus', expiryStatus);
      if (daysHorizon) qs.set('daysHorizon', daysHorizon);
      if (employmentStatus) qs.set('employmentStatus', employmentStatus);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/employees/reports/cnic-expiry?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load CNIC Expiry Report');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, locationId, expiryStatus, daysHorizon, employmentStatus, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const companyTitle = data.meta.companyName || 'Consolidated Packaging Industries Ltd.';
    const subtitle = `CNIC Expiry Report (Form ${data.meta.formCode}) — As of ${formatReportDate(data.meta.asOfDate)} | Filter: ${expiryStatus}`;

    const detailMatrix = buildCnicExpiryDetailMatrix(companyTitle, subtitle, data.rows);
    const summaryMatrix = buildCnicExpirySummaryMatrix(companyTitle, subtitle, data.summary);

    const wb = XLSX.utils.book_new();
    const wsDetail = XLSX.utils.aoa_to_sheet(detailMatrix);
    formatCnicTextColumns(wsDetail, detailMatrix, true);
    XLSX.utils.book_append_sheet(wb, wsDetail, 'CNIC Expiry');

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryMatrix);
    formatCnicTextColumns(wsSummary, summaryMatrix, false);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    XLSX.writeFile(wb, `CNIC_Expiry_Report_${data.meta.asOfDate}.xlsx`);
  };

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
              <ShieldAlert className="w-4 h-4 text-slate-700" />
              <span className="text-sm font-semibold text-slate-900">CNIC Expiry Report</span>
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                HR-CNI-01
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
              targetId="crystal-cnic-expiry-print-sheet"
              title="CNIC_Expiry_Report"
              filenameSuffix={data?.meta?.companyName || 'All'}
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
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="ALL">All Locations</option>
            {(data?.locations || []).map((l) => (
              <option key={l.id} value={l.id}>{l.locationName}</option>
            ))}
          </select>
          <select
            value={expiryStatus}
            onChange={(e) => setExpiryStatus(e.target.value)}
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTION_REQUIRED">Action Required</option>
            <option value="EXPIRED">Expired</option>
            <option value="EXPIRING_30">Expiring ≤ 30 Days</option>
            <option value="EXPIRING_60">Expiring ≤ 60 Days</option>
            <option value="EXPIRING_90">Expiring ≤ Horizon</option>
            <option value="MISSING">Missing CNIC / Expiry</option>
            <option value="VALID">Valid (&gt; 90 Days)</option>
          </select>
          <select
            value={daysHorizon}
            onChange={(e) => setDaysHorizon(e.target.value)}
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
            title="Expiry Horizon"
          >
            <option value="30">30 Days</option>
            <option value="60">60 Days</option>
            <option value="90">90 Days</option>
            <option value="180">180 Days</option>
          </select>
          <select
            value={employmentStatus}
            onChange={(e) => setEmploymentStatus(e.target.value)}
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="ACTIVE_ONLY">Active Employees</option>
            <option value="ALL">All Employees</option>
          </select>
          <div className="relative flex-1 min-w-[180px] max-w-[260px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, CNIC..."
              className="w-full border border-slate-300 rounded-md pl-7 pr-2 py-1 bg-white text-slate-800"
            />
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-6 print:p-0">
        {loading && !data ? (
          <div className="max-w-[1400px] mx-auto bg-white rounded-lg border border-slate-200 p-16 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-500 mx-auto mb-2" />
            <p className="text-sm text-slate-600">Generating CNIC Expiry Report...</p>
          </div>
        ) : error ? (
          <div className="max-w-[1400px] mx-auto bg-white rounded-lg border border-red-200 p-10 text-center">
            <AlertCircle className="w-6 h-6 text-red-600 mx-auto mb-2" />
            <p className="text-sm text-red-700 font-medium">{error}</p>
          </div>
        ) : data ? (
          <div
            id="crystal-cnic-expiry-print-sheet"
            className="max-w-[1400px] mx-auto bg-white border border-slate-300 shadow-sm print:shadow-none print:border-0"
          >
            <div className="px-6 py-4 border-b-2 border-slate-900 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 uppercase tracking-wider font-semibold">
                  <Building2 className="w-3.5 h-3.5" />
                  {data.meta.companyName}
                </div>
                <h1 className="text-lg font-bold text-slate-900 tracking-tight mt-0.5">
                  CNIC Expiry & Compliance Register
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  As of {formatReportDate(data.meta.asOfDate)} • Scope: {data.meta.employmentStatus === 'ACTIVE_ONLY' ? 'Active Workforce' : 'All Workforce'} • Horizon: {data.meta.daysHorizon} Days
                </p>
              </div>
              <div className="text-right text-[11px] text-slate-600 font-mono">
                <div className="font-bold text-slate-900">Form: {data.meta.formCode}</div>
                <div>Generated: {new Date(data.meta.generatedAt).toLocaleString()}</div>
                <div>By: {currentUser?.fullName || 'HR Officer'}</div>
              </div>
            </div>

            {initialShowKpi && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-b border-slate-200 divide-x divide-y sm:divide-y-0 divide-slate-200 bg-slate-50">
                <div className="p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Total</div>
                  <div className="text-lg font-bold text-slate-900 font-mono">{data.summary.totalEmployees}</div>
                </div>
                <div className="p-3">
                  <div className="text-[10px] uppercase tracking-wider text-red-700 font-semibold">Expired</div>
                  <div className="text-lg font-bold text-red-700 font-mono">{data.summary.expiredCount}</div>
                </div>
                <div className="p-3">
                  <div className="text-[10px] uppercase tracking-wider text-amber-700 font-semibold">≤ 30 Days</div>
                  <div className="text-lg font-bold text-amber-700 font-mono">{data.summary.expiring30Count}</div>
                </div>
                <div className="p-3">
                  <div className="text-[10px] uppercase tracking-wider text-orange-700 font-semibold">31–60 Days</div>
                  <div className="text-lg font-bold text-orange-700 font-mono">{data.summary.expiring60Count}</div>
                </div>
                <div className="p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-600 font-semibold">Missing Data</div>
                  <div className="text-lg font-bold text-slate-800 font-mono">
                    {data.summary.missingCnicCount + data.summary.missingExpiryCount}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-700 font-semibold">Valid</div>
                  <div className="text-lg font-bold text-emerald-700 font-mono">{data.summary.validCount}</div>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white uppercase tracking-wider text-[10px]">
                    <th className="px-2 py-2 text-center border-r border-slate-700 w-10">Sr</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">Emp ID</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">Employee Name</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">Department</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">Designation</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">CNIC Number</th>
                    <th className="px-2 py-2 text-center border-r border-slate-700">Issue Date</th>
                    <th className="px-2 py-2 text-center border-r border-slate-700">Expiry Date</th>
                    <th className="px-2 py-2 text-right border-r border-slate-700">Days Left</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">Status</th>
                    <th className="px-2 py-2 text-left">Mobile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.rows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-4 py-10 text-center text-slate-500">
                        No employee records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    data.rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-2 py-1.5 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                        <td className="px-2 py-1.5 font-mono font-semibold text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.employeeId}</td>
                        <td className="px-2 py-1.5 font-medium text-slate-900 border-r border-slate-200">{r.fullName}</td>
                        <td className="px-2 py-1.5 text-slate-700 border-r border-slate-200">{r.departmentName}</td>
                        <td className="px-2 py-1.5 text-slate-600 border-r border-slate-200">{r.designationName || '—'}</td>
                        <td className="px-2 py-1.5 font-mono text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.cnicNumber || '—'}</td>
                        <td className="px-2 py-1.5 text-center font-mono text-slate-600 border-r border-slate-200 whitespace-nowrap">{r.issueDate ? formatReportDate(r.issueDate) : '—'}</td>
                        <td className="px-2 py-1.5 text-center font-mono font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.expiryDate ? formatReportDate(r.expiryDate) : '—'}</td>
                        <td className={`px-2 py-1.5 text-right font-mono font-semibold border-r border-slate-200 ${r.daysRemaining !== null && r.daysRemaining < 0 ? 'text-red-700' : r.daysRemaining !== null && r.daysRemaining <= 30 ? 'text-amber-700' : 'text-slate-700'}`}>
                          {r.daysRemaining !== null ? r.daysRemaining : '—'}
                        </td>
                        <td className="px-2 py-1.5 border-r border-slate-200 whitespace-nowrap">
                          <span className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-semibold ${STATUS_BADGE_CLASSES[r.expiryStatus] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                            {r.expiryStatusLabel}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 font-mono text-slate-700 whitespace-nowrap">{r.mobileNumber || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {initialShowSignatures && (
              <div className="px-6 pt-8 pb-5 border-t border-slate-300 grid grid-cols-3 gap-8 text-[11px] text-slate-700">
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Prepared By</div>
                  <div className="text-slate-500">HR Documentation Officer</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Verified By</div>
                  <div className="text-slate-500">Manager Human Resources</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Reviewed By</div>
                  <div className="text-slate-500">Head of Compliance / Admin</div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
