import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveEncashment, LeaveType } from '../../types/leave.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import {
  DollarSign,
  Plus,
  CheckCircle,
  Clock,
  ArrowRight,
  Shield,
  FileCheck,
  AlertTriangle,
  Search,
} from 'lucide-react';

export const LeaveEncashmentView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [encashments, setEncashments] = useState<LeaveEncashment[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [encashableTypes, setEncashableTypes] = useState<LeaveType[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form states
  const [employeeId, setEmployeeId] = useState('');
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [requestedDays, setRequestedDays] = useState('7.00');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Approve / Process modal
  const [activeEnc, setActiveEnc] = useState<LeaveEncashment | null>(null);
  const [actionMode, setActionMode] = useState<'APPROVE' | 'PROCESS' | null>(null);
  const [approvedDays, setApprovedDays] = useState('7.00');
  const [actionRemarks, setActionRemarks] = useState('');

  const fetchEncashments = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [encRes, empRes, typesRes] = await Promise.all([
        authFetch(`/api/leave/encashments${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
        authFetch(`/api/leave/types${compParam}`),
      ]);

      if (encRes.ok) {
        const data = await encRes.json();
        setEncashments(data.encashments || []);
      }
      if (empRes.ok) {
        const data = await empRes.json();
        const emps = (data.employees || data || []).filter(
          (e: any) => !isEmployeeProfileLocked(e)
        );
        setEmployeesList(emps);
        setEmployeeId((prev) =>
          prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
        );
      }
      if (typesRes.ok) {
        const data = await typesRes.json();
        const encTypes = (data.leaveTypes || []).filter((t: LeaveType) => t.encashable);
        setEncashableTypes(encTypes);
        if (encTypes.length > 0 && !leaveTypeId) setLeaveTypeId(encTypes[0].id);
      }
    } catch (err) {
      console.error('Error fetching encashments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEncashments();
  }, [selectedCompany]);

  const handleCreateEncashment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId || !leaveTypeId || Number(requestedDays) <= 0) {
      setErrorMsg('Please select employee, encashable leave type, and valid days');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await authFetch('/api/leave/encashments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId,
          leaveTypeId,
          requestedDays,
          remarks,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setRemarks('');
        fetchEncashments();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to submit encashment');
      }
    } catch (err: any) {
      console.error('Encashment error:', err);
      setErrorMsg('Error submitting encashment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleProcessAction = async () => {
    if (!activeEnc || !actionMode) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const url =
        actionMode === 'APPROVE'
          ? `/api/leave/encashments/${activeEnc.id}/approve`
          : `/api/leave/encashments/${activeEnc.id}/process`;

      const payload =
        actionMode === 'APPROVE'
          ? { approvedDays, remarks: actionRemarks }
          : { remarks: actionRemarks || 'Sent to Payroll' };

      const res = await authFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setActiveEnc(null);
        setActionMode(null);
        fetchEncashments();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to process encashment');
      }
    } catch (err: any) {
      console.error('Error in action:', err);
      setErrorMsg('Error processing action');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = encashments.filter(
    (e) =>
      e.encashmentNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (e.employeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (e.employeeCode || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Leave Encashment Management</h2>
          <p className="text-xs text-slate-500">
            Process earned leave liquidation requests. Deducts balances through ledger transactions and queues records for downstream Payroll integration.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search encashments..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 w-56"
            />
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Request Encashment
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3">Encashment #</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Leave Type</th>
              <th className="px-4 py-3 text-center">Requested Days</th>
              <th className="px-4 py-3 text-center">Approved Days</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  Loading encashments...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  No leave encashments recorded.
                </td>
              </tr>
            ) : (
              filtered.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 font-mono font-bold text-blue-700">{e.encashmentNumber}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{e.employeeName}</div>
                    <div className="text-[11px] text-slate-400 font-mono">{e.employeeCode}</div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">{e.leaveTypeName}</td>
                  <td className="px-4 py-3 text-center font-bold text-slate-800">{e.requestedDays} d</td>
                  <td className="px-4 py-3 text-center font-bold text-emerald-700">
                    {Number(e.approvedDays) > 0 ? `${e.approvedDays} d` : '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{e.encashmentDate}</td>
                  <td className="px-4 py-3 text-center">
                    {e.status === 'PENDING' && (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-800 rounded-full">
                        Pending
                      </span>
                    )}
                    {e.status === 'APPROVED' && (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-blue-100 text-blue-800 rounded-full">
                        Approved (Ready for Payroll)
                      </span>
                    )}
                    {e.status === 'PROCESSED' && (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 rounded-full">
                        Processed in Payroll
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {e.status === 'PENDING' && (
                      <button
                        onClick={() => {
                          setActiveEnc(e);
                          setActionMode('APPROVE');
                          setApprovedDays(String(e.requestedDays));
                        }}
                        className="px-2.5 py-1 text-[11px] bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-medium rounded-lg"
                      >
                        Approve
                      </button>
                    )}
                    {e.status === 'APPROVED' && (
                      <button
                        onClick={() => {
                          setActiveEnc(e);
                          setActionMode('PROCESS');
                        }}
                        className="px-2.5 py-1 text-[11px] bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-medium rounded-lg"
                      >
                        Process to Payroll
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Submit Leave Encashment Request" maxWidth="xl">
        <form onSubmit={handleCreateEncashment} className="space-y-4 text-xs text-slate-700">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">{errorMsg}</div>
          )}

          <div>
            <label className="block font-semibold mb-1">
              Employee <span className="text-rose-500">*</span>
            </label>
            <EmployeeSearchSelect
              employees={employeesList}
              value={employeeId}
              onChange={(val) => setEmployeeId(val)}
              placeholder="Search employee by ID or name..."
              required
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Encashable Leave Type <span className="text-rose-500">*</span>
            </label>
            <select
              value={leaveTypeId}
              onChange={(e) => setLeaveTypeId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              required
            >
              {encashableTypes.length === 0 ? (
                <option value="">No encashable leave types configured</option>
              ) : (
                encashableTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.leaveName} ({t.leaveCode})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Requested Days to Encash <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={requestedDays}
              onChange={(e) => setRequestedDays(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold"
              required
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Remarks</label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={2}
              placeholder="Optional notes or reason..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-100 font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || encashableTypes.length === 0}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-sm"
            >
              {submitting ? 'Submitting...' : 'Submit Encashment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Action Dialog */}
      {activeEnc && actionMode && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-md w-full shadow-2xl border border-slate-200 space-y-4 text-xs">
            <h3 className="font-bold text-sm text-slate-900">
              {actionMode === 'APPROVE' ? 'Approve Leave Encashment' : 'Process for Payroll'}
            </h3>

            {errorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">{errorMsg}</div>
            )}

            {actionMode === 'APPROVE' ? (
              <div>
                <label className="block font-semibold mb-1">Approved Days to Liquidate</label>
                <input
                  type="number"
                  step="0.5"
                  value={approvedDays}
                  onChange={(e) => setApprovedDays(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            ) : (
              <p className="text-slate-600">
                Marking as PROCESSED records that the {activeEnc.approvedDays} approved days have been dispatched to the Payroll cycle.
              </p>
            )}

            <div>
              <label className="block font-semibold mb-1">Remarks</label>
              <input
                type="text"
                value={actionRemarks}
                onChange={(e) => setActionRemarks(e.target.value)}
                placeholder="Optional comments..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                onClick={() => {
                  setActiveEnc(null);
                  setActionMode(null);
                }}
                className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleProcessAction}
                disabled={submitting}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-sm"
              >
                {submitting ? 'Confirming...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
