import React, { useState, useEffect } from 'react';
import { ShieldAlert, Search, DollarSign, Calendar, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplinePenalty } from '../../types/discipline.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const PenaltiesView: React.FC = () => {
  const { authFetch } = useAuth();
  const [penalties, setPenalties] = useState<DisciplinePenalty[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchPenalties();
  }, []);

  const fetchPenalties = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/discipline/penalties');
      if (res.ok) {
        const data = await res.json();
        setPenalties(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = penalties.filter((p) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchNum = p.penaltyNumber.toLowerCase().includes(term);
      const matchEmp = p.employeeName?.toLowerCase().includes(term) || p.employeeCode?.toLowerCase().includes(term);
      const matchCase = p.caseNumber?.toLowerCase().includes(term);
      if (!matchNum && !matchEmp && !matchCase) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-400" />
            <span>Penalties & Corrective Action Plans</span>
          </h3>
          <p className="text-xs text-slate-400">Enforced sanctions, corrective plans, suspensions, and approved payroll recoveries</p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search penalty #, employee, case..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-red-500"
          />
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Penalty #</th>
                <th className="py-3 px-4">Case #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Action Type</th>
                <th className="py-3 px-4">Title & Details</th>
                <th className="py-3 px-4">Effective Date</th>
                <th className="py-3 px-4">Payroll Recovery</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-red-400 whitespace-nowrap">{p.penaltyNumber}</td>
                  <td className="py-3 px-4 font-mono text-indigo-400 whitespace-nowrap">{p.caseNumber}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{p.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{p.employeeCode}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-950 text-red-300 border border-red-800/50">
                      {formatStatusLabel(p.actionType)}
                    </span>
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <div className="font-semibold text-slate-200">{p.actionTitle}</div>
                    <div className="text-[10px] text-slate-400 line-clamp-1">{p.description}</div>
                  </td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{formatDate(p.effectiveDate)}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {p.isPayrollRecovery ? (
                      <div className="font-mono text-amber-300 font-semibold text-[11px]">
                        PKR {p.payrollRecoveryAmount}
                        <div className="text-[9px] text-slate-400">{p.payrollRecoveryPeriod}</div>
                      </div>
                    ) : (
                      <span className="text-slate-500 text-[10px]">None</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">
                      {formatStatusLabel(p.status)}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading penalties...' : 'No penalties registered.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
