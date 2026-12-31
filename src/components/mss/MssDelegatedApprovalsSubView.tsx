import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMss } from './MssContext';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import {
  UserCheck,
  Plus,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Calendar,
  User,
  ShieldAlert,
  XCircle,
  Clock,
  ArrowRight,
  Info,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface DelegationRecord {
  id: string;
  delegatingEmployeeId: string;
  delegatingEmployeeName?: string;
  delegateEmployeeId: string;
  delegateEmployeeCode?: string;
  delegateEmployeeName: string;
  delegationType: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: string;
  createdAt: string;
}

export const MssDelegatedApprovalsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeManagerId, managerProfile } = useMss();

  const [delegations, setDelegations] = useState<DelegationRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<Array<{ id: string; fullName: string; employeeId: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [delegateEmployeeId, setDelegateEmployeeId] = useState('');
  const [delegationType, setDelegationType] = useState('ALL');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]
  );
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchDelegations = async () => {
    try {
      setLoading(true);
      setError(null);
      const queryParam = activeManagerId ? `?asManagerId=${activeManagerId}` : '';

      const [delRes, teamRes] = await Promise.all([
        authFetch(`/api/mss/delegations${queryParam}`),
        authFetch(`/api/mss/team${queryParam}`),
      ]);

      if (delRes.ok) {
        const data = await delRes.json();
        setDelegations(data || []);
      }

      if (teamRes.ok) {
        const tData = await teamRes.json();
        setTeamMembers(tData || []);
        if (tData.length > 0 && !delegateEmployeeId) {
          setDelegateEmployeeId(tData[0].id);
        }
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching delegated approvals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDelegations();
  }, [activeManagerId]);

  const handleCreateDelegation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delegateEmployeeId || !reason.trim()) {
      alert('Please select a delegate employee and provide a reason.');
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      alert('End date cannot precede start date.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authFetch(
        `/api/mss/delegations${activeManagerId ? `?asManagerId=${activeManagerId}` : ''}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            delegateEmployeeId,
            delegationType,
            startDate,
            endDate,
            reason: reason.trim(),
          }),
        }
      );

      if (res.ok) {
        setSuccessMessage('Delegated approval authority established successfully.');
        setIsModalOpen(false);
        setReason('');
        await fetchDelegations();
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to establish delegation');
      }
    } catch (e: any) {
      alert(e.message || 'Error creating delegation');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!window.confirm('Are you sure you want to revoke this delegation immediately?')) return;
    try {
      const res = await authFetch(
        `/api/mss/delegations/${id}/revoke${activeManagerId ? `?asManagerId=${activeManagerId}` : ''}`,
        { method: 'PATCH' }
      );
      if (res.ok) {
        setSuccessMessage('Delegation authority revoked successfully.');
        await fetchDelegations();
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to revoke delegation');
      }
    } catch (e: any) {
      alert(e.message || 'Error revoking delegation');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-800 text-white flex items-center justify-center font-bold shadow-xs">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Delegated Approval Authority
              </h2>
              <p className="text-xs text-slate-500">
                Temporarily delegate your supervisory approval rights to a qualified team member during planned leaves or travel
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-center">
          <button
            type="button"
            onClick={fetchDelegations}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Delegate Authority</span>
          </button>
        </div>
      </div>

      {/* Info Notice */}
      <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-3.5 flex items-start gap-3">
        <Info className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
        <div className="text-xs text-indigo-900 leading-relaxed">
          <strong>Security Principle:</strong> Delegated authority automatically expires on the configured End Date. Delegates cannot exceed your authorized organizational scope and cannot approve their own requests. All delegated approvals permanently record the actual decision-maker in the audit trail.
        </div>
      </div>

      {successMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-medium flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-indigo-500" />
            <span>Loading delegations...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-xs flex flex-col items-center justify-center gap-2">
            <AlertCircle className="w-6 h-6" />
            <span>{error}</span>
          </div>
        ) : delegations.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <UserCheck className="w-8 h-8 text-slate-300" />
            <span className="font-semibold text-slate-700 text-sm">No Active Delegations</span>
            <span>You are currently handling all supervisory approvals directly without delegation.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Delegated Person</th>
                  <th className="py-3 px-4">Authority Scope</th>
                  <th className="py-3 px-4">Period</th>
                  <th className="py-3 px-4">Reason / Notes</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {delegations.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{d.delegateEmployeeName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {d.delegateEmployeeCode || 'Delegate'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-indigo-800">
                      {d.delegationType === 'ALL'
                        ? 'All Supervisory Approvals'
                        : `${d.delegationType} Approvals`}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      <div className="flex items-center gap-1.5 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>{d.startDate}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span>{d.endDate}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate" title={d.reason}>
                      {d.reason}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          d.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {formatStatusLabel(d.status)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {d.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => handleRevoke(d.id)}
                          className="px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-gradient-to-r from-indigo-600 to-indigo-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-indigo-200" />
                <h3 className="font-bold text-sm">Establish Delegated Approval Authority</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateDelegation} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Delegate To (Team Member / Peer) *
                </label>
                <EmployeeSearchSelect
                  employees={teamMembers}
                  value={delegateEmployeeId}
                  onChange={(val) => setDelegateEmployeeId(val)}
                  placeholder="Search colleague by ID or name..."
                  emptyLabel="Select an Authorized Colleague"
                  size="sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Delegated Approval Type *
                </label>
                <select
                  value={delegationType}
                  onChange={(e) => setDelegationType(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  <option value="ALL">All Approvals (Leaves, Regularizations & Overtime)</option>
                  <option value="LEAVE">Leave Applications Only</option>
                  <option value="REGULARIZATION">Attendance Regularizations Only</option>
                  <option value="OVERTIME">Overtime Authorizations Only</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Delegation Justification / Reason *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="e.g. Annual leave, plant audit visit, official training travel..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Authorize Delegation</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
