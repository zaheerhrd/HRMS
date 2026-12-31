import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMss } from './MssContext';
import {
  History,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Calendar,
  User,
  Filter,
  FileText,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface HistoryItem {
  id: string;
  category: 'LEAVE' | 'REGULARIZATION' | 'OVERTIME' | 'PERFORMANCE' | 'REQUISITION';
  referenceId: string;
  employeeCode: string;
  employeeName: string;
  departmentName?: string;
  decision: 'APPROVED' | 'REJECTED' | 'ASSESSED';
  decisionDate: string;
  remarks?: string;
  details?: string;
}

export const MssApprovalHistorySubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeManagerId, managerProfile } = useMss();

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const fetchHistory = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await authFetch(
        `/api/mss/history${activeManagerId ? `?asManagerId=${activeManagerId}` : ''}`
      );
      if (res.ok) {
        const data = await res.json();
        setHistory(data || []);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to fetch approval history');
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching approval history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [activeManagerId]);

  const filtered = history.filter((h) => {
    if (categoryFilter !== 'ALL' && h.category !== categoryFilter) return false;
    if (
      searchTerm &&
      !h.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) &&
      !h.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()) &&
      !h.details?.toLowerCase().includes(searchTerm.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const getDecisionBadge = (decision: string) => {
    switch (decision) {
      case 'APPROVED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'REJECTED':
        return 'bg-rose-100 text-rose-800 border-rose-300';
      default:
        return 'bg-indigo-100 text-indigo-800 border-indigo-300';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 text-white flex items-center justify-center font-bold shadow-xs">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                My Supervisory Decision History
              </h2>
              <p className="text-xs text-slate-500">
                Audit trail of all leave, attendance adjustment, and overtime approvals made by you
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchHistory}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer self-end md:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Audit</span>
        </button>
      </div>

      {/* Filter and Search */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {['ALL', 'LEAVE', 'REGULARIZATION', 'OVERTIME', 'PERFORMANCE'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat === 'ALL' ? 'All Decisions' : cat}
            </button>
          ))}
        </div>

        <div className="relative max-w-xs w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search history..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
          />
        </div>
      </div>

      {/* History Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-slate-500" />
            <span>Loading decision history...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-xs flex flex-col items-center justify-center gap-2">
            <AlertCircle className="w-6 h-6" />
            <span>{error}</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <History className="w-8 h-8 text-slate-300" />
            <span className="font-semibold text-slate-700 text-sm">No Decisions Logged</span>
            <span>You have not made any approvals or rejections in this category yet.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Decision</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4">Manager Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {item.decisionDate}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-slate-800">{formatStatusLabel(item.category)}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{item.employeeName}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.employeeCode} {item.departmentName ? `• ${item.departmentName}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${getDecisionBadge(
                          item.decision
                        )}`}
                      >
                        {item.decision === 'APPROVED' ? (
                          <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
                        ) : item.decision === 'REJECTED' ? (
                          <XCircle className="w-3 h-3 mr-1 text-rose-600" />
                        ) : null}
                        {item.decision}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 max-w-xs">
                      {item.details || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 max-w-xs italic">
                      {item.remarks ? `"${item.remarks}"` : <span className="text-slate-400 not-italic">No remarks</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
