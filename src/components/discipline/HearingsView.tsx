import React, { useState, useEffect } from 'react';
import { Calendar, Search, Clock, MapPin, Users, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineHearing } from '../../types/discipline.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const HearingsView: React.FC = () => {
  const { authFetch } = useAuth();
  const [hearings, setHearings] = useState<DisciplineHearing[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchHearings();
  }, []);

  const fetchHearings = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/discipline/hearings');
      if (res.ok) {
        const data = await res.json();
        setHearings(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = hearings.filter((h) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchNum = h.hearingNumber.toLowerCase().includes(term);
      const matchEmp = h.employeeName?.toLowerCase().includes(term) || h.employeeCode?.toLowerCase().includes(term);
      const matchCase = h.caseNumber?.toLowerCase().includes(term);
      if (!matchNum && !matchEmp && !matchCase) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-400" />
            <span>Formal Disciplinary Hearings</span>
          </h3>
          <p className="text-xs text-slate-400">Oral hearings, defense examinations and committee panel proceedings</p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search hearing #, case, employee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Hearing #</th>
                <th className="py-3 px-4">Case #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Hearing Date & Time</th>
                <th className="py-3 px-4">Venue</th>
                <th className="py-3 px-4">HR Representative</th>
                <th className="py-3 px-4">Agenda</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((h) => (
                <tr key={h.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-indigo-400 whitespace-nowrap">{h.hearingNumber}</td>
                  <td className="py-3 px-4 font-mono text-indigo-400 whitespace-nowrap">{h.caseNumber}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{h.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{h.employeeCode}</div>
                  </td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">
                    {formatDate(h.hearingDate)} <span className="text-slate-500 font-normal">at {h.hearingTime}</span>
                  </td>
                  <td className="py-3 px-4 text-slate-300">{h.location}</td>
                  <td className="py-3 px-4 text-slate-400">{h.hrRepresentativeName || 'HR Panel'}</td>
                  <td className="py-3 px-4 max-w-xs">
                    <p className="line-clamp-1 text-slate-300">{h.agenda}</p>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-[10px] bg-indigo-950/60 text-indigo-300 border border-indigo-800/40 px-2 py-0.5 rounded font-mono font-medium">
                      {formatStatusLabel(h.status)}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading hearings...' : 'No hearings scheduled.'}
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
