import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { OnboardingDetailModal } from './OnboardingDetailModal.tsx';
import { Modal } from '../common/Modal.tsx';
import {
  Clock,
  Calendar,
  UserCheck,
  AlertCircle,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Phone,
  Mail,
  Building2,
  Briefcase,
  ChevronRight,
} from 'lucide-react';

interface Props {
  onNavigateToEmployeeProfile?: (employeeId: string) => void;
}

export const PendingJoiningsView: React.FC<Props> = ({ onNavigateToEmployeeProfile }) => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  // Confirm Joining Modal
  const [confirmingRecord, setConfirmingRecord] = useState<OnboardingRecord | null>(null);
  const [actualJoiningDate, setActualJoiningDate] = useState('');
  const [joiningRemarks, setJoiningRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // No-Show Modal
  const [noShowRecord, setNoShowRecord] = useState<OnboardingRecord | null>(null);
  const [noShowReason, setNoShowReason] = useState('');

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const res = await authFetch(`/api/onboarding/records${q}`);
      if (res.ok) {
        setRecords(await res.json());
      }
    } catch (err) {
      console.error('Error fetching records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [activeCompany]);

  const handleConfirmJoining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmingRecord) return;
    setIsSubmitting(true);
    try {
      const res = await authFetch(`/api/onboarding/records/${confirmingRecord.id}/confirm-joining`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actualJoiningDate: actualJoiningDate || new Date().toISOString().split('T')[0],
          remarks: joiningRemarks,
        }),
      });

      if (res.ok) {
        setConfirmingRecord(null);
        setActualJoiningDate('');
        setJoiningRemarks('');
        fetchRecords();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to confirm joining');
      }
    } catch (err) {
      console.error(err);
      alert('Error updating joining record');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecordNoShow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noShowRecord) return;
    setIsSubmitting(true);
    try {
      const res = await authFetch(`/api/onboarding/records/${noShowRecord.id}/no-show`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: noShowReason,
        }),
      });

      if (res.ok) {
        setNoShowRecord(null);
        setNoShowReason('');
        fetchRecords();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to record no show');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const pendingList = records.filter(
    (r) =>
      r.joiningStatus === 'PENDING' &&
      (r.candidate?.fullName.toLowerCase().includes(search.toLowerCase()) ||
        r.onboardingNumber.toLowerCase().includes(search.toLowerCase()) ||
        r.designation?.designationName.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-bold text-slate-900">Pending Candidate Joinings</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Confirmed candidates expected to report for orientation, physical identity verification, and registration.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold px-3 py-1.5 bg-amber-50 text-amber-800 rounded-lg border border-amber-200">
            {pendingList.length} Pending Physical Reporting
          </span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search candidates by name, onboarding ID, or designation..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* Table / Cards */}
      {loading ? (
        <div className="py-16 text-center text-slate-400 text-xs">Loading pending joinings...</div>
      ) : pendingList.length === 0 ? (
        <div className="py-12 text-center bg-white rounded-xl border border-slate-200">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No Pending Candidate Joinings</p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            All currently initiated onboarding candidates have either already joined, or new candidates need to be initiated from accepted offers.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {pendingList.map((rec) => {
            const today = new Date().toISOString().split('T')[0];
            const isToday = rec.expectedJoiningDate === today;
            const isOverdue = rec.expectedJoiningDate < today;

            return (
              <div
                key={rec.id}
                className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">{rec.candidate?.fullName}</h3>
                      <span className="font-mono text-[10px] text-indigo-700 font-semibold">
                        {rec.onboardingNumber}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        isToday
                          ? 'bg-emerald-100 text-emerald-800'
                          : isOverdue
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {isToday ? 'Today!' : isOverdue ? 'Overdue' : 'Upcoming'}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-semibold text-slate-800">{rec.designation?.designationName}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{rec.department?.departmentName} • {rec.location?.locationName}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>Expected: <strong className="text-slate-900">{rec.expectedJoiningDate}</strong></span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>{rec.candidate?.mobile || 'No contact phone'}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRecordId(rec.id)}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                  >
                    View Checklist
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setNoShowRecord(rec);
                        setNoShowReason('');
                      }}
                      className="px-2 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold"
                    >
                      No-Show
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingRecord(rec);
                        setActualJoiningDate(new Date().toISOString().split('T')[0]);
                        setJoiningRemarks('');
                      }}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Confirm Joining</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CONFIRM JOINING MODAL */}
      <Modal
        isOpen={!!confirmingRecord}
        onClose={() => setConfirmingRecord(null)}
        title="Confirm Candidate Physical Reporting & Joining"
        maxWidth="lg"
      >
        {confirmingRecord && (
          <form onSubmit={handleConfirmJoining} className="space-y-4 text-xs">
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg leading-relaxed">
              <strong>Confirm Joining Arrival:</strong> Marking candidate as <strong>JOINED</strong> sets the official joining date and advances the candidate to the <strong>Employee Master Registration</strong> stage.
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Candidate:</span>
                <span className="font-bold text-slate-900">{confirmingRecord.candidate?.fullName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Role & Department:</span>
                <span className="font-semibold text-slate-800">
                  {confirmingRecord.designation?.designationName} • {confirmingRecord.department?.departmentName}
                </span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Actual Joining Date *</label>
              <input
                type="date"
                required
                value={actualJoiningDate}
                onChange={(e) => setActualJoiningDate(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Joining Verification Remarks</label>
              <textarea
                rows={2}
                placeholder="Physical arrival verified at reception, documents submitted..."
                value={joiningRemarks}
                onChange={(e) => setJoiningRemarks(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingRecord(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Recording...' : 'Confirm Arrival as Joined'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* RECORD NO-SHOW MODAL */}
      <Modal
        isOpen={!!noShowRecord}
        onClose={() => setNoShowRecord(null)}
        title="Record Candidate No-Show"
        maxWidth="md"
      >
        {noShowRecord && (
          <form onSubmit={handleRecordNoShow} className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg">
              Marking as <strong>NO-SHOW</strong> records that the candidate failed to report on the scheduled date without prior notice.
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Reason / Notes *</label>
              <textarea
                rows={3}
                required
                placeholder="Candidate did not answer calls, reported non-availability..."
                value={noShowReason}
                onChange={(e) => setNoShowReason(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoShowRecord(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold shadow-xs"
              >
                {isSubmitting ? 'Saving...' : 'Confirm No-Show'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Detail Modal */}
      <OnboardingDetailModal
        onboardingId={selectedRecordId}
        isOpen={!!selectedRecordId}
        onClose={() => setSelectedRecordId(null)}
        onRefresh={fetchRecords}
        onNavigateToEmployee={onNavigateToEmployeeProfile}
      />
    </div>
  );
};
