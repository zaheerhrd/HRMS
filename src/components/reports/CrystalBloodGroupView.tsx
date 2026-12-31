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
  HeartPulse,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  type BloodGroupRow,
  type BloodGroupSummary,
  STANDARD_BLOOD_GROUPS,
  buildBloodGroupDetailMatrix,
  buildBloodGroupSummaryMatrix,
} from '../../utils/bloodGroupReport';

interface BloodGroupPayload {
  meta: {
    formCode: string;
    title: string;
    bloodGroupFilter: string;
    employmentStatus: string;
    companyId: string | null;
    companyName: string;
    generatedAt: string;
  };
  companies: { id: string; companyName: string; companyCode?: string }[];
  departments: { id: string; departmentName: string }[];
  locations: { id: string; locationName: string }[];
  rows: BloodGroupRow[];
  summary: BloodGroupSummary;
}

export interface CrystalBloodGroupViewProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialLocationId?: string;
  initialBloodGroup?: string;
  initialEmploymentStatus?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

function formatBloodGroupSheet(ws: XLSX.WorkSheet, matrix: (string | number)[][], isDetail: boolean) {
  const colCount = matrix[2]?.length || 1;
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
  ];
  ws['!cols'] = isDetail
    ? [
        { wch: 6 }, { wch: 11 }, { wch: 22 }, { wch: 12 }, { wch: 16 },
        { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 20 },
        { wch: 12 }, { wch: 16 },
      ]
    : [{ wch: 16 }, { wch: 16 }, { wch: 12 }];

  if (!isDetail) return;
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  for (let r = 3; r <= range.e.r; r++) {
    for (const c of [1, 7, 8, 11]) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (ws[ref] && ws[ref].v !== '') {
        ws[ref].t = 's';
        ws[ref].v = String(ws[ref].v);
        ws[ref].z = '@';
      }
    }
  }
}

