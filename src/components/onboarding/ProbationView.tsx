import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import {
  Clock,
  Calendar,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  Search,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const ProbationView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [probations, setProbations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Evaluation Modal
  const [evaluatingRecord, setEvaluatingRecord] = useState<any | null>(null);
  const [evalStatus, setEvalStatus] = useState('CONFIRMED');
  const [reviewNotes, setReviewNotes] = useState('');
  const [extendedUntilDate, setExtendedUntilDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchProbations = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/onboarding/probations');
      if (res.ok) {
        setProbations(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProbations();
  }, [activeCompany]);

  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluatingRecord) return;
    setIsSubmitting(true);
    try {
      const res = await authFetch(`/api/onboarding/probations/${evaluatingRecord.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: evalStatus,
          reviewNotes,
          extendedUntilDate: evalStatus === 'EXTENDED' ? extendedUntilDate : null,
        }),
      });

      if (res.ok) {
        setEvaluatingRecord(null);
        setReviewNotes('');
        setExtendedUntilDate('');
        fetchProbations();
      } else {
        alert('Failed to update probation evaluation');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filtered = probations.filter(
    (p) =>
      p.employeeName?.toLowerCase().includes(search.toLowerCase()) ||
      p.employeeId?.toLowerCase().includes(search.toLowerCase()) ||
      p.status?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Probation Lifecycle & Confirmation Milestones</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Monitor 3 to 6-month probationary periods, schedule performance appraisals, and record permanent confirmation decisions.
          </p>
        </div>

        <span className="text-xs font-semibold px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-200">
          In Probation: {probations.length} Active Records
        </span>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search probation records by employee name, ID, or status..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* Probations Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-3.5">Employee ID & Name</th>
                <th className="p-3.5">Probation Duration</th>
                <th className="p-3.5">Start Date</th>
                <th className="p-3.5">End Date</th>
                <th className="p-3.5">Confirmation Due Date</th>
                <th className="p-3.5">Evaluation Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">Loading probation records...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">No active probation records found.</td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const today = new Date().toISOString().split('T')[0];
                  const isDue = p.confirmationDueDate <= today && p.status === 'IN_PROGRESS';

                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="p-3.5">
                        <div className="font-bold text-slate-900">{p.employeeName || 'New Employee'}</div>
                        <div className="font-mono text-[10px] text-emerald-700 font-semibold">{p.employeeCode}</div>
                      </td>
                      <td className="p-3.5 font-bold text-slate-800">
                        {p.probationPeriodMonths} Months
                      </td>
                      <td className="p-3.5 text-slate-600">{p.probationStartDate}</td>
                      <td className="p-3.5 text-slate-600">{p.probationEndDate}</td>
                      <td className="p-3.5">
                        <span className={`font-semibold ${isDue ? 'text-rose-600 font-bold' : 'text-slate-800'}`}>
                          {p.confirmationDueDate}
                        </span>
                        {isDue && (
                          <span className="block text-[9px] text-rose-500 font-bold uppercase">Due for Review</span>
                        )}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            p.status === 'CONFIRMED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'EXTENDED'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {formatStatusLabel(p.status)}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEvaluatingRecord(p);
                            setEvalStatus(p.status === 'IN_PROGRESS' ? 'CONFIRMED' : p.status);
                            setReviewNotes(p.reviewNotes || '');
                          }}
                          className="px-3 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold"
                        >
                          Evaluate...
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* EVALUATION MODAL */}
      <Modal
        isOpen={!!evaluatingRecord}
        onClose={() => setEvaluatingRecord(null)}
        title="Probation Appraisal & Confirmation Decision"
        maxWidth="md"
      >
        {evaluatingRecord && (
          <form onSubmit={handleSaveEvaluation} className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Employee:</span>
                <strong className="text-slate-900">{evaluatingRecord.employeeName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Probation Window:</span>
                <span className="text-slate-700 font-medium">
                  {evaluatingRecord.probationStartDate} to {evaluatingRecord.probationEndDate}
                </span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Confirmation Status Decision *</label>
              <select
                value={evalStatus}
                onChange={(e) => setEvalStatus(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              >
                <option value="CONFIRMED">CONFIRMED (Permanently Confirm in Service)</option>
                <option value="EXTENDED">EXTENDED (Extend Probationary Period)</option>
                <option value="NOT_CONFIRMED">NOT_CONFIRMED (Separation Recommended)</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
              </select>
            </div>

            {evalStatus === 'EXTENDED' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Extended Until Date *</label>
                <input
                  type="date"
                  required
                  value={extendedUntilDate}
                  onChange={(e) => setExtendedUntilDate(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Manager Appraisal / Review Notes</label>
              <textarea
                rows={3}
                placeholder="Supervisor feedback on technical competence, punctuality, and cultural fit..."
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEvaluatingRecord(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Recording...' : 'Record Decision'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
