import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Filter,
  Users,
  Calendar,
  Loader2,
  FileCheck2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const ChildLabourComplianceView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  useEffect(() => {
    fetchAudit();
  }, [selectedCompanyId]);

  const fetchAudit = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`/api/compliance/child-labour${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ''}`);
      if (res.ok) {
        const json = await res.json();
        setData(json.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const records = data?.records || [];

  const filtered = records.filter((r: any) => {
    if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      r.fullName.toLowerCase().includes(q) ||
      r.employeeCode.toLowerCase().includes(q) ||
      (r.departmentName && r.departmentName.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Statutory Guidance Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-rose-950 to-slate-900 rounded-2xl p-6 text-white shadow-md border border-rose-900/40 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-slate-950 uppercase tracking-wider">
              Zero Tolerance Protection
            </span>
            <span className="text-rose-300 text-xs font-medium">
              Punjab Restriction on Employment of Children Act, 2016
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-rose-400" />
            Child Labour & Minimum Age Verification
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Legal prohibition on employing children below 15 years in any capacity. Adolescent workers (15–17 years) are strictly restricted from plastic injection moulding, hot extrusion, granulators, and night shifts.
          </p>
        </div>

        <div className="flex items-center gap-4 bg-slate-800/80 p-4 rounded-xl border border-rose-500/30 shrink-0">
          <div className="text-center">
            <div className="text-2xl font-extrabold text-emerald-400">
              {data?.adultCount ?? 0}
            </div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Adult Verified</div>
          </div>
          <div className="h-8 w-px bg-slate-700" />
          <div className="text-center">
            <div className="text-2xl font-extrabold text-rose-400">
              {data?.prohibitedCount ?? 0}
            </div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Violations (&lt;15)</div>
          </div>
          <div className="h-8 w-px bg-slate-700" />
          <div className="text-center">
            <div className="text-2xl font-extrabold text-amber-400">
              {data?.adolescentCount ?? 0}
            </div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Adolescent (15-17)</div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by employee name or code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-hidden"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white text-slate-900 [color-scheme:light] focus:ring-2 focus:ring-rose-500"
          >
            <option value="ALL" className="bg-white text-slate-900">All Categories</option>
            <option value="ADULT_WORKER_COMPLIANT" className="bg-white text-slate-900">Adult Workforce (18+)</option>
            <option value="ADOLESCENT_WORKER" className="bg-white text-slate-900">Adolescent (15-17)</option>
            <option value="PROHIBITED_CHILD_LABOUR" className="bg-white text-slate-900">Prohibited (&lt;15)</option>
            <option value="UNVERIFIED_DOB" className="bg-white text-slate-900">Unverified DOB</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-slate-500">
          Showing <span className="text-slate-900 font-bold">{filtered.length}</span> Workforce Records
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-rose-600" />
          <p className="text-xs">Auditing workforce ages against child labour restrictions...</p>
        </div>
      ) : (
        <div className="bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Emp Code</th>
                  <th className="p-3">Employee Name</th>
                  <th className="p-3">Department</th>
                  <th className="p-3">Date of Birth</th>
                  <th className="p-3">Computed Age</th>
                  <th className="p-3">Compliance Category</th>
                  <th className="p-3">Statutory Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filtered.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-semibold text-slate-900">{r.employeeCode}</td>
                    <td className="p-3 font-medium text-slate-800">{r.fullName}</td>
                    <td className="p-3">{r.departmentName || '—'}</td>
                    <td className="p-3 font-mono">{r.dateOfBirth ? formatDate(r.dateOfBirth) : <span className="text-amber-600 italic">Missing</span>}</td>
                    <td className="p-3 font-bold font-mono">
                      {r.age !== null ? `${r.age} yrs` : '—'}
                    </td>
                    <td className="p-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        r.category === 'ADULT_WORKER_COMPLIANT'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : r.category === 'ADOLESCENT_WORKER'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : r.category === 'PROHIBITED_CHILD_LABOUR'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-300'
                      }`}>
                        {formatStatusLabel(r.category)}
                      </span>
                    </td>
                    <td className="p-3 text-[11px] text-slate-600 max-w-xs">{r.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
