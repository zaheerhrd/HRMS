import React, { useState, useEffect } from 'react';
import { FileText, Search, CheckCircle2, AlertTriangle, Scale, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineAppeal } from '../../types/discipline.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const DisciplineAppealsView: React.FC = () => {
  const { authFetch } = useAuth();
  const [appeals, setAppeals] = useState<DisciplineAppeal[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAppeal, setSelectedAppeal] = useState<DisciplineAppeal | null>(null);
  const [outcome, setOutcome] = useState<'UPHOLD' | 'MODIFY' | 'REVERSE' | 'REMAND_FOR_REVIEW'>('UPHOLD');
  const [decisionReason, setDecisionReason] = useState('');
  const [modifiedDetails, setModifiedDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchAppeals();
  }, []);

  const fetchAppeals = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/discipline/appeals');
      if (res.ok) {
        const data = await res.json();
        setAppeals(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRecordOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppeal || !decisionReason.trim()) return;
    try {
      setSubmitting(true);
      const res = await authFetch(`/api/discipline/appeals/${selectedAppeal.id}/outcome`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appealOutcome: outcome,
          decisionReason,
          modifiedActionDetails: modifiedDetails || null,
        }),
      });
      if (res.ok) {
        setSelectedAppeal(null);
        setDecisionReason('');
        setModifiedDetails('');
        fetchAppeals();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = appeals.filter((a) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchNum = a.appealNumber.toLowerCase().includes(term);
      const matchEmp = a.employeeName?.toLowerCase().includes(term) || a.employeeCode?.toLowerCase().includes(term);
      const matchCase = a.caseNumber?.toLowerCase().includes(term);
      if (!matchNum && !matchEmp && !matchCase) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Scale className="w-4 h-4 text-pink-400" />
            <span>Disciplinary Appeals & Appellate Reviews</span>
          </h3>
          <p className="text-xs text-slate-400">Formal appeals lodged against disciplinary decisions heard by the Appellate Authority</p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search appeal #, employee, case..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-pink-500"
          />
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Appeal #</th>
                <th className="py-3 px-4">Case #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Appeal Date</th>
                <th className="py-3 px-4">Grounds of Appeal</th>
                <th className="py-3 px-4">Outcome</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((a) => (
                <tr key={a.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-pink-400 whitespace-nowrap">{a.appealNumber}</td>
                  <td className="py-3 px-4 font-mono text-indigo-400 whitespace-nowrap">{a.caseNumber}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{a.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{a.employeeCode}</div>
                  </td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{a.appealDate}</td>
                  <td className="py-3 px-4 max-w-sm">
                    <p className="line-clamp-2 text-slate-300">{a.grounds}</p>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {a.appealOutcome ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-white">
                        {a.appealOutcome}
                      </span>
                    ) : (
                      <span className="text-slate-500 text-[10px]">Pending Review</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-[10px] bg-pink-950/60 text-pink-300 border border-pink-800/40 px-2 py-0.5 rounded font-mono font-medium">
                      {formatStatusLabel(a.status)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {!a.appealOutcome && (
                      <button
                        onClick={() => setSelectedAppeal(a)}
                        className="px-2.5 py-1 bg-pink-600/30 hover:bg-pink-600 text-pink-200 rounded text-[11px] font-medium border border-pink-500/40 transition-colors"
                      >
                        Determine Appeal
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading appeals...' : 'No disciplinary appeals lodged.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedAppeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 text-slate-200 shadow-2xl relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Scale className="w-4 h-4 text-pink-400" />
                <span>Appellate Determination</span>
              </h3>
              <button onClick={() => setSelectedAppeal(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRecordOutcome} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Appellate Outcome *</label>
                <select
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-white"
                >
                  <option value="UPHOLD">Uphold Decision (Reject Appeal)</option>
                  <option value="MODIFY">Modify Sanction / Penalty</option>
                  <option value="REVERSE">Reverse Decision (Exonerate)</option>
                  <option value="REMAND_FOR_REVIEW">Remand for De-Novo Inquiry</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Decision Reasoning *</label>
                <textarea
                  rows={4}
                  placeholder="Legal and procedural reasoning supporting the appellate determination..."
                  value={decisionReason}
                  onChange={(e) => setDecisionReason(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-white"
                />
              </div>

              {outcome === 'MODIFY' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Modified Sanction Details</label>
                  <input
                    type="text"
                    placeholder="e.g. Reduced from Final Warning to Written Warning"
                    value={modifiedDetails}
                    onChange={(e) => setModifiedDetails(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-white"
                  />
                </div>
              )}

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedAppeal(null)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-pink-600 hover:bg-pink-500 text-white rounded text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Record Outcome'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
