import React, { useState, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  DollarSign,
  Loader2,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { ComplianceCalendarEvent } from '../../types/compliance.ts';
import { formatDate } from '../../utils/dateUtils.ts';

interface ComplianceCalendarViewProps {
  onOpenAddEvent: () => void;
}

export const ComplianceCalendarView: React.FC<ComplianceCalendarViewProps> = ({ onOpenAddEvent }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [events, setEvents] = useState<ComplianceCalendarEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEventToComplete, setSelectedEventToComplete] = useState<ComplianceCalendarEvent | null>(null);
  const [subRef, setSubRef] = useState('');
  const [payRef, setPayRef] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchCalendar();
  }, [selectedCompanyId]);

  const fetchCalendar = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/compliance/calendar');
      if (res.ok) {
        const json = await res.json();
        setEvents(json.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventToComplete) return;
    try {
      setSaving(true);
      const res = await authFetch(`/api/compliance/calendar/${selectedEventToComplete.id}/complete`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submissionReference: subRef,
          paymentReference: payRef,
        }),
      });
      if (res.ok) {
        setSelectedEventToComplete(null);
        setSubRef('');
        setPayRef('');
        fetchCalendar();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const filtered = events.filter((ev) => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      ev.obligationTitle.toLowerCase().includes(q) ||
      ev.statutoryCategory.toLowerCase().includes(q) ||
      (ev.periodIdentifier && ev.periodIdentifier.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Top Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by statutory deadline or category..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>
        </div>

        <button
          onClick={onOpenAddEvent}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Add Recurring Statutory Obligation</span>
        </button>
      </div>

      {/* Events Table */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
          <p className="text-xs">Loading compliance calendar deadlines...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <CalendarIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-slate-700">No scheduled obligations</h4>
          <p className="text-xs text-slate-400 mt-1">Calendar events will automatically sync from monthly statutory schedules.</p>
        </div>
      ) : (
        <div className="bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Statutory Obligation</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Period</th>
                  <th className="p-3">Frequency</th>
                  <th className="p-3">Due Date</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filtered.map((ev) => {
                  const isOverdue = new Date(ev.dueDate) < new Date() && ev.status !== 'COMPLETED';
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-900">
                        <div>{ev.obligationTitle}</div>
                        {ev.applicableLaw && (
                          <div className="text-[10px] text-slate-400 font-normal">{ev.applicableLaw}</div>
                        )}
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase">
                          {ev.statutoryCategory}
                        </span>
                      </td>
                      <td className="p-3 font-medium">{ev.periodIdentifier || '—'}</td>
                      <td className="p-3 text-[11px]">{ev.frequency}</td>
                      <td className="p-3 font-bold font-mono">
                        <span className={isOverdue ? 'text-rose-600' : 'text-slate-900'}>
                          {formatDate(ev.dueDate)}
                        </span>
                      </td>
                      <td className="p-3 font-mono font-medium">
                        {ev.amount ? `PKR ${Number(ev.amount).toLocaleString()}` : '—'}
                      </td>
                      <td className="p-3">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          ev.status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : isOverdue
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        }`}>
                          {isOverdue ? 'OVERDUE' : ev.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {ev.status !== 'COMPLETED' && (
                          <button
                            onClick={() => setSelectedEventToComplete(ev)}
                            className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Mark Paid / Filed</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Complete Modal */}
      {selectedEventToComplete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white text-slate-900 rounded-2xl shadow-xl max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Confirm Statutory Obligation Completion
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {selectedEventToComplete.obligationTitle} ({selectedEventToComplete.periodIdentifier})
            </p>

            <form onSubmit={handleComplete} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Challan / CPR / Bank Receipt #
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CPR-2026-991204"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Submission / Filing Reference (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. EOBI/FILING/2026-10"
                  value={subRef}
                  onChange={(e) => setSubRef(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedEventToComplete(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl flex items-center gap-1.5"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save & Complete Obligation</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
