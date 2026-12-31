import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AttendancePeriod } from '../../types/attendance.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  Lock,
  Unlock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Plus,
  RefreshCw,
  Building2,
  FileCheck2,
} from 'lucide-react';

export const AttendanceClosingView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [periods, setPeriods] = useState<AttendancePeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<AttendancePeriod | null>(null);
  const [targetStatus, setTargetStatus] = useState<'CLOSED' | 'REOPENED'>('CLOSED');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Add Form state
  const [periodCode, setPeriodCode] = useState('ATT-2026-10');
  const [periodName, setPeriodName] = useState('October 2026 Attendance Cycle');
  const [startDate, setStartDate] = useState('2026-10-01');
  const [endDate, setEndDate] = useState('2026-10-31');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchPeriods = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/attendance/periods${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setPeriods(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching periods:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPeriods();
  }, [selectedCompany]);

  const handleCreatePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !periodCode.trim() || !periodName.trim()) {
      setErrorMsg('Please complete all period parameters');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg(null);
      const res = await authFetch('/api/attendance/periods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          periodCode: periodCode.trim().toUpperCase(),
          periodName: periodName.trim(),
          startDate,
          endDate,
        }),
      });

      if (res.ok) {
        setIsAddModalOpen(false);
        await fetchPeriods();
      } else {
        const err = await res.json();
        setErrorMsg(err.message || err.error || 'Failed to create period');
      }
    } catch (err) {
      setErrorMsg('An unexpected error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenAction = (period: AttendancePeriod, status: 'CLOSED' | 'REOPENED') => {
    setSelectedPeriod(period);
    setTargetStatus(status);
    setRemarks('');
    setIsActionModalOpen(true);
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeriod) return;

    try {
      setSubmitting(true);
      const res = await authFetch(`/api/attendance/periods/${selectedPeriod.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: targetStatus,
          remarks: remarks.trim() || undefined,
        }),
      });

      if (res.ok) {
        setIsActionModalOpen(false);
        await fetchPeriods();
      }
    } catch (err) {
      console.error('Error updating period status:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'CLOSED':
        return (
          <span className="flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
            <Lock className="w-2.5 h-2.5" />
            <span>CLOSED (PAYROLL READY)</span>
          </span>
        );
      case 'REOPENED':
        return (
          <span className="flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
            <Unlock className="w-2.5 h-2.5" />
            <span>REOPENED</span>
          </span>
        );
      case 'PROCESSING':
      case 'REVIEW':
        return (
          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
            {st}
          </span>
        );
      default:
        return (
          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
            ACTIVE / OPEN
          </span>
        );
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Attendance Period Closing Engine</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Lock monthly attendance cycles so that hours, overtime, and leave deductions remain immutable during payroll generation.
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Attendance Cycle</span>
        </button>
      </div>

      {/* Integrated Closing Announcement Card */}
      <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-indigo-50 border border-emerald-200 rounded-xl p-4 text-xs shadow-xs">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-emerald-600 text-white rounded-lg shadow-xs shrink-0 mt-0.5">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-bold text-emerald-950 text-sm">
                Integrated Monthly Closing Active — No Separate Attendance Close Required
              </span>
              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                Single-Action Closing
              </span>
            </div>
            <p className="text-emerald-900/90 leading-relaxed text-xs">
              Daily attendance calculations remain continuously available for payroll processing. When payroll is finalized and the authorized user closes the payroll month, the system <strong>automatically locks all attendance records for that month</strong> and sequentially opens the next operational month. Manual closing here is optional and maintained only for audit inspections.
            </p>
          </div>
        </div>
      </div>

      {/* Warning Info Card */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold block">Attendance Immutability Guard</span>
          <p className="text-amber-800/90 mt-0.5 leading-relaxed">
            When a month is marked <strong>CLOSED</strong> (via Payroll Month Closing), all daily attendance and punch logs for that date window are permanently locked against unauthorized alterations, raw punch imports, or regularizations.
          </p>
        </div>
      </div>

      {/* Periods Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Cycle Code</th>
                <th className="py-3 px-3">Period Name</th>
                <th className="py-3 px-3">Date Range</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Closed / Audit Note</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-500 mb-2" />
                    <span>Loading attendance cycles...</span>
                  </td>
                </tr>
              ) : periods.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <span>No attendance cycles defined yet.</span>
                  </td>
                </tr>
              ) : (
                periods.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.periodCode}</td>
                    <td className="py-3 px-3 font-semibold text-slate-800">{p.periodName}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                      {formatDate(p.startDate)} → {formatDate(p.endDate)}
                    </td>
                    <td className="py-3 px-3">{getStatusBadge(p.status)}</td>
                    <td className="py-3 px-3 text-slate-500 text-[11px] max-w-xs truncate">
                      {p.remarks || (p.closedAt ? `Closed on ${formatDate(p.closedAt)}` : '—')}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {p.status === 'CLOSED' ? (
                        <button
                          onClick={() => handleOpenAction(p, 'REOPENED')}
                          className="flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-lg text-xs font-semibold transition-colors cursor-pointer ml-auto"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Reopen Period</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleOpenAction(p, 'CLOSED')}
                          className="flex items-center gap-1 px-2.5 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-lg text-xs font-semibold transition-colors cursor-pointer ml-auto"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Lock & Close</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Cycle Modal */}
      {isAddModalOpen && (
        <Modal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          title="Create New Attendance Cycle"
          maxWidth="md"
        >
          <form onSubmit={handleCreatePeriod} className="space-y-4 text-xs text-slate-700">
            {errorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">Cycle Code <span className="text-rose-500">*</span></label>
              <input
                type="text"
                placeholder="e.g. ATT-2026-10"
                value={periodCode}
                onChange={(e) => setPeriodCode(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 uppercase font-mono"
                required
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Period Description <span className="text-rose-500">*</span></label>
              <input
                type="text"
                placeholder="e.g. October 2026 Attendance Cycle"
                value={periodName}
                onChange={(e) => setPeriodName(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Start Date <span className="text-rose-500">*</span></label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">End Date <span className="text-rose-500">*</span></label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Creating...' : 'Create Cycle'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Lock / Reopen Action Modal */}
      {isActionModalOpen && selectedPeriod && (
        <Modal
          isOpen={isActionModalOpen}
          onClose={() => setIsActionModalOpen(false)}
          title={`${targetStatus === 'CLOSED' ? 'Lock & Close' : 'Reopen'} Attendance Cycle: ${selectedPeriod.periodCode}`}
          maxWidth="md"
        >
          <form onSubmit={handleStatusSubmit} className="space-y-4 text-xs text-slate-700">
            <div className={`p-3 rounded-xl border space-y-1 ${targetStatus === 'CLOSED' ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
              <span className="font-bold block">
                {targetStatus === 'CLOSED' ? 'Confirm Period Finalization' : 'Reopen Authorization Required'}
              </span>
              <p className="text-[11px] leading-relaxed">
                {targetStatus === 'CLOSED'
                  ? 'Locking this period will freeze all attendance punches and calculation results. The finalized numbers will be published for payroll processing.'
                  : 'Reopening this period will allow further edits, regularizations and recalculations. Please provide an audit justification.'}
              </p>
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Audit Reason / Justification <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="State reason for closing / reopening..."
                rows={3}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsActionModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`px-4 py-2 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                  targetStatus === 'CLOSED' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {submitting ? 'Confirming...' : `Confirm ${targetStatus}`}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
