import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  TrendingUp,
  CreditCard,
  Search,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeMovementRequest } from '../../types/movement.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const SalaryRevisionRequestsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [requests, setRequests] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchSalaryRequests = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/movement/requests?companyId=${selectedCompanyId}`);
      if (res.ok) {
        const data: EmployeeMovementRequest[] = await res.json();
        // Filter those with salary changes or movementType == 'SALARY_REVISION'
        const salaryData = data.filter(
          (r) =>
            r.movementType === 'SALARY_REVISION' ||
            (r.proposedGrossSalary && Number(r.proposedGrossSalary) > 0)
        );
        setRequests(salaryData);
      }
    } catch (err) {
      console.error('Error fetching salary movement requests:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSalaryRequests();
  }, [selectedCompanyId]);

  const filtered = requests.filter((r) => {
    const term = searchTerm.toLowerCase();
    return (
      r.employeeName?.toLowerCase().includes(term) ||
      r.employeeCode?.toLowerCase().includes(term) ||
      r.reason?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Salary Revision Requests & Recommendations</h2>
        <p className="text-xs text-slate-500">
          Movement-initiated compensation adjustments with seamless Payroll & Compensation execution
        </p>
      </div>

      {/* Integration Banner */}
      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3">
        <CreditCard className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div className="text-xs text-emerald-900">
          <span className="font-bold">Payroll & Compensation Integration:</span> This module creates
          salary recommendations and approvals during employee promotions or responsibility adjustments.
          Upon implementation, the authoritative salary record is created directly inside Payroll Salary Revisions
          without duplicate salary tables.
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search salary adjustments by employee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading compensation adjustments...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white border border-slate-200 rounded-2xl">
          <DollarSign className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="font-semibold text-sm">No salary revision requests found</p>
          <p className="text-xs text-slate-400 mt-1">
            Initiate a promotion or salary revision via Movement Requests.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div key={item.id} className="bg-white border border-emerald-200 rounded-2xl p-4 shadow-xs">
              <div className="flex items-start justify-between pb-3 border-b border-slate-100 mb-3">
                <div>
                  <div className="text-[10px] font-mono font-bold text-emerald-600">{item.requestNumber}</div>
                  <h4 className="text-sm font-bold text-slate-900">{item.employeeName}</h4>
                  <span className="text-[11px] text-slate-400 font-mono">{item.employeeCode}</span>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase rounded bg-emerald-100 text-emerald-800">
                  {formatStatusLabel(item.status)}
                </span>
              </div>

              {/* Salary Step Comparison */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl mb-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">
                    Current Gross
                  </span>
                  <div className="font-bold text-slate-800 text-sm mt-1">
                    PKR {item.currentGrossSalary ? Number(item.currentGrossSalary).toLocaleString() : 'N/A'}
                  </div>
                </div>

                <div className="border-l border-slate-200 pl-3">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wide block">
                    Revised Gross
                  </span>
                  <div className="font-black text-emerald-700 text-sm mt-1">
                    PKR {item.proposedGrossSalary ? Number(item.proposedGrossSalary).toLocaleString() : 'N/A'}
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 flex items-center justify-between">
                <span>Effective: {formatDate(item.effectiveDate)}</span>
                <span className="truncate max-w-[200px]" title={item.reason}>
                  {item.reason}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
