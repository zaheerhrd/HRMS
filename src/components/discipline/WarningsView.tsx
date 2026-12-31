import React, { useState, useEffect } from 'react';
import { AlertTriangle, Search, CheckCircle2, Clock, Calendar, FileText } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineWarning } from '../../types/discipline.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const WarningsView: React.FC = () => {
  const { authFetch } = useAuth();
  const [warnings, setWarnings] = useState<DisciplineWarning[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchWarnings();
  }, []);

  const fetchWarnings = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/discipline/warnings');
      if (res.ok) {
        const data = await res.json();
        setWarnings(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = warnings.filter((w) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchNum = w.warningNumber.toLowerCase().includes(term);
      const matchEmp = w.employeeName?.toLowerCase().includes(term) || w.employeeCode?.toLowerCase().includes(term);
      const matchCase = w.caseNumber?.toLowerCase().includes(term);
      if (!matchNum && !matchEmp && !matchCase) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-orange-400" />
            <span>Formal Warnings Register</span>
          </h3>
          <p className="text-xs text-slate-400">Verbal, written, and final warnings active under company observation periods</p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search warning #, employee, case..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-orange-500"
          />
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Warning #</th>
                <th className="py-3 px-4">Case #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Warning Type</th>
                <th className="py-3 px-4">Effective Date</th>
                <th className="py-3 px-4">Validity</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((w) => (
                <tr key={w.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-orange-400 whitespace-nowrap">{w.warningNumber}</td>
                  <td className="py-3 px-4 font-mono text-indigo-400 whitespace-nowrap">{w.caseNumber}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{w.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{w.employeeCode}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-950 text-orange-300 border border-orange-800/50">
                      {formatStatusLabel(w.warningType)}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{formatDate(w.effectiveDate)}</td>
                  <td className="py-3 px-4 font-mono">{w.validityMonths} Months</td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap font-bold text-white">{w.expiryDate ? formatDate(w.expiryDate) : 'N/A'}</td>
                  <td className="py-3 px-4 max-w-xs">
                    <p className="line-clamp-1 text-slate-300">{w.reason}</p>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded font-mono font-bold">
                      {formatStatusLabel(w.status)}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading warnings...' : 'No warnings recorded.'}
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
