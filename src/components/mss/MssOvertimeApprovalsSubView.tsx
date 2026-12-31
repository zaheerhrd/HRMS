import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMss } from './MssContext';
import {
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Search,
  Filter,
  RefreshCw,
  Calendar,
  User,
  Building2,
  ChevronRight,
  ShieldCheck,
  TrendingUp,
  FileText,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';

interface OvertimePendingRecord {
  id: string;
  attendanceDate: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName?: string;
  shiftName?: string;
  shiftHours?: number;
  workedHours?: number;
  calculatedOvertimeHours?: number;
  approvedOvertimeHours?: number;
  overtimeCategory?: string;
  overtimeReason?: string;
  status: string;
  firstIn?: string;
  lastOut?: string;
}

export const MssOvertimeApprovalsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeManagerId, managerProfile } = useMss();

  const [records, setRecords] = useState<OvertimePendingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Approval / Rejection Modal State
  const [selectedRecord, setSelectedRecord] = useState<OvertimePendingRecord | null>(null);
  const [actionType, setActionType] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [approvedHours, setApprovedHours] = useState<number>(0);
  const [remarks, setRemarks] = useState('');
  const [processing, setProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchPendingOvertimes = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await authFetch(
        `/api/mss/overtimes/pending${activeManagerId ? `?asManagerId=${activeManagerId}` : ''}`
      );
      if (res.ok) {
        const data = await res.json();
        setRecords(data || []);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to fetch pending overtime records');
      }
    } catch (e: any) {
      setError(e.message || 'Error loading overtime approvals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPendingOvertimes();
  }, [activeManagerId]);

  const handleOpenAction = (record: OvertimePendingRecord, type: 'APPROVE' | 'REJECT') => {
    setSelectedRecord(record);
    setActionType(type);
    setApprovedHours(record.calculatedOvertimeHours || 0);
    setRemarks('');
  };

  const handleConfirmAction = async () => {
    if (!selectedRecord || !actionType) return;
    if (actionType === 'REJECT' && !remarks.trim()) {
      alert('Please provide a reason/remarks for rejection.');
      return;
    }
    if (actionType === 'APPROVE' && (isNaN(approvedHours) || approvedHours < 0)) {
      alert('Please provide valid approved overtime hours (>= 0).');
      return;
    }

    try {
      setProcessing(true);
      const endpoint =
        actionType === 'APPROVE'
          ? `/api/mss/overtimes/${selectedRecord.id}/approve`
          : `/api/mss/overtimes/${selectedRecord.id}/reject`;

      const res = await authFetch(
        `${endpoint}${activeManagerId ? `?asManagerId=${activeManagerId}` : ''}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            approvedHours,
            remarks: remarks.trim() || undefined,
          }),
        }
      );

      if (res.ok) {
        setSuccessMessage(
          `Overtime ${actionType === 'APPROVE' ? 'approved' : 'rejected'} successfully for ${selectedRecord.employeeName}`
        );
        setSelectedRecord(null);
        setActionType(null);
        await fetchPendingOvertimes();
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        const err = await res.json();
        alert(err.error || `Failed to ${actionType.toLowerCase()} overtime`);
      }
    } catch (e: any) {
      alert(e.message || 'Error updating overtime status');
    } finally {
      setProcessing(false);
    }
  };

  const filteredRecords = records.filter(
    (r) =>
      r.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.departmentName && r.departmentName.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 text-white flex items-center justify-center font-bold shadow-xs">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Pending Overtime Approvals
              </h2>
              <p className="text-xs text-slate-500">
                Review and authorize overtime hours for team members within your authorized supervisory scope
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-center">
          <button
            type="button"
            onClick={fetchPendingOvertimes}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Success Notification */}
      {successMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-medium flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by employee name, ID or department..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
          />
        </div>
        <div className="text-xs text-slate-500 flex items-center gap-2">
          <span className="font-semibold text-slate-800">{filteredRecords.length}</span>
          <span>pending requests</span>
        </div>
      </div>

      {/* Records Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-amber-500" />
            <span>Loading pending overtime records...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-xs flex flex-col items-center justify-center gap-2">
            <AlertCircle className="w-6 h-6" />
            <span>{error}</span>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500" />
            <span className="font-semibold text-slate-700 text-sm">All Caught Up!</span>
            <span>No pending overtime approvals in your authorized team scope.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Attendance Date</th>
                  <th className="py-3 px-4">Shift & Punches</th>
                  <th className="py-3 px-4">Worked Hrs</th>
                  <th className="py-3 px-4">Calculated OT</th>
                  <th className="py-3 px-4">Category / Reason</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-xs">
                          {r.employeeName.charAt(0)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{r.employeeName}</div>
                          <div className="text-[11px] text-slate-500">
                            {r.employeeCode} • {r.departmentName || 'Operations'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-800">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>{formatDate(r.attendanceDate)}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-slate-800 font-medium">{r.shiftName || 'Standard Shift'}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        IN: {r.firstIn ? r.firstIn.slice(0, 5) : '—'} • OUT: {r.lastOut ? r.lastOut.slice(0, 5) : '—'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-800">
                      {r.workedHours != null ? `${Number(r.workedHours).toFixed(1)} hrs` : '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono font-bold text-amber-800 bg-amber-100 border border-amber-300">
                        +{Number(r.calculatedOvertimeHours || 0).toFixed(1)} hrs
                      </span>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-medium text-slate-800">{r.overtimeCategory || 'Normal Working OT'}</div>
                      <div className="text-[11px] text-slate-500 truncate" title={r.overtimeReason}>
                        {r.overtimeReason || 'Operational workload completion'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenAction(r, 'APPROVE')}
                          className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAction(r, 'REJECT')}
                          className="px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Action Modal */}
      {selectedRecord && actionType && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className={`p-4 text-white flex items-center justify-between ${
              actionType === 'APPROVE'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-700'
                : 'bg-gradient-to-r from-rose-600 to-red-700'
            }`}>
              <div className="flex items-center gap-2">
                {actionType === 'APPROVE' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-200" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-200" />
                )}
                <h3 className="font-bold text-sm">
                  {actionType === 'APPROVE' ? 'Approve Overtime Request' : 'Reject Overtime Request'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedRecord(null);
                  setActionType(null);
                }}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Employee:</span>
                  <span className="font-bold text-slate-900">
                    {selectedRecord.employeeName} ({selectedRecord.employeeCode})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Attendance Date:</span>
                  <span className="font-semibold text-slate-800">{formatDate(selectedRecord.attendanceDate)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Calculated OT:</span>
                  <span className="font-mono font-bold text-amber-700">
                    +{Number(selectedRecord.calculatedOvertimeHours || 0).toFixed(1)} hrs
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Worked Total:</span>
                  <span className="font-mono text-slate-700">
                    {Number(selectedRecord.workedHours || 0).toFixed(1)} hrs
                  </span>
                </div>
              </div>

              {actionType === 'APPROVE' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Authorized Overtime Hours *
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="12"
                    value={approvedHours}
                    onChange={(e) => setApprovedHours(parseFloat(e.target.value) || 0)}
                    className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    You can adjust the authorized hours if actual eligible work differs from raw calculated duration.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Manager Remarks {actionType === 'REJECT' ? '*' : '(Optional)'}
                </label>
                <textarea
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder={
                    actionType === 'REJECT'
                      ? 'State the reason for rejecting this overtime request...'
                      : 'Add any operational or project authorization notes...'
                  }
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-slate-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRecord(null);
                    setActionType(null);
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAction}
                  disabled={processing}
                  className={`px-4 py-1.5 text-xs font-semibold text-white rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs ${
                    actionType === 'APPROVE'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {processing && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{actionType === 'APPROVE' ? 'Confirm Approval' : 'Confirm Rejection'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