export const CrystalBloodGroupView: React.FC<CrystalBloodGroupViewProps> = ({
  initialCompanyId = '',
  initialDepartmentId = 'ALL',
  initialLocationId = 'ALL',
  initialBloodGroup = 'ALL',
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
  const [bloodGroup, setBloodGroup] = useState(initialBloodGroup || 'ALL');
  const [employmentStatus, setEmploymentStatus] = useState(initialEmploymentStatus || 'ACTIVE_ONLY');
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<BloodGroupPayload | null>(null);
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
      if (bloodGroup && bloodGroup !== 'ALL') qs.set('bloodGroup', bloodGroup);
      if (employmentStatus) qs.set('employmentStatus', employmentStatus);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/employees/reports/blood-group?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Blood Group Report');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, locationId, bloodGroup, employmentStatus, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const companyTitle = data.meta.companyName || 'Consolidated Packaging Industries Ltd.';
    const subtitle = `Blood Group & Emergency Contact Directory (Form ${data.meta.formCode}) | Filter: ${bloodGroup}`;

    const detailMatrix = buildBloodGroupDetailMatrix(companyTitle, subtitle, data.rows);
    const summaryMatrix = buildBloodGroupSummaryMatrix(companyTitle, subtitle, data.summary);

    const wb = XLSX.utils.book_new();
    const wsDetail = XLSX.utils.aoa_to_sheet(detailMatrix);
    formatBloodGroupSheet(wsDetail, detailMatrix, true);
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Blood Group Directory');

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryMatrix);
    formatBloodGroupSheet(wsSummary, summaryMatrix, false);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Blood Group Summary');

    XLSX.writeFile(wb, `Blood_Group_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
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
              <HeartPulse className="w-4 h-4 text-rose-600" />
              <span className="text-sm font-semibold text-slate-900">Blood Group Report</span>
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                HR-BLD-01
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
              targetId="crystal-blood-group-print-sheet"
              title="Blood_Group_Report"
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
            value={bloodGroup}
            onChange={(e) => setBloodGroup(e.target.value)}
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="ALL">All Blood Groups</option>
            {STANDARD_BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>{bg}</option>
            ))}
            <option value="NOT_RECORDED">Not Recorded</option>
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
              placeholder="Search name, phone, group..."
              className="w-full border border-slate-300 rounded-md pl-7 pr-2 py-1 bg-white text-slate-800"
            />
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-6 print:p-0">
        {loading && !data ? (
          <div className="max-w-[1400px] mx-auto bg-white rounded-lg border border-slate-200 p-16 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-500 mx-auto mb-2" />
            <p className="text-sm text-slate-600">Generating Blood Group Directory...</p>
          </div>
        ) : error ? (
          <div className="max-w-[1400px] mx-auto bg-white rounded-lg border border-red-200 p-10 text-center">
            <AlertCircle className="w-6 h-6 text-red-600 mx-auto mb-2" />
            <p className="text-sm text-red-700 font-medium">{error}</p>
          </div>
        ) : data ? (
          <div
            id="crystal-blood-group-print-sheet"
            className="max-w-[1400px] mx-auto bg-white border border-slate-300 shadow-sm print:shadow-none print:border-0"
          >
            <div className="px-6 py-4 border-b-2 border-slate-900 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 uppercase tracking-wider font-semibold">
                  <Building2 className="w-3.5 h-3.5" />
                  {data.meta.companyName}
                </div>
                <h1 className="text-lg font-bold text-slate-900 tracking-tight mt-0.5">
                  Blood Group & Emergency Contact Directory
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Group Filter: {bloodGroup === 'ALL' ? 'All Groups' : bloodGroup} • Scope: {data.meta.employmentStatus === 'ACTIVE_ONLY' ? 'Active Workforce' : 'All Workforce'}
                </p>
              </div>
              <div className="text-right text-[11px] text-slate-600 font-mono">
                <div className="font-bold text-slate-900">Form: {data.meta.formCode}</div>
                <div>Generated: {new Date(data.meta.generatedAt).toLocaleString()}</div>
                <div>By: {currentUser?.fullName || 'HR Officer'}</div>
              </div>
            </div>

            {initialShowKpi && (
              <div className="border-b border-slate-200 bg-slate-50">
                <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 divide-x divide-slate-200">
                  <div className="p-3">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Total Employees</div>
                    <div className="text-lg font-bold text-slate-900 font-mono">{data.summary.totalEmployees}</div>
                  </div>
                  <div className="p-3">
                    <div className="text-[10px] uppercase tracking-wider text-emerald-700 font-semibold">Group Recorded</div>
                    <div className="text-lg font-bold text-emerald-700 font-mono">{data.summary.recordedCount}</div>
                  </div>
                  <div className="p-3">
                    <div className="text-[10px] uppercase tracking-wider text-amber-700 font-semibold">Not Recorded</div>
                    <div className="text-lg font-bold text-amber-700 font-mono">{data.summary.missingCount}</div>
                  </div>
                  <div className="p-3">
                    <div className="text-[10px] uppercase tracking-wider text-slate-600 font-semibold">With Emergency Contact</div>
                    <div className="text-lg font-bold text-slate-900 font-mono">{data.summary.withEmergencyContactCount}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 divide-x divide-slate-200 text-center">
                  {data.summary.breakdown.map((b) => (
                    <button
                      key={b.bloodGroup}
                      type="button"
                      onClick={() => setBloodGroup(b.bloodGroup === 'Not Recorded' ? 'NOT_RECORDED' : b.bloodGroup)}
                      className="px-2 py-2 hover:bg-white transition-colors"
                    >
                      <div className="text-[11px] font-bold text-slate-900">{b.bloodGroup}</div>
                      <div className="text-sm font-mono font-semibold text-rose-700">{b.count}</div>
                      <div className="text-[10px] text-slate-500">{b.sharePercent}%</div>
                    </button>
                  ))}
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
                    <th className="px-2 py-2 text-center border-r border-slate-700">Blood Group</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">Department</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">Designation</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">Mobile</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">Alt. Mobile</th>
                    <th className="px-2 py-2 text-left border-r border-slate-700">Emergency Contact</th>
                    <th className="px-2 py-2 text-left">Emergency Phone</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.rows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                        No employee records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    data.rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-2 py-1.5 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                        <td className="px-2 py-1.5 font-mono font-semibold text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.employeeId}</td>
                        <td className="px-2 py-1.5 font-medium text-slate-900 border-r border-slate-200">{r.fullName}</td>
                        <td className="px-2 py-1.5 text-center border-r border-slate-200 whitespace-nowrap">
                          <span className={`inline-block min-w-[44px] px-1.5 py-0.5 rounded border text-[10px] font-bold ${r.isRecorded ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                            {r.bloodGroup}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 text-slate-700 border-r border-slate-200">{r.departmentName}</td>
                        <td className="px-2 py-1.5 text-slate-600 border-r border-slate-200">{r.designationName || '—'}</td>
                        <td className="px-2 py-1.5 font-mono text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.mobileNumber || '—'}</td>
                        <td className="px-2 py-1.5 font-mono text-slate-600 border-r border-slate-200 whitespace-nowrap">{r.alternateMobileNumber || '—'}</td>
                        <td className="px-2 py-1.5 text-slate-700 border-r border-slate-200">
                          {r.emergencyContactName ? `${r.emergencyContactName}${r.emergencyContactRelation ? ` (${r.emergencyContactRelation})` : ''}` : '—'}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-slate-900 whitespace-nowrap">{r.emergencyContactPhone || '—'}</td>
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
                  <div className="text-slate-500">HR Administration</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Verified By</div>
                  <div className="text-slate-500">EHS / Medical Officer</div>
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
