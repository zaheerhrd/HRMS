import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Plus,
  Search,
  AlertCircle,
  X,
  Check,
  FileText,
  RefreshCw,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { ResignationRequest } from '../../types/separation.ts';
import { formatStatusLabel, isSettlementPaid, isTerminalCaseStatus } from '../../utils/uiLabels.ts';
import { formatDate } from '../../utils/dateUtils.ts';

interface ResignationsViewProps {
  onRefreshCases: () => void;
}

export const ResignationsView: React.FC<ResignationsViewProps> = ({ onRefreshCases }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [resignations, setResignations] = useState<ResignationRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Decision Modal State (replaces browser prompt)
  const [decisionTarget, setDecisionTarget] = useState<{
    item: ResignationRequest;
    action: 'approve' | 'reject' | 'withdraw' | 'edit_lwd';
  } | null>(null);
  const [decisionRole, setDecisionRole] = useState<'HR' | 'MANAGER'>('HR');
  const [decisionLwd, setDecisionLwd] = useState('');
  const [decisionRemarks, setDecisionRemarks] = useState('');
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Submit Resignation Modal State
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [empSearch, setEmpSearch] = useState('');
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [submissionDate, setSubmissionDate] = useState(new Date().toISOString().split('T')[0]);
  const [noticePeriodDays, setNoticePeriodDays] = useState(30);
  const [proposedLwd, setProposedLwd] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [lwdManuallyEdited, setLwdManuallyEdited] = useState(false);
  const [reasonCategory, setReasonCategory] = useState('BETTER_OPPORTUNITY');
  const [reasonDetails, setReasonDetails] = useState('');
  const [handoverPlan, setHandoverPlan] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const computeOffsetDate = (baseIso: string, days: number): string => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(baseIso)) return baseIso;
    const [y, m, d] = baseIso.split('-').map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d + (Number(days) || 0)));
    return utc.toISOString().split('T')[0];
  };

  useEffect(() => {
    fetchResignations();
  }, [selectedCompanyId]);

  const fetchResignations = async () => {
    try {
      setLoading(true);
      setError(null);
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/separation/resignations${q}`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to load resignation requests');
      }
      const json = await res.json();
      setResignations(json.data || []);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to load resignation requests');
    } finally {
      setLoading(false);
    }
  };

  const openSubmitModal = async () => {
    const todayIso = new Date().toISOString().split('T')[0];
    setShowSubmitModal(true);
    setSelectedEmpId('');
    setEmpSearch('');
    setSubmissionDate(todayIso);
    setNoticePeriodDays(30);
    setProposedLwd(computeOffsetDate(todayIso, 30));
    setLwdManuallyEdited(false);
    setReasonDetails('');
    setHandoverPlan('');
    setSubmitError(null);
    try {
      setLoadingEmployees(true);
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/employees${q}`);
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.employees || data.data || [];
        setEmployees(list);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingEmployees(false);
    }
  };

  const handleCreateResignation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId) {
      setSubmitError('Please select an employee.');
      return;
    }
    if (!proposedLwd) {
      setSubmitError('Please select a proposed last working date.');
      return;
    }

    try {
      setSubmitting(true);
      setSubmitError(null);
      const res = await authFetch('/api/separation/resignations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: selectedEmpId,
          submissionDate,
          proposedLastWorkingDate: proposedLwd,
          noticePeriodDays: Number(noticePeriodDays) || 30,
          reasonCategory,
          reasonDetails: reasonDetails.trim() || reasonCategory.replace(/_/g, ' '),
          handoverPlan: handoverPlan.trim() || null,
        }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to submit resignation');
      }
      setShowSubmitModal(false);
      await fetchResignations();
      onRefreshCases();
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to submit resignation');
    } finally {
      setSubmitting(false);
    }
  };

  const openDecisionModal = (
    item: ResignationRequest,
    action: 'approve' | 'reject' | 'withdraw' | 'edit_lwd'
  ) => {
    setDecisionTarget({ item, action });
    setDecisionRole(item.status === 'PENDING_HR_APPROVAL' ? 'HR' : 'HR');
    setDecisionLwd(
      (item as any).approvedLastWorkingDate ||
        item.proposedLastWorkingDate ||
        item.requestedLastWorkingDate ||
        ''
    );
    setDecisionRemarks('');
    setDecisionError(null);
  };

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;

    const { item, action } = decisionTarget;
    if (action === 'reject' && !decisionRemarks.trim()) {
      setDecisionError('Please provide rejection remarks.');
      return;
    }
    if (action === 'edit_lwd' && !decisionLwd) {
      setDecisionError('Please choose a valid Last Working Date.');
      return;
    }

    try {
      setActionLoading(true);
      setDecisionError(null);
      const isEditLwd = action === 'edit_lwd';
      const url = isEditLwd
        ? `/api/separation/resignations/${item.id}/lwd`
        : `/api/separation/resignations/${item.id}/${action}`;
      const res = await authFetch(url, {
        method: isEditLwd ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEditLwd
            ? { newLwd: decisionLwd, remarks: decisionRemarks.trim() || undefined }
            : action === 'withdraw'
            ? { remarks: decisionRemarks.trim() || undefined }
            : {
                role: decisionRole,
                approvedLwd: action === 'approve' ? decisionLwd || undefined : undefined,
                remarks: decisionRemarks.trim() || undefined,
              }
        ),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Failed to update resignation`);
      }
      setDecisionTarget(null);
      await fetchResignations();
      onRefreshCases();
    } catch (err: any) {
      setDecisionError(err.message || `Failed to update resignation`);
    } finally {
      setActionLoading(false);
    }
  };

  const pendingStatuses = ['SUBMITTED', 'PENDING_MANAGER_APPROVAL', 'PENDING_HR_APPROVAL'];
  const activeResignationStatuses = [
    'SUBMITTED',
    'PENDING_MANAGER_APPROVAL',
    'PENDING_HR_APPROVAL',
    'APPROVED',
    'WITHDRAWAL_REQUESTED',
  ];
  const activeResignationByEmpId = new Map<string, ResignationRequest>();
  for (const r of resignations) {
    if (activeResignationStatuses.includes(r.status) && !activeResignationByEmpId.has(r.employeeId)) {
      activeResignationByEmpId.set(r.employeeId, r);
    }
  }
  const activeForSelectedEmp = selectedEmpId ? activeResignationByEmpId.get(selectedEmpId) : undefined;
  const pendingCount = resignations.filter((r) => pendingStatuses.includes(r.status)).length;

  const filtered = resignations.filter((r) => {
    if (statusFilter === 'PENDING' && !pendingStatuses.includes(r.status)) return false;
    if (statusFilter !== 'ALL' && statusFilter !== 'PENDING' && r.status !== statusFilter) return false;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    const num = (r.resignationNumber || r.requestNumber || '').toLowerCase();
    const caseNum = (r.caseNumber || '').toLowerCase();
    const name = (r.employeeName || '').toLowerCase();
    const code = (r.employeeCode || '').toLowerCase();
    return num.includes(q) || caseNum.includes(q) || name.includes(q) || code.includes(q);
  });

  const filteredEmployees = employees.filter((e) => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (e.employeeId && e.employeeId.toLowerCase().includes(q)) ||
      (e.fullName && e.fullName.toLowerCase().includes(q)) ||
      (e.departmentName && e.departmentName.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-slate-800 text-sm">Resignation Requests & Approvals</h3>
            {pendingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                {pendingCount} Pending Approval
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Employee submitted resignations with dual-level Line Manager & HR approvals
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search employee or RSG#..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-hidden w-48"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending Approval ({pendingCount})</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="PENDING_MANAGER_APPROVAL">Pending Manager Approval</option>
            <option value="PENDING_HR_APPROVAL">Pending HR Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="WITHDRAWN">Withdrawn</option>
          </select>

          <button
            type="button"
            onClick={fetchResignations}
            disabled={loading}
            className="p-1.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            title="Refresh resignations"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={openSubmitModal}
            className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Submit Resignation</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
            <tr>
              <th className="py-3 px-4">Request #</th>
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Submission Date</th>
              <th className="py-3 px-4">Notice Days</th>
              <th className="py-3 px-4">Proposed / Approved LWD</th>
              <th className="py-3 px-4">Reason</th>
              <th className="py-3 px-4">Status & Signoff</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-amber-600 mb-1" />
                  <span>Loading resignation ledger...</span>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-400">
                  No resignation requests match the selected filter.
                </td>
              </tr>
            ) : (
              filtered.map((r) => {
                const isPending = pendingStatuses.includes(r.status);
                const isCaseClosed = isTerminalCaseStatus(r.caseStatus, r.caseCurrentStage);
                const isAmountPaid = isSettlementPaid(r.settlementStatus);
                const isLocked = isCaseClosed || isAmountPaid;
                const lockTitle = isCaseClosed
                  ? 'Locked: separation case is closed'
                  : isAmountPaid
                  ? 'Locked: final settlement payment has already been processed'
                  : undefined;
                const rsgCode = r.resignationNumber || r.requestNumber || `RSG-${r.id.slice(0, 8)}`;
                const noticeDays = r.noticePeriodDays ?? r.noticeDays ?? 30;
                const proposedDate = formatDate(r.proposedLastWorkingDate || r.requestedLastWorkingDate, '—');

                return (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-slate-900">{rsgCode}</div>
                      {r.caseNumber && (
                        <div className="text-[10px] font-mono text-slate-400">{r.caseNumber}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{r.employeeName || 'Employee'}</div>
                      <div className="text-[11px] text-slate-400">
                        {r.employeeCode}
                        {r.departmentName ? ` • ${r.departmentName}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{formatDate(r.submissionDate, '—')}</td>
                    <td className="py-3 px-4 text-slate-600">{noticeDays} Days</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{proposedDate}</div>
                      {r.approvedLastWorkingDate && (
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          Approved: {formatDate(r.approvedLastWorkingDate)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 max-w-[200px]">
                      <div className="font-medium text-slate-700">
                        {formatStatusLabel(r.reasonCategory || 'PERSONAL')}
                      </div>
                      {r.reasonDetails && (
                        <div className="text-[11px] text-slate-400 truncate" title={r.reasonDetails}>
                          {r.reasonDetails}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold inline-block ${
                          r.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'REJECTED' || r.status === 'WITHDRAWN'
                            ? 'bg-rose-100 text-rose-800'
                            : r.status === 'PENDING_HR_APPROVAL'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {formatStatusLabel(r.status)}
                      </span>
                      <div className="text-[10px] text-slate-400 mt-1 space-x-2">
                        <span>Mgr: {r.managerDecision ? formatStatusLabel(r.managerDecision) : 'Pending'}</span>
                        <span>• HR: {r.hrDecision ? formatStatusLabel(r.hrDecision) : 'Pending'}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        {isPending && (
                          <>
                            <button
                              type="button"
                              disabled={isLocked}
                              title={lockTitle}
                              onClick={() => openDecisionModal(r, 'approve')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-emerald-600"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={isLocked}
                              title={lockTitle}
                              onClick={() => openDecisionModal(r, 'reject')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-rose-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        {(isPending || r.status === 'APPROVED' || r.status === 'WITHDRAWAL_REQUESTED') && (
                          <>
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => openDecisionModal(r, 'edit_lwd')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:hover:bg-slate-100"
                              title={lockTitle || 'Edit Last Working Date (LWD)'}
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>Edit LWD</span>
                            </button>
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => openDecisionModal(r, 'withdraw')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-slate-100"
                              title={lockTitle || 'Withdraw / cancel this resignation submission'}
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Withdraw</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Decision Modal (Approve / Reject Resignation) */}
      {decisionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {decisionTarget.action === 'approve'
                    ? 'Approve Resignation'
                    : decisionTarget.action === 'reject'
                    ? 'Reject Resignation'
                    : decisionTarget.action === 'edit_lwd'
                    ? 'Update Last Working Date (LWD)'
                    : 'Withdraw Resignation'}
                </h3>
                <p className="text-xs text-slate-500">
                  {decisionTarget.item.employeeName} ({decisionTarget.item.resignationNumber})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDecisionTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitDecision} className="p-5 space-y-4">
              {decisionError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{decisionError}</span>
                </div>
              )}

              {(decisionTarget.action === 'approve' || decisionTarget.action === 'reject') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Approval Authority Level
                  </label>
                  <select
                    value={decisionRole}
                    onChange={(e) => setDecisionRole(e.target.value as 'HR' | 'MANAGER')}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="HR">HR Final Approval (Moves case to Notice Period)</option>
                    {decisionTarget.item.status !== 'PENDING_HR_APPROVAL' && (
                      <option value="MANAGER">Line Manager Signoff (Forwards to Pending HR Approval)</option>
                    )}
                  </select>
                </div>
              )}

              {(decisionTarget.action === 'approve' || decisionTarget.action === 'edit_lwd') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {decisionTarget.action === 'edit_lwd'
                      ? 'Last Working Date (LWD) *'
                      : 'Approved Last Working Date (LWD)'}
                  </label>
                  <input
                    type="date"
                    value={decisionLwd}
                    onChange={(e) => setDecisionLwd(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    required={decisionTarget.action === 'edit_lwd'}
                  />
                  {decisionTarget.action === 'edit_lwd' && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Updating LWD syncs the employee master exit date and clears any post-LWD weekly off or absent placeholders in attendance &amp; payroll.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {decisionTarget.action === 'approve'
                    ? 'Approval Remarks (Optional)'
                    : decisionTarget.action === 'reject'
                    ? 'Rejection Reason *'
                    : decisionTarget.action === 'edit_lwd'
                    ? 'Correction Remarks (Optional)'
                    : 'Withdrawal Remarks (Optional)'}
                </label>
                <textarea
                  rows={3}
                  value={decisionRemarks}
                  onChange={(e) => setDecisionRemarks(e.target.value)}
                  placeholder={
                    decisionTarget.action === 'approve'
                      ? 'Add acceptance notes, notice period terms, or handover expectations...'
                      : decisionTarget.action === 'reject'
                      ? 'Provide mandatory reason for rejecting this resignation...'
                      : decisionTarget.action === 'edit_lwd'
                      ? 'e.g. Corrected LWD year from 2027 to 2026'
                      : 'Optional note explaining why this resignation submission is being withdrawn...'
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  required={decisionTarget.action === 'reject'}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDecisionTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className={`px-4 py-2 text-xs font-semibold text-white rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    decisionTarget.action === 'approve'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : decisionTarget.action === 'reject'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : decisionTarget.action === 'edit_lwd'
                      ? 'bg-indigo-600 hover:bg-indigo-700'
                      : 'bg-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {decisionTarget.action === 'approve'
                      ? 'Confirm Approval'
                      : decisionTarget.action === 'reject'
                      ? 'Confirm Rejection'
                      : decisionTarget.action === 'edit_lwd'
                      ? 'Save LWD'
                      : 'Confirm Withdrawal'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Submit Resignation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/80">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Submit Employee Resignation</h3>
                  <p className="text-xs text-slate-500">
                    Registers resignation request and links it to approval & exit workflows
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateResignation} className="p-6 space-y-4">
              {submitError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Employee <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search employee by ID or name..."
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
                <div className="max-h-32 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 mt-1.5 bg-slate-50/50">
                  {loadingEmployees ? (
                    <div className="p-3 text-center text-xs text-slate-500">Loading employees...</div>
                  ) : filteredEmployees.length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-400">No employees found</div>
                  ) : (
                    filteredEmployees.map((emp) => {
                      const existingActive = activeResignationByEmpId.get(emp.id);
                      return (
                        <div
                          key={emp.id}
                          onClick={() => setSelectedEmpId(emp.id)}
                          className={`p-2 flex items-center justify-between text-xs cursor-pointer ${
                            selectedEmpId === emp.id
                              ? 'bg-amber-100/90 font-semibold text-amber-950'
                              : 'hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold">{emp.employeeId}</span>
                            <span className="truncate">{emp.fullName}</span>
                            {existingActive && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                                Active: {existingActive.resignationNumber}
                              </span>
                            )}
                          </div>
                          {selectedEmpId === emp.id && <Check className="w-3.5 h-3.5 text-amber-700 shrink-0" />}
                        </div>
                      );
                    })
                  )}
                </div>
                {activeForSelectedEmp && (
                  <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
                    <span>
                      This employee already has an active resignation (
                      <strong>{activeForSelectedEmp.resignationNumber}</strong> —{' '}
                      {formatStatusLabel(activeForSelectedEmp.status)}). Withdraw or complete it before submitting another.
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Submission Date</label>
                  <input
                    type="date"
                    value={submissionDate}
                    onChange={(e) => {
                      const nextSub = e.target.value;
                      setSubmissionDate(nextSub);
                      if (!lwdManuallyEdited && nextSub) {
                        setProposedLwd(computeOffsetDate(nextSub, noticePeriodDays));
                      }
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notice Days</label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={noticePeriodDays}
                    onChange={(e) => {
                      const nextDays = Number(e.target.value);
                      setNoticePeriodDays(nextDays);
                      if (!lwdManuallyEdited && submissionDate) {
                        setProposedLwd(computeOffsetDate(submissionDate, nextDays));
                      }
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Proposed LWD *</label>
                  <input
                    type="date"
                    value={proposedLwd}
                    onChange={(e) => {
                      setProposedLwd(e.target.value);
                      setLwdManuallyEdited(true);
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    required
                  />
                </div>
              </div>

              {submissionDate &&
                proposedLwd &&
                Math.round((new Date(proposedLwd).getTime() - new Date(submissionDate).getTime()) / 86400000) > 180 && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
                    <span>
                      Proposed Last Working Date (<strong>{formatDate(proposedLwd)}</strong>) is more than 180 days after
                      Submission Date (<strong>{formatDate(submissionDate)}</strong>). Please verify the year.
                    </span>
                  </div>
                )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reason Category</label>
                <select
                  value={reasonCategory}
                  onChange={(e) => setReasonCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                >
                  <option value="BETTER_OPPORTUNITY">Better Career Opportunity</option>
                  <option value="PERSONAL_FAMILY">Personal / Family Reasons</option>
                  <option value="RELOCATION">Relocation / Emigration</option>
                  <option value="HEALTH_MEDICAL">Health / Medical Reasons</option>
                  <option value="HIGHER_STUDIES">Higher Studies</option>
                  <option value="COMPENSATION">Compensation & Benefits</option>
                  <option value="WORK_CULTURE">Work Culture / Conflict</option>
                  <option value="OTHER">Other Reason</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Resignation Details</label>
                <textarea
                  rows={2}
                  value={reasonDetails}
                  onChange={(e) => setReasonDetails(e.target.value)}
                  placeholder="Formal resignation statement or reason..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Handover Plan (Optional)</label>
                <input
                  type="text"
                  value={handoverPlan}
                  onChange={(e) => setHandoverPlan(e.target.value)}
                  placeholder="Key responsibilities & transition notes..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedEmpId || Boolean(activeForSelectedEmp)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Submit Resignation</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
