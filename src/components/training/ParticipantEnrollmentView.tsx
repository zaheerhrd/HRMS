import React, { useState, useEffect } from 'react';
import {
  Users,
  Plus,
  Search,
  UserCheck,
  AlertTriangle,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingParticipant, TrainingSession } from '../../types/training.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import {
  buildEnrollmentPayload,
  normalizeParticipantRecord,
  validateEnrollmentInput,
} from '../../utils/trainingEnrollmentHelper.ts';

export const ParticipantEnrollmentView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [participants, setParticipants] = useState<TrainingParticipant[]>([]);
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('ALL');

  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    sessionId: '',
    employeeId: '',
    nominationType: 'MANAGER',
    remarks: '',
  });

  const buildParticipantsUrl = (sId: string) => {
    const params = new URLSearchParams();
    if (sId && sId !== 'ALL') {
      params.set('sessionId', sId);
    } else if (currentCompany?.id) {
      params.set('companyId', currentCompany.id);
    }
    const qs = params.toString();
    return `/api/training/participants${qs ? `?${qs}` : ''}`;
  };

  const loadData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';

      const [sessRes, empRes] = await Promise.all([
        authFetch(`/api/training/sessions${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
      ]);

      let sessList: TrainingSession[] = [];
      if (sessRes.ok) {
        const rawSessions = await sessRes.json();
        sessList = Array.isArray(rawSessions) ? rawSessions : [];
        setSessions(sessList);
      }
      if (empRes.ok) {
        const d = await empRes.json();
        const empList = Array.isArray(d) ? d : d.employees || d.data || [];
        setEmployees(
          Array.isArray(empList) ? empList.filter((e: any) => !isEmployeeProfileLocked(e)) : []
        );
      }

      const initialSessionId = sessList.length > 0 ? sessList[0].id : 'ALL';
      setSelectedSessionId(initialSessionId);

      const pRes = await authFetch(buildParticipantsUrl(initialSessionId));
      if (pRes.ok) {
        const rawParticipants = await pRes.json();
        setParticipants(
          Array.isArray(rawParticipants)
            ? rawParticipants.map((row) => normalizeParticipantRecord(row))
            : []
        );
      } else {
        const errBody = await pRes.json().catch(() => ({}));
        setLoadError(errBody.error || 'Failed to load enrolled participants.');
      }
    } catch (err: any) {
      console.error('Failed to load participants:', err);
      setLoadError(err?.message || 'Unable to load enrollment data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentCompany]);

  useEffect(() => {
    if (isModalOpen && !formData.sessionId && sessions.length > 0) {
      setFormData((prev) => ({ ...prev, sessionId: sessions[0].id }));
    }
  }, [isModalOpen, sessions, formData.sessionId]);

  const handleSessionChange = async (sId: string) => {
    setSelectedSessionId(sId);
    setActionError(null);
    setIsLoading(true);
    try {
      const pRes = await authFetch(buildParticipantsUrl(sId));
      if (pRes.ok) {
        const rawParticipants = await pRes.json();
        setParticipants(
          Array.isArray(rawParticipants)
            ? rawParticipants.map((row) => normalizeParticipantRecord(row))
            : []
        );
      } else {
        const errBody = await pRes.json().catch(() => ({}));
        setActionError(errBody.error || 'Failed to fetch batch participants.');
      }
    } catch (err: any) {
      console.error(err);
      setActionError(err?.message || 'Error fetching batch participants.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenEnroll = () => {
    setEnrollError(null);
    setConflictNotice(null);
    setFormData({
      sessionId: selectedSessionId !== 'ALL' ? selectedSessionId : sessions[0]?.id || '',
      employeeId: '',
      nominationType: 'MANAGER',
      remarks: '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollError(null);
    const payload = buildEnrollmentPayload(formData);
    const validationError = validateEnrollmentInput(payload);
    if (validationError) {
      setEnrollError(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/training/participants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        if (body.conflictWarning) {
          setConflictNotice(String(body.conflictWarning));
        }
        setIsModalOpen(false);
        await handleSessionChange(payload.sessionId);
      } else {
        setEnrollError(body.error || 'Failed to enroll participant');
      }
    } catch (err: any) {
      setEnrollError(err?.message || 'Network error while enrolling participant.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApproval = async (participantId: string, status: 'APPROVED' | 'REJECTED') => {
    setActionError(null);
    try {
      const res = await authFetch(`/api/training/participants/${participantId}/approval`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalStatus: status }),
      });
      if (res.ok) {
        await handleSessionChange(selectedSessionId);
      } else {
        const err = await res.json().catch(() => ({}));
        setActionError(err.error || 'Failed to update approval');
      }
    } catch (err: any) {
      setActionError(err?.message || 'Error occurred while updating approval');
    }
  };

  const filtered = participants.filter((p) => {
    const term = search.toLowerCase();
    const displayName = p.employeeName || (p as any).employeeFullName || '';
    return (
      (displayName && displayName.toLowerCase().includes(term)) ||
      (p.employeeCode && p.employeeCode.toLowerCase().includes(term)) ||
      (p.departmentName && p.departmentName.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-indigo-600" />
            Participant Enrollment & Nomination Management
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage employee nominations, department quotas, pre-test scores, and manager approval sign-offs.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenEnroll}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Enroll Employee
        </button>
      </div>

      {(loadError || actionError) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">{loadError || actionError}</div>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => {
              setLoadError(null);
              setActionError(null);
            }}
            className="text-rose-500 hover:text-rose-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {conflictNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">{conflictNotice}</div>
          <button
            type="button"
            aria-label="Dismiss leave conflict notice"
            onClick={() => setConflictNotice(null)}
            className="text-amber-500 hover:text-amber-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Session Selector & Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
        <div className="w-full sm:w-80">
          <label htmlFor="enrollment-batch-filter" className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
            Select Batch
          </label>
          <select
            id="enrollment-batch-filter"
            value={selectedSessionId}
            onChange={(e) => handleSessionChange(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-semibold"
          >
            <option value="ALL">All Batches</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.batchNumber} - {s.sessionTitle}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex-1 w-full pt-4 sm:pt-0">
          <Search className="w-4 h-4 absolute left-3 top-6 sm:top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search enrolled employees by name or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Participants Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading enrolled participants...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <Users className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No participants enrolled in this batch</p>
            <p className="text-xs text-slate-400 mt-1">Enroll employees from the master or approve self-nominations.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-400 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">Employee</th>
                  <th className="px-5 py-3.5">Department</th>
                  <th className="px-5 py-3.5">Nomination</th>
                  <th className="px-5 py-3.5">Approval Status</th>
                  <th className="px-5 py-3.5">Pre-Test</th>
                  <th className="px-5 py-3.5">Post-Test</th>
                  <th className="px-5 py-3.5">Completion</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const isApproved = p.approvalStatus === 'APPROVED' || (p.approvalStatus as string) === 'CONFIRMED';
                  const isRejected = p.approvalStatus === 'REJECTED' || (p.approvalStatus as string) === 'CANCELLED';
                  const canReview = p.approvalStatus === 'PENDING' || (p.approvalStatus as string) === 'NOMINATED';
                  const displayName = p.employeeName || (p as any).employeeFullName || 'Employee';
                  const nominationLabel = p.nominationType || (p as any).nominationSource || 'HR_NOMINATION';

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/50">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900">{displayName}</div>
                        <div className="text-[11px] text-slate-400">{p.employeeCode}</div>
                      </td>
                      <td className="px-5 py-3.5">{p.departmentName || '-'}</td>
                      <td className="px-5 py-3.5">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                          {nominationLabel}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            isApproved
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : isRejected
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {p.approvalStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">{p.preTestScore ? `${p.preTestScore}%` : '-'}</td>
                      <td className="px-5 py-3.5 font-bold text-indigo-700">
                        {p.postTestScore ? `${p.postTestScore}%` : '-'}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            p.completionStatus === 'COMPLETED'
                              ? 'text-emerald-700 bg-emerald-50 font-semibold'
                              : 'text-slate-600 bg-slate-100'
                          }`}
                        >
                          {p.completionStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {canReview && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleApproval(p.id, 'APPROVED')}
                              className="px-2 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApproval(p.id, 'REJECTED')}
                              className="px-2 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Enroll Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 relative my-8">
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Enroll Employee into Batch</h3>
            <p className="text-xs text-slate-500 mb-4">
              Nominate an employee for an active training session cohort.
            </p>

            {enrollError && (
              <div
                role="alert"
                className="mb-3 flex items-start gap-2 px-3 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs"
              >
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{enrollError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="enroll-target-batch" className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Batch *
                </label>
                <select
                  id="enroll-target-batch"
                  required
                  value={formData.sessionId}
                  onChange={(e) => setFormData({ ...formData, sessionId: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                >
                  {sessions.length === 0 ? (
                    <option value="">No batches available</option>
                  ) : (
                    sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.batchNumber} - {s.sessionTitle}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="enroll-employee-select" className="block text-xs font-semibold text-slate-700 mb-1">
                  Employee *
                </label>
                <EmployeeSearchSelect
                  id="enroll-employee-select"
                  employees={employees}
                  value={formData.employeeId}
                  onChange={(val) => setFormData({ ...formData, employeeId: val })}
                  placeholder="Search employee by ID or name..."
                  emptyLabel="-- Choose Employee --"
                  size="sm"
                  required
                />
              </div>

              <div>
                <label htmlFor="enroll-nomination-type" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomination Type
                </label>
                <select
                  id="enroll-nomination-type"
                  value={formData.nominationType}
                  onChange={(e) => setFormData({ ...formData, nominationType: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                >
                  <option value="MANAGER">Manager Nominated</option>
                  <option value="SELF">Self-Nomination</option>
                  <option value="HR">HR Sponsored</option>
                  <option value="MANDATORY">Mandatory Compliance</option>
                  <option value="PIP">Performance Improvement Plan</option>
                </select>
              </div>

              <div>
                <label htmlFor="enroll-remarks" className="block text-xs font-semibold text-slate-700 mb-1">
                  Remarks
                </label>
                <textarea
                  id="enroll-remarks"
                  rows={2}
                  value={formData.remarks}
                  onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || sessions.length === 0}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg shadow-xs"
                >
                  {isSubmitting ? 'Enrolling...' : 'Confirm Enrollment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

