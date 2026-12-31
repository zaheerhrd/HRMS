import React, { useState, useEffect } from 'react';
import { Scale, Search, CheckCircle2, AlertTriangle, FileText, Calendar } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineDecision } from '../../types/discipline.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const DisciplinaryDecisionsView: React.FC = () => {
  const { authFetch } = useAuth();
  const [decisions, setDecisions] = useState<DisciplineDecision[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchDecisions();
  }, []);

  const fetchDecisions = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/discipline/decisions');
      if (res.ok) {
        const data = await res.json();
        setDecisions(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = decisions.filter((d) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchNum = d.decisionNumber.toLowerCase().includes(term);
      const matchEmp = d.employeeName?.toLowerCase().includes(term) || d.employeeCode?.toLowerCase().includes(term);
      const matchCase = d.caseNumber?.toLowerCase().includes(term);
      if (!matchNum && !matchEmp && !matchCase) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Scale className="w-4 h-4 text-teal-400" />
            <span>Formal Disciplinary Determinations & Decisions</span>
          </h3>
          <p className="text-xs text-slate-400">Official findings, prescribed sanctions and appellate deadlines</p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search decision #, case, employee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-teal-500"
          />
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Decision #</th>
                <th className="py-3 px-4">Case #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Determination Type</th>
                <th className="py-3 px-4">Decision Date</th>
                <th className="py-3 px-4">Established Findings</th>
                <th className="py-3 px-4">Appeal Allowed</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((d) => (
                <tr key={d.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-teal-400 whitespace-nowrap">{d.decisionNumber}</td>
                  <td className="py-3 px-4 font-mono text-indigo-400 whitespace-nowrap">{d.caseNumber}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{d.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{d.employeeCode}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-950 text-teal-300 border border-teal-800/60">
                      {formatStatusLabel(d.decisionType)}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{formatDate(d.decisionDate)}</td>
                  <td className="py-3 px-4 max-w-xs">
                    <p className="line-clamp-2 text-slate-300">{d.allegationsEstablished}</p>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {d.appealAllowed ? (
                      <span className="text-[10px] text-indigo-300">Yes (Due: {formatDate(d.appealDeadlineDate)})</span>
                    ) : (
                      <span className="text-[10px] text-slate-500">None</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">
                      {formatStatusLabel(d.status)}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading decisions...' : 'No disciplinary decisions issued.'}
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
