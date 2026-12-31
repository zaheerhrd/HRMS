import React, { useState, useEffect } from 'react';
import { Send, Search, CheckCircle, Clock, Calendar, CheckCircle2, AlertTriangle, FileText } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineShowCauseNotice, DisciplineCase } from '../../types/discipline.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface ShowCauseNoticesViewProps {
  onOpenCase: (caseItem: any) => void;
  onRefreshParent: () => void;
}

export const ShowCauseNoticesView: React.FC<ShowCauseNoticesViewProps> = ({
  onOpenCase,
  onRefreshParent,
}) => {
  const { authFetch } = useAuth();
  const [notices, setNotices] = useState<DisciplineShowCauseNotice[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);

  useEffect(() => {
    fetchNotices();
  }, []);

  const fetchNotices = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/discipline/notices');
      if (res.ok) {
        const data = await res.json();
        setNotices(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleAcknowledge = async (id: string) => {
    try {
      setAcknowledgingId(id);
      const res = await authFetch(`/api/discipline/notices/${id}/acknowledge`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acknowledgementDate: new Date().toISOString().split('T')[0] }),
      });
      if (res.ok) {
        fetchNotices();
        onRefreshParent();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setAcknowledgingId(null);
    }
  };

  const filtered = notices.filter((n) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchNum = n.noticeNumber.toLowerCase().includes(term);
      const matchEmp = n.employeeName?.toLowerCase().includes(term) || n.employeeCode?.toLowerCase().includes(term);
      const matchCase = n.caseNumber?.toLowerCase().includes(term);
      if (!matchNum && !matchEmp && !matchCase) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Send className="w-4 h-4 text-amber-400" />
            <span>Show Cause Notices Register</span>
          </h3>
          <p className="text-xs text-slate-400">Formal legal notices issued under company disciplinary procedures</p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search notice #, case #, employee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
          />
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Notice #</th>
                <th className="py-3 px-4">Case #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Notice Date</th>
                <th className="py-3 px-4">Response Due</th>
                <th className="py-3 px-4">Delivery</th>
                <th className="py-3 px-4">Acknowledged</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((n) => (
                <tr key={n.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-amber-400 whitespace-nowrap">{n.noticeNumber}</td>
                  <td className="py-3 px-4 font-mono text-indigo-400 whitespace-nowrap">{n.caseNumber}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{n.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{n.employeeCode}</div>
                  </td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{n.noticeDate}</td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap font-bold text-white">
                    {n.responseDeadline} <span className="text-[10px] text-slate-500 font-normal">({n.responseDueDays}d)</span>
                  </td>
                  <td className="py-3 px-4 text-slate-300">{n.deliveryMethod}</td>
                  <td className="py-3 px-4">
                    {n.acknowledgedByEmployee ? (
                      <span className="text-[10px] text-emerald-400 font-medium">Yes ({n.acknowledgementDate})</span>
                    ) : (
                      <span className="text-[10px] text-amber-400 font-medium">Pending Receipt</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">
                      {formatStatusLabel(n.status)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {!n.acknowledgedByEmployee && (
                      <button
                        onClick={() => handleAcknowledge(n.id)}
                        disabled={acknowledgingId === n.id}
                        className="px-2.5 py-1 bg-emerald-600/30 hover:bg-emerald-600 text-emerald-200 rounded text-[11px] font-medium border border-emerald-500/40 transition-colors"
                      >
                        {acknowledgingId === n.id ? 'Recording...' : 'Acknowledge Receipt'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading notices...' : 'No show cause notices found.'}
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
