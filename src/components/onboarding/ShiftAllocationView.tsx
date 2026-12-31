import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { Modal } from '../common/Modal.tsx';
import {
  Clock,
  Calendar,
  Building2,
  Users,
  Search,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

export const ShiftAllocationView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Shift assignment modal
  const [assigningRecord, setAssigningRecord] = useState<OnboardingRecord | null>(null);
  const [shiftId, setShiftId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const [rRes, sRes] = await Promise.all([
        authFetch(`/api/onboarding/records${q}`),
        authFetch(`/api/shifts${q}`),
      ]);
      if (rRes.ok) setRecords(await rRes.json());
      if (sRes.ok) setShifts(await sRes.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeCompany]);

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningRecord) return;
    setIsSubmitting(true);
    try {
      const res = await authFetch(`/api/onboarding/records/${assigningRecord.id}/allocate`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shiftId }),
      });
      if (res.ok) {
        setAssigningRecord(null);
        fetchData();
      } else {
        alert('Failed to assign shift');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filtered = records.filter(
    (r) =>
      r.candidate?.fullName.toLowerCase().includes(search.toLowerCase()) ||
      r.onboardingNumber.toLowerCase().includes(search.toLowerCase()) ||
      (r.shift?.shiftName && r.shift.shiftName.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Shift & Calendar Allocation</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Assign working shift hours, break times, and grace thresholds for time & attendance tracking.
          </p>
        </div>

        <span className="text-xs font-semibold px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-200">
          Available Enterprise Shifts: {shifts.length}
        </span>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search candidates by name or allocated shift..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* Shift Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-3 py-12 text-center text-slate-400 text-xs">Loading shift assignments...</div>
        ) : filtered.length === 0 ? (
          <div className="col-span-3 py-12 text-center text-slate-400 text-xs">No records found.</div>
        ) : (
          filtered.map((rec) => (
            <div
              key={rec.id}
              className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{rec.candidate?.fullName}</h4>
                    <span className="font-mono text-[10px] text-indigo-700 font-semibold">
                      {rec.employee ? rec.employee.employeeId : rec.onboardingNumber}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                    {rec.department?.departmentName}
                  </span>
                </div>

                <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Assigned Shift:</span>
                    <strong className="text-indigo-900">{rec.shift?.shiftName || 'Standard General Shift'}</strong>
                  </div>
                  {rec.shift?.startTime && (
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Timings:</span>
                      <span>{rec.shift.startTime} — {rec.shift.endTime}</span>
                    </div>
                  )}
                  {rec.shift?.graceMinutesIn && (
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Grace In:</span>
                      <span>{rec.shift.graceMinutesIn} mins</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setAssigningRecord(rec);
                    setShiftId(rec.shiftId || (shifts[0]?.id || ''));
                  }}
                  className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold"
                >
                  Change Shift...
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal */}
      <Modal
        isOpen={!!assigningRecord}
        onClose={() => setAssigningRecord(null)}
        title="Assign Attendance Shift Rule"
        maxWidth="md"
      >
        {assigningRecord && (
          <form onSubmit={handleSaveShift} className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-slate-400 text-[10px] block">Candidate / Employee:</span>
              <strong className="text-slate-900">{assigningRecord.candidate?.fullName}</strong>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Select Active Shift Rule *</label>
              <select
                required
                value={shiftId}
                onChange={(e) => setShiftId(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              >
                <option value="">Select Shift</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shiftName} ({s.startTime} - {s.endTime})
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssigningRecord(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : 'Apply Shift Allocation'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
