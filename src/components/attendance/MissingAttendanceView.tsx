import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DailyAttendanceRecord } from '../../types/attendance.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import {
  AlertCircle,
  Clock,
  Search,
  Filter,
  CheckCircle2,
  Calendar,
  SlidersHorizontal,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';

export const MissingAttendanceView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [records, setRecords] = useState<DailyAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const todayIso = new Date().toISOString().split('T')[0];
  const [fromDate, setFromDate] = useState<string>(todayIso);
  const [toDate, setToDate] = useState<string>(todayIso);
  const [searchTerm, setSearchTerm] = useState('');

  // Regularize modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [targetRecord, setTargetRecord] = useState<DailyAttendanceRecord | null>(null);
  const [regType, setRegType] = useState('MISSING_OUT');
  const [regIn, setRegIn] = useState('09:00');
  const [regOut, setRegOut] = useState('18:00');
  const [regReason, setRegReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);

  const normalizeDateKey = (value?: string | null) => String(value || '').slice(0, 10);

  const fetchMissing = async () => {
    if (!fromDate || !toDate) return;
    try {
      setLoading(true);
      const start = fromDate <= toDate ? fromDate : toDate;
      const end = fromDate <= toDate ? toDate : fromDate;
      const dailyParams = new URLSearchParams();
      if (selectedCompany?.id) dailyParams.set('companyId', selectedCompany.id);
      dailyParams.set('dateFrom', start);
      dailyParams.set('dateTo', end);

      const regParams = new URLSearchParams();
      if (selectedCompany?.id) regParams.set('companyId', selectedCompany.id);
      regParams.set('status', 'ALL');

      const [dailyRes, regRes] = await Promise.all([
        authFetch(`/api/attendance/daily?${dailyParams.toString()}`),
        authFetch(`/api/attendance/regularizations?${regParams.toString()}`),
      ]);

      const pendingKeys = new Set<string>();
      if (regRes.ok) {
        const regList = await regRes.json();
        if (Array.isArray(regList)) {
          for (const reg of regList) {
            const st = String(reg?.status || '').toUpperCase();
            if (st === 'SUBMITTED' || st === 'PENDING') {
              pendingKeys.add(`${reg.employeeId}|${normalizeDateKey(reg.attendanceDate)}`);
            }
          }
        }
      }

      if (dailyRes.ok) {
        const data: DailyAttendanceRecord[] = await dailyRes.json();
        // Missing punch or incomplete sequences
        const allMissing = (Array.isArray(data) ? data : []).filter(
          (r) =>
            r.attendanceStatus === 'MISSING_PUNCH' ||
            r.attendanceStatus === 'INCOMPLETE' ||
            (r.actualIn && !r.actualOut) ||
            (!r.actualIn && r.actualOut)
        );
        // Hide entries that already have a regularization waiting in the Approval Queue
        const actionableMissing = allMissing.filter(
          (r) => !pendingKeys.has(`${r.employeeId}|${normalizeDateKey(r.attendanceDate)}`)
        );
        setPendingApprovalCount(allMissing.length - actionableMissing.length);

        actionableMissing.sort((a, b) => {
          const dCmp = String(b.attendanceDate || '').localeCompare(String(a.attendanceDate || ''));
          if (dCmp !== 0) return dCmp;
          return String(a.employeeName || '').localeCompare(String(b.employeeName || ''));
        });
        setRecords(actionableMissing);
      }
    } catch (err) {
      console.error('Error fetching missing records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMissing();
  }, [selectedCompany, fromDate, toDate]);

  const filtered = records.filter(
    (r) =>
      r.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.departmentName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const openRegularize = (rec: DailyAttendanceRecord) => {
    setTargetRecord(rec);
    const missingIn = !rec.actualIn && !!rec.actualOut;
    setRegType(missingIn ? 'MISSING_IN' : 'MISSING_OUT');
    setRegIn(rec.actualIn || rec.scheduledIn || '09:00');
    setRegOut(rec.actualOut || rec.scheduledOut || '18:00');
    setRegReason('');
    setSubmitError(null);
    setIsModalOpen(true);
  };

  const handleRegularizeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRecord || !regReason.trim()) return;

    try {
      setSubmitting(true);
      setSubmitError(null);
      const res = await authFetch('/api/attendance/regularizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: targetRecord.companyId || selectedCompany?.id,
          employeeId: targetRecord.employeeId,
          attendanceDate: normalizeDateKey(targetRecord.attendanceDate),
          regularizationType: regType,
          requestedIn: regIn,
          requestedOut: regOut,
          reason: regReason.trim(),
        }),
      });

      if (res.ok) {
        const submittedKey = `${targetRecord.employeeId}|${normalizeDateKey(targetRecord.attendanceDate)}`;
        setRecords((prev) =>
          prev.filter((r) => `${r.employeeId}|${normalizeDateKey(r.attendanceDate)}` !== submittedKey)
        );
        setPendingApprovalCount((prev) => prev + 1);
        setIsModalOpen(false);
        await fetchMissing();
      } else {
        const errData = await res.json().catch(() => null);
        setSubmitError(errData?.error || 'Failed to submit regularization request.');
        if (res.status === 409) {
          await fetchMissing();
        }
      }
    } catch (err) {
      console.error('Error submitting regularization:', err);
      setSubmitError('Network error while submitting regularization request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Missing Punches & Incomplete Sequences</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Identify single punch anomalies (Check-In without Check-Out or Check-Out without Check-In) for prompt regularization.
            {pendingApprovalCount > 0 && (
              <span className="ml-1.5 text-indigo-600 font-medium">
                {pendingApprovalCount} pending in Approval Queue.
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <span>From</span>
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => {
                const next = e.target.value;
                setFromDate(next);
                if (next && toDate && next > toDate) {
                  setToDate(next);
                }
              }}
              aria-label="From date"
              className="px-3 py-1.5 bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <span>To</span>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => {
                const next = e.target.value;
                setToDate(next);
                if (next && fromDate && next < fromDate) {
                  setFromDate(next);
                }
              }}
              aria-label="To date"
              className="px-3 py-1.5 bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </label>
        </div>
      </div>

      {/* Search */}
      <div className="relative w-full sm:w-80">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search employee by name or ID..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Shift</th>
                <th className="py-3 px-3">Recorded Punches</th>
                <th className="py-3 px-3">Missing Anomaly</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                      <span>Scanning for missing punches...</span>
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                    <span className="font-semibold text-slate-700 block">No Missing Punches</span>
                    <span className="text-xs text-slate-400">
                      {fromDate === toDate
                        ? 'All punch records are balanced and complete for this date.'
                        : 'All punch records are balanced and complete for the selected date range.'}
                    </span>
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const missingType = !r.actualIn && !!r.actualOut ? 'Missing IN' : 'Missing OUT';
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{r.employeeName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {r.employeeCode} • {r.departmentName}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono font-medium">{formatDate(r.attendanceDate)}</td>
                      <td className="py-3 px-3">
                        <span className="font-medium text-slate-800">{r.shiftName || 'General'}</span>
                        <div className="text-[10px] text-slate-400">{r.scheduledIn} - {r.scheduledOut}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <span className={r.actualIn ? 'text-emerald-700 font-semibold' : 'text-rose-500 font-bold'}>
                          {r.actualIn || 'Missing'}
                        </span>
                        <span className="text-slate-400 mx-1">→</span>
                        <span className={r.actualOut ? 'text-emerald-700 font-semibold' : 'text-rose-500 font-bold'}>
                          {r.actualOut || 'Missing'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-200">
                          {formatStatusLabel(missingType)}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                          {formatStatusLabel(r.attendanceStatus)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={() => openRegularize(r)}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
                        >
                          Regularize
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

      {/* Regularize Modal */}
      {isModalOpen && targetRecord && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={`Regularize Missing Punch: ${targetRecord.employeeName}`}
          maxWidth="md"
        >
          <form onSubmit={handleRegularizeSubmit} className="space-y-4 text-xs text-slate-700">
            <div className="bg-orange-50/70 p-3 rounded-xl border border-orange-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span className="font-semibold text-slate-900">{formatDate(targetRecord.attendanceDate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Recorded Punches:</span>
                <span className="font-mono">{targetRecord.actualIn || 'MISSING'} → {targetRecord.actualOut || 'MISSING'}</span>
              </div>
            </div>

            {submitError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                {submitError}
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">Regularization Reason Type</label>
              <select
                value={regType}
                onChange={(e) => setRegType(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="MISSING_OUT">Forgot to Punch Out</option>
                <option value="MISSING_IN">Forgot to Punch In</option>
                <option value="WRONG_PUNCH">Biometric Machine Offline</option>
                <option value="OFFICIAL_DUTY">Official Duty at Client Site</option>
                <option value="FIELD_VISIT">Field Inspection</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Actual / Corrected IN</label>
                <input
                  type="time"
                  value={regIn}
                  onChange={(e) => setRegIn(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Actual / Corrected OUT</label>
                <input
                  type="time"
                  value={regOut}
                  onChange={(e) => setRegOut(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Reason / Explanation <span className="text-rose-500">*</span></label>
              <textarea
                value={regReason}
                onChange={(e) => setRegReason(e.target.value)}
                placeholder="State the reason why the punch was missed..."
                rows={3}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Regularization'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
