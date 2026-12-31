import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  Building2,
  Loader2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const MinimumWageComplianceView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    fetchMinimumWage();
  }, [selectedCompanyId]);

  const fetchMinimumWage = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`/api/compliance/minimum-wage${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ''}`);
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
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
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
      {/* Statutory Benchmark Banner */}
      <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5 text-indigo-950 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white uppercase tracking-wider">
              Gazette Notification 2024
            </span>
            <span className="text-xs font-semibold text-indigo-700">
              Punjab Minimum Wages Act, 2019
            </span>
          </div>
          <h3 className="text-base font-bold text-indigo-950">
            Statutory Minimum Wage Benchmark: PKR 37,000 / Month
          </h3>
          <p className="text-xs text-indigo-800 leading-relaxed max-w-2xl">
            Applicable to all adult unskilled workers across factories, commercial offices and retail units (PKR 1,423.08/day based on 26 working days). Any variance below threshold is flagged for mandatory salary structure adjustment.
          </p>
        </div>

        <div className="flex items-center gap-4 bg-white p-3.5 rounded-xl border border-indigo-200 shadow-2xs shrink-0">
          <div className="text-center">
            <div className="text-lg font-bold text-emerald-600">{data?.compliantCount ?? 0}</div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Compliant</div>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div className="text-center">
            <div className="text-lg font-bold text-rose-600">{data?.belowCount ?? 0}</div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Below Floor</div>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div className="text-center">
            <div className="text-lg font-bold text-amber-600">{data?.missingCount ?? 0}</div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Pending Setup</div>
          </div>
        </div>
      </div>

      {/* Top Filter and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by employee name, code, or department..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white text-slate-900 [color-scheme:light] focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL" className="bg-white text-slate-900">All Statuses</option>
            <option value="COMPLIANT" className="bg-white text-slate-900">Compliant</option>
            <option value="BELOW_MINIMUM_WAGE" className="bg-white text-slate-900">Below Minimum Wage</option>
            <option value="NO_SALARY_STRUCTURE" className="bg-white text-slate-900">No Salary Structure</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-slate-500">
          Audited <span className="text-slate-900 font-bold">{filtered.length}</span> Employees
        </div>
      </div>

      {/* Audit Table */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
          <p className="text-xs">Auditing workforce salaries against minimum wage thresholds...</p>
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
                  <th className="p-3">Designation</th>
                  <th className="p-3">Assessed Wage</th>
                  <th className="p-3">Statutory Floor</th>
                  <th className="p-3">Variance</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filtered.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-semibold text-slate-900">{r.employeeCode}</td>
                    <td className="p-3 font-medium text-slate-800">{r.fullName}</td>
                    <td className="p-3">{r.departmentName || '—'}</td>
                    <td className="p-3">{r.designation || '—'}</td>
                    <td className="p-3 font-mono font-bold text-slate-900">
                      PKR {Number(r.actualWage || 0).toLocaleString()}
                    </td>
                    <td className="p-3 font-mono text-slate-600">
                      PKR {Number(r.applicableThreshold || 37000).toLocaleString()}
                    </td>
                    <td className="p-3 font-mono">
                      <span className={r.variance >= 0 ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-bold'}>
                        {r.variance >= 0 ? `+PKR ${r.variance.toLocaleString()}` : `-PKR ${Math.abs(r.variance).toLocaleString()}`}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        r.status === 'COMPLIANT'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : r.status === 'BELOW_MINIMUM_WAGE'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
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
