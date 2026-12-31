import React, { useState, useEffect } from 'react';
import { Shield, Search, User, Calendar, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineInvestigation } from '../../types/discipline.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const DisciplineInvestigationsView: React.FC = () => {
  const { authFetch } = useAuth();
  const [investigations, setInvestigations] = useState<DisciplineInvestigation[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchInvestigations();
  }, []);

  const fetchInvestigations = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/discipline/investigations');
      if (res.ok) {
        const data = await res.json();
        setInvestigations(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = investigations.filter((inv) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchNum = inv.investigationNumber.toLowerCase().includes(term);
      const matchEmp = inv.employeeName?.toLowerCase().includes(term) || inv.employeeCode?.toLowerCase().includes(term);
      const matchCase = inv.caseNumber?.toLowerCase().includes(term);
      if (!matchNum && !matchEmp && !matchCase) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-purple-400" />
            <span>Formal Investigations & Inquiries</span>
          </h3>
          <p className="text-xs text-slate-400">Independent factual inquiries into established misconduct allegations</p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search investigation #, case, employee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-purple-500"
          />
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Investigation #</th>
                <th className="py-3 px-4">Case #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Investigator</th>
                <th className="py-3 px-4">Start Date</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-purple-400 whitespace-nowrap">{inv.investigationNumber}</td>
                  <td className="py-3 px-4 font-mono text-indigo-400 whitespace-nowrap">{inv.caseNumber}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{inv.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{inv.employeeCode}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-300">{inv.investigatorName || 'Inquiry Officer'}</td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{inv.startDate}</td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-400">{inv.expectedCompletionDate || 'Open'}</td>
                  <td className="py-3 px-4">
                    <span className="text-[10px] bg-purple-950/60 text-purple-300 border border-purple-800/40 px-2 py-0.5 rounded font-mono font-medium">
                      {formatStatusLabel(inv.status)}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading investigations...' : 'No investigations registered.'}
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
