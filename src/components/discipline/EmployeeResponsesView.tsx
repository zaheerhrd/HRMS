import React, { useState, useEffect } from 'react';
import { FileText, Search, User, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineResponse } from '../../types/discipline.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EmployeeResponsesView: React.FC = () => {
  const { authFetch } = useAuth();
  const [responses, setResponses] = useState<DisciplineResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchResponses();
  }, []);

  const fetchResponses = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/discipline/responses');
      if (res.ok) {
        const data = await res.json();
        setResponses(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = responses.filter((r) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchNum = r.responseNumber.toLowerCase().includes(term);
      const matchEmp = r.employeeName?.toLowerCase().includes(term) || r.employeeCode?.toLowerCase().includes(term);
      const matchCase = r.caseNumber?.toLowerCase().includes(term);
      if (!matchNum && !matchEmp && !matchCase) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-400" />
            <span>Employee Responses & Written Defenses</span>
          </h3>
          <p className="text-xs text-slate-400">Formal statements submitted by employees in response to show cause notices</p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search response #, case, employee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-blue-500"
          />
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Response #</th>
                <th className="py-3 px-4">Case #</th>
                <th className="py-3 px-4">Notice Ref</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Submitted Date</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4">Explanation Summary</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-blue-400 whitespace-nowrap">{r.responseNumber}</td>
                  <td className="py-3 px-4 font-mono text-indigo-400 whitespace-nowrap">{r.caseNumber}</td>
                  <td className="py-3 px-4 font-mono text-amber-400 whitespace-nowrap">{r.noticeNumber || 'Direct'}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{r.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{r.employeeCode}</div>
                  </td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{r.responseDate}</td>
                  <td className="py-3 px-4 text-slate-400">{r.submittedBy}</td>
                  <td className="py-3 px-4 max-w-sm">
                    <p className="line-clamp-2 text-slate-300">{r.responseText}</p>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-[10px] bg-blue-950/60 text-blue-300 border border-blue-800/40 px-2 py-0.5 rounded font-mono font-medium">
                      {formatStatusLabel(r.status)}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading responses...' : 'No employee responses submitted yet.'}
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
