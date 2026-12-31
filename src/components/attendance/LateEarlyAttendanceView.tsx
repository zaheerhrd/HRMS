import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DailyAttendanceRecord } from '../../types/attendance.ts';
import { Modal } from '../common/Modal.tsx';
import {
  Clock,
  AlertTriangle,
  Search,
  Filter,
  SlidersHorizontal,
  Download,
  Calendar,
  RefreshCw,
  LogOut,
  ArrowRight,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const LateEarlyAttendanceView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeTab, setActiveTab] = useState<'LATE' | 'EARLY'>('LATE');
  const [records, setRecords] = useState<DailyAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [searchTerm, setSearchTerm] = useState('');

  // Regularize Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [targetRecord, setTargetRecord] = useState<DailyAttendanceRecord | null>(null);
  const [regType, setRegType] = useState('EXCUSED_LATE');
  const [regIn, setRegIn] = useState('09:00');
  const [regOut, setRegOut] = useState('18:00');
  const [regReason, setRegReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchExceptions = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `companyId=${selectedCompany.id}&` : '';
      const res = await authFetch(`/api/attendance/daily?${compParam}date=${selectedDate}`);
      if (res.ok) {
        const data: DailyAttendanceRecord[] = await res.json();
        setRecords(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching exceptions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExceptions();
  }, [selectedCompany, selectedDate]);

  const lateRecords = records.filter((r) => r.lateMinutes > 0 || r.isLate);
  const earlyRecords = records.filter((r) => r.earlyDepartureMinutes > 0);

  const activeRecords = activeTab === 'LATE' ? lateRecords : earlyRecords;

  const filtered = activeRecords.filter(
    (r) =>
      r.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.departmentName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const openRegularize = (rec: DailyAttendanceRecord) => {
    setTargetRecord(rec);
    setRegType(activeTab === 'LATE' ? 'EXCUSED_LATE' : 'OFFICIAL_DUTY');
    setRegIn(rec.actualIn || rec.scheduledIn || '09:00');
    setRegOut(rec.actualOut || rec.scheduledOut || '18:00');
    setRegReason('');
    setIsModalOpen(true);
  };

  const handleRegularizeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRecord || !regReason.trim()) return;

    try {
      setSubmitting(true);
      const res = await authFetch('/api/attendance/regularizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: targetRecord.employeeId,
          attendanceDate: targetRecord.attendanceDate,
          regularizationType: regType,
          requestedIn: regIn,
          requestedOut: regOut,
          reason: regReason.trim(),
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        await fetchExceptions();
      }
    } catch (err) {
      console.error('Error submitting regularization:', err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Late Coming & Early Leaving Exceptions</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time tardiness monitoring and premature departures against configured shift grace windows.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex justify-between items-center flex-wrap gap-3">
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('LATE')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'LATE'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Late Arrivals ({lateRecords.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('EARLY')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'EARLY'
                ? 'bg-rose-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Early Departures ({earlyRecords.length})</span>
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search employee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-3">Shift</th>
                <th className="py-3 px-3">Scheduled Timing</th>
                <th className="py-3 px-3">Actual Timing</th>
                <th className="py-3 px-3">{activeTab === 'LATE' ? 'Late Minutes' : 'Early Departure'}</th>
                <th className="py-3 px-3">Worked Hours</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                      <span>Loading tardiness records...</span>
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <span>No {activeTab === 'LATE' ? 'late arrivals' : 'early departures'} recorded on this date.</span>
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{r.employeeName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {r.employeeCode} • {r.departmentName}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-800">{r.shiftName || 'General'}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                      {r.scheduledIn} → {r.scheduledOut}
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-900">
                      {r.actualIn || '—'} → {r.actualOut || '—'}
                    </td>
                    <td className="py-3 px-3">
                      {activeTab === 'LATE' ? (
                        <span className="font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full text-[11px]">
                          +{r.lateMinutes} mins late
                        </span>
                      ) : (
                        <span className="font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full text-[11px]">
                          -{r.earlyDepartureMinutes} mins early
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono font-medium">{r.workedHours}h</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {formatStatusLabel(r.attendanceStatus)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => openRegularize(r)}
                        className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        Regularize
                      </button>
                    </td>
                  </tr>
                ))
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
          title={`Regularize ${activeTab === 'LATE' ? 'Late Arrival' : 'Early Leave'}: ${targetRecord.employeeName}`}
          maxWidth="md"
        >
          <form onSubmit={handleRegularizeSubmit} className="space-y-4 text-xs text-slate-700">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span className="font-semibold text-slate-900">{formatDate(targetRecord.attendanceDate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Actual Timing:</span>
                <span className="font-mono text-slate-800">{targetRecord.actualIn || '—'} → {targetRecord.actualOut || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{activeTab === 'LATE' ? 'Late Time:' : 'Early Departure:'}</span>
                <span className="font-bold text-rose-700">
                  {activeTab === 'LATE' ? `${targetRecord.lateMinutes} mins` : `${targetRecord.earlyDepartureMinutes} mins`}
                </span>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Regularization Reason Type</label>
              <select
                value={regType}
                onChange={(e) => setRegType(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="EXCUSED_LATE">Excused Late Arrival (Traffic/Transit)</option>
                <option value="OFFICIAL_DUTY">Official Duty / Client Site</option>
                <option value="FIELD_VISIT">Field Visit</option>
                <option value="WRONG_PUNCH">Biometric Sensor Error</option>
                <option value="MANUAL_ATTENDANCE">Approved Half-Day Absence</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Adjusted IN</label>
                <input
                  type="time"
                  value={regIn}
                  onChange={(e) => setRegIn(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Adjusted OUT</label>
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
              <label className="block font-semibold mb-1">Justification <span className="text-rose-500">*</span></label>
              <textarea
                value={regReason}
                onChange={(e) => setRegReason(e.target.value)}
                placeholder="State the reason for waiver or adjustment..."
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
