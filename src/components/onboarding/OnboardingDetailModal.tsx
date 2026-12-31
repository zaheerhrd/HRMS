import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import {
  User,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  ShieldCheck,
  Package,
  Key,
  GraduationCap,
  AlertTriangle,
  History,
  Send,
  UserCheck,
  Check,
  X,
  ExternalLink,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface Props {
  onboardingId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onNavigateToEmployee?: (employeeId: string) => void;
}

export const OnboardingDetailModal: React.FC<Props> = ({
  onboardingId,
  isOpen,
  onClose,
  onRefresh,
  onNavigateToEmployee,
}) => {
  const { authFetch } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'tasks' | 'documents' | 'allocation' | 'assets' | 'access' | 'orientation' | 'probation' | 'history'
  >('overview');

  // Waiver / Action state
  const [waivingTaskId, setWaivingTaskId] = useState<string | null>(null);
  const [waiverReason, setWaiverReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && onboardingId) {
      fetchDetails();
    } else {
      setData(null);
      setErrorMsg(null);
    }
  }, [isOpen, onboardingId]);

  const fetchDetails = async () => {
    if (!onboardingId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/onboarding/records/${onboardingId}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      } else {
        setErrorMsg('Failed to load onboarding details.');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Error connecting to onboarding server.');
    } finally {
      setLoading(false);
    }
  };

  const handleTaskStatusChange = async (taskId: string, newStatus: string) => {
    try {
      const res = await authFetch(`/api/onboarding/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        fetchDetails();
        onRefresh();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleWaiveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waivingTaskId || !waiverReason.trim()) return;
    setActionLoading(true);
    try {
      const res = await authFetch(`/api/onboarding/tasks/${waivingTaskId}/waive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ waiverReason }),
      });
      if (res.ok) {
        setWaivingTaskId(null);
        setWaiverReason('');
        fetchDetails();
        onRefresh();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerifyDocument = async (docId: string, status: string, notes?: string) => {
    try {
      const res = await authFetch(`/api/onboarding/documents/${docId}/verify`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, remarks: notes }),
      });
      if (res.ok) {
        fetchDetails();
        onRefresh();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCompleteOnboarding = async () => {
    if (!onboardingId) return;
    if (!window.confirm('Are you sure you want to finalize and complete this employee onboarding?')) return;
    setCompleting(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/onboarding/records/${onboardingId}/complete`, {
        method: 'POST',
      });
      if (res.ok) {
        fetchDetails();
        onRefresh();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to complete onboarding');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error executing onboarding completion');
    } finally {
      setCompleting(false);
    }
  };

  const record: OnboardingRecord | null = data?.record || null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Employee Onboarding Master Record" maxWidth="4xl">
      {loading ? (
        <div className="py-16 text-center text-slate-400 text-sm">
          Loading comprehensive onboarding record...
        </div>
      ) : !record ? (
        <div className="py-8 text-center text-rose-500 text-sm">{errorMsg || 'Record not found.'}</div>
      ) : (
        <div className="space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Top Header Card */}
          <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-linear-to-tr from-indigo-500 to-indigo-700 flex items-center justify-center font-bold text-lg text-white shadow-md">
                {record.candidate?.fullName?.charAt(0) || 'E'}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold">{record.candidate?.fullName}</h3>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    {record.onboardingNumber}
                  </span>
                </div>
                <div className="text-xs text-slate-300 mt-0.5 flex flex-wrap items-center gap-2">
                  <span>{record.designation?.designationName}</span>
                  <span>•</span>
                  <span>{record.department?.departmentName}</span>
                  <span>•</span>
                  <span>{record.company?.companyName}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto justify-end">
              <div className="text-right">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
                  Workflow Status
                </span>
                <span
                  className={`inline-block text-xs font-bold px-2.5 py-0.5 rounded-full mt-0.5 ${
                    record.status === 'COMPLETED'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : record.status === 'CANCELLED'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {formatStatusLabel(record.status)}
                </span>
              </div>

              {record.employee ? (
                <button
                  type="button"
                  onClick={() => {
                    if (onNavigateToEmployee && record.employeeId) {
                      onNavigateToEmployee(record.employeeId);
                      onClose();
                    }
                  }}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>View Master ({record.employee.employeeId})</span>
                </button>
              ) : (
                <div className="text-xs text-slate-400 px-3 py-1.5 bg-slate-800 rounded-lg border border-slate-700">
                  Pending Master Registration
                </div>
              )}
            </div>
          </div>

          {/* Workflow Stepper Bar */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl overflow-x-auto">
            <div className="flex items-center justify-between min-w-[650px] text-[11px]">
              {[
                { label: 'Initiated', active: true },
                { label: 'Joining Confirmed', active: record.joiningStatus === 'JOINED' },
                { label: 'Docs Verified', active: ['DOCUMENT_VERIFICATION', 'REGISTRATION_PENDING', 'ALLOCATION_PENDING', 'TASKS_IN_PROGRESS', 'PROBATION_SETUP', 'COMPLETED'].includes(record.status) },
                { label: 'Registered', active: !!record.employeeId },
                { label: 'Allocated', active: !!record.reportingManagerEmployeeId && !!record.shiftId },
                { label: 'Tasks Done', active: ['PROBATION_SETUP', 'COMPLETED'].includes(record.status) },
                { label: 'Completed', active: record.status === 'COMPLETED' },
              ].map((step, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px] ${
                      step.active
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {step.active ? <Check className="w-3 h-3" /> : idx + 1}
                  </div>
                  <span className={step.active ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                    {step.label}
                  </span>
                  {idx < 6 && <ChevronRight className="w-3.5 h-3.5 text-slate-300 ml-1" />}
                </div>
              ))}
            </div>
          </div>

          {/* Nav Tabs */}
          <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto text-xs font-medium">
            {[
              { id: 'overview', label: 'Overview', icon: FileText },
              { id: 'tasks', label: `Tasks & Checklist (${data?.tasks?.length || 0})`, icon: CheckCircle2 },
              { id: 'documents', label: `Document Verification (${data?.documents?.length || 0})`, icon: ShieldCheck },
              { id: 'allocation', label: 'Org Allocation', icon: Building2 },
              { id: 'assets', label: `Assets & PPE (${(data?.assets?.length || 0) + (data?.uniformPpe?.length || 0)})`, icon: Package },
              { id: 'access', label: `System Access (${data?.accessRequests?.length || 0})`, icon: Key },
              { id: 'orientation', label: 'Orientation & Policies', icon: GraduationCap },
              { id: 'probation', label: 'Probation Setup', icon: Clock },
              { id: 'history', label: 'Audit Trail', icon: History },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-2 border-b-2 whitespace-nowrap transition-colors ${
                    isActive
                      ? 'border-indigo-600 text-indigo-600 font-semibold'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          <div className="min-h-[300px]">
            {/* OVERVIEW TAB */}
            {activeTab === 'overview' && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px] block">
                      Candidate & Offer Reference
                    </span>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Candidate ID:</span>
                      <span className="font-mono font-bold text-slate-800">{record.candidate?.candidateNumber}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Contact Mobile:</span>
                      <span className="font-semibold text-slate-800">{record.candidate?.mobile}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Personal Email:</span>
                      <span className="text-slate-800">{record.candidate?.email}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Offer Letter No:</span>
                      <span className="font-mono text-indigo-700 font-semibold">{record.offer?.offerNumber || 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Gross Salary:</span>
                      <span className="font-bold text-emerald-700">
                        {record.offer?.grossSalary ? `PKR ${Number(record.offer.grossSalary).toLocaleString()}` : 'N/A'}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px] block">
                      Key Dates & Joining
                    </span>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Expected Joining:</span>
                      <span className="font-bold text-slate-800">{record.expectedJoiningDate}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Actual Joining:</span>
                      <span className={`font-bold ${record.actualJoiningDate ? 'text-emerald-700' : 'text-amber-600'}`}>
                        {record.actualJoiningDate || 'Pending'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Joining Status:</span>
                      <span className="font-bold text-indigo-700">{record.joiningStatus}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Onboarding Started:</span>
                      <span className="text-slate-700">{record.onboardingStartDate}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Completed Date:</span>
                      <span className="text-slate-700">{record.onboardingCompletionDate || 'In Progress'}</span>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px] block">
                      Assigned Organization
                    </span>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Location:</span>
                      <span className="font-medium text-slate-800">{record.location?.locationName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Position:</span>
                      <span className="font-medium text-slate-800">{record.position?.positionTitle}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Grade:</span>
                      <span className="font-medium text-slate-800">{record.grade?.gradeName || 'Standard'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Reporting Manager:</span>
                      <span className="font-semibold text-slate-800">{record.reportingManager?.fullName || 'Not Assigned'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Assigned Shift:</span>
                      <span className="font-medium text-slate-800">{record.shift?.shiftName || 'Standard General Shift'}</span>
                    </div>
                  </div>
                </div>

                {record.remarks && (
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-amber-900">
                    <span className="font-bold">Remarks: </span>
                    {record.remarks}
                  </div>
                )}

                {/* Finalize Banner */}
                {record.status !== 'COMPLETED' && (
                  <div className="p-4 bg-linear-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-xl flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-emerald-950 text-sm">Ready to Finalize Onboarding?</h4>
                      <p className="text-emerald-700 text-xs mt-0.5">
                        Verifies that all mandatory tasks, identity documents, and compliance requirements are completed.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={completing}
                      onClick={handleCompleteOnboarding}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{completing ? 'Completing...' : 'Complete Onboarding'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TASKS TAB */}
            {activeTab === 'tasks' && (
              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-800">Assigned Onboarding Tasks & Checklist Rules</span>
                  <span className="text-slate-500 text-[11px]">
                    Mandatory tasks must be completed or formally waived before onboarding can conclude.
                  </span>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px]">
                      <tr>
                        <th className="p-2.5">Task Name</th>
                        <th className="p-2.5">Department</th>
                        <th className="p-2.5">Priority</th>
                        <th className="p-2.5">Due Date</th>
                        <th className="p-2.5">Mandatory</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data?.tasks?.map((t: any) => (
                        <tr key={t.id} className="hover:bg-slate-50/60">
                          <td className="p-2.5 font-semibold text-slate-800">
                            <div>{t.taskName}</div>
                            {t.description && <div className="text-[10px] text-slate-400 font-normal">{t.description}</div>}
                            {t.isWaived && (
                              <div className="text-[10px] text-rose-600 font-medium mt-0.5">
                                Waived: {t.waiverReason}
                              </div>
                            )}
                          </td>
                          <td className="p-2.5 text-slate-600">{t.responsibleDepartment}</td>
                          <td className="p-2.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                t.priority === 'HIGH' || t.priority === 'URGENT'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {t.priority}
                            </span>
                          </td>
                          <td className="p-2.5 text-slate-600">{t.dueDate || 'Immediate'}</td>
                          <td className="p-2.5">
                            {t.isMandatory ? (
                              <span className="text-amber-700 font-bold text-[10px] bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                Yes
                              </span>
                            ) : (
                              <span className="text-slate-400">Optional</span>
                            )}
                          </td>
                          <td className="p-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                t.status === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : t.status === 'WAIVED'
                                  ? 'bg-purple-100 text-purple-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {formatStatusLabel(t.status)}
                            </span>
                          </td>
                          <td className="p-2.5 text-right space-x-1.5">
                            {t.status !== 'COMPLETED' && t.status !== 'WAIVED' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleTaskStatusChange(t.id, 'COMPLETED')}
                                  className="px-2 py-1 bg-emerald-600 text-white rounded text-[10px] font-semibold hover:bg-emerald-700"
                                >
                                  Complete
                                </button>
                                {t.isMandatory && (
                                  <button
                                    type="button"
                                    onClick={() => setWaivingTaskId(t.id)}
                                    className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[10px] font-semibold hover:bg-slate-300"
                                  >
                                    Waive...
                                  </button>
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Waiver Form Modal */}
                {waivingTaskId && (
                  <form onSubmit={handleWaiveTask} className="p-3 bg-purple-50 border border-purple-200 rounded-lg space-y-2">
                    <span className="font-bold text-purple-900 block text-xs">
                      Formal Authorized Task Waiver Audit Trail
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="Specify formal authorization justification (e.g., Approved by HR Director due to prior experience)..."
                      value={waiverReason}
                      onChange={(e) => setWaiverReason(e.target.value)}
                      className="w-full p-2 bg-white border border-purple-300 rounded text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setWaivingTaskId(null)}
                        className="px-3 py-1 bg-slate-200 text-slate-700 rounded text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={actionLoading}
                        className="px-3 py-1 bg-purple-700 text-white rounded text-xs font-semibold hover:bg-purple-800 disabled:opacity-50"
                      >
                        Confirm Waiver
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* DOCUMENTS TAB */}
            {activeTab === 'documents' && (
              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-800">Verification & Document Repository</span>
                  <span className="text-slate-500 text-[11px]">Verify candidate uploaded identity & credential records</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {data?.documents?.map((doc: any) => (
                    <div key={doc.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="font-bold text-slate-900 text-xs block">{doc.documentTitle}</span>
                          <span className="text-[10px] text-slate-500 font-mono">Type: {doc.documentType}</span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            doc.status === 'VERIFIED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : doc.status === 'REJECTED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {formatStatusLabel(doc.status)}
                        </span>
                      </div>

                      {doc.rejectionReason && (
                        <div className="text-[10px] text-rose-600 bg-rose-50 p-1.5 rounded">
                          Rejection Reason: {doc.rejectionReason}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-[11px]">
                        <span className="text-slate-500">
                          {doc.isMandatory ? 'Mandatory for Onboarding' : 'Optional document'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {doc.status !== 'VERIFIED' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyDocument(doc.id, 'VERIFIED')}
                              className="px-2.5 py-1 bg-emerald-600 text-white rounded font-semibold text-[10px] hover:bg-emerald-700"
                            >
                              Approve
                            </button>
                          )}
                          {doc.status !== 'REJECTED' && (
                            <button
                              type="button"
                              onClick={() => {
                                const reason = prompt('Specify rejection reason:');
                                if (reason) handleVerifyDocument(doc.id, 'REJECTED', reason);
                              }}
                              className="px-2.5 py-1 bg-rose-100 text-rose-700 rounded font-semibold text-[10px] hover:bg-rose-200"
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ORG ALLOCATION TAB */}
            {activeTab === 'allocation' && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4 text-xs">
                <span className="font-bold text-slate-800 text-sm block">
                  Departmental & Line Reporting Structure
                </span>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <span className="text-slate-500 block">Company:</span>
                    <span className="font-semibold text-slate-900">{record.company?.companyName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Operating Location:</span>
                    <span className="font-semibold text-slate-900">{record.location?.locationName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Department:</span>
                    <span className="font-semibold text-slate-900">{record.department?.departmentName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Designation:</span>
                    <span className="font-semibold text-slate-900">{record.designation?.designationName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Assigned Reporting Head:</span>
                    <span className="font-semibold text-indigo-700">
                      {record.reportingManager?.fullName || 'Not Yet Assigned'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Assigned Work Shift:</span>
                    <span className="font-semibold text-slate-900">{record.shift?.shiftName || 'Standard Office'}</span>
                  </div>
                </div>
              </div>
            )}

            {/* ASSETS & PPE TAB */}
            {activeTab === 'assets' && (
              <div className="space-y-4 text-xs">
                <div>
                  <h4 className="font-bold text-slate-800 mb-2">Company Physical Assets (Laptops, SIMs, Hardware)</h4>
                  {data?.assets?.length === 0 ? (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded text-slate-500 text-center">
                      No hardware asset allocations registered for this candidate.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[10px]">
                          <tr>
                            <th className="p-2">Item</th>
                            <th className="p-2">Category</th>
                            <th className="p-2">Asset Tag</th>
                            <th className="p-2">Serial No</th>
                            <th className="p-2">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data?.assets?.map((a: any) => (
                            <tr key={a.id} className="border-b border-slate-100">
                              <td className="p-2 font-medium">{a.itemName}</td>
                              <td className="p-2">{a.assetCategory}</td>
                              <td className="p-2 font-mono text-[10px]">{a.assetTag || 'Pending Tag'}</td>
                              <td className="p-2 font-mono text-[10px]">{a.serialNumber || 'N/A'}</td>
                              <td className="p-2">
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700">
                                  {formatStatusLabel(a.status)}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="font-bold text-slate-800 mb-2">Uniform & PPE Safety Gear</h4>
                  {data?.uniformPpe?.length === 0 ? (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded text-slate-500 text-center">
                      No Uniform or PPE requests on record.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[10px]">
                          <tr>
                            <th className="p-2">Gear / Uniform</th>
                            <th className="p-2">Type</th>
                            <th className="p-2">Size / Spec</th>
                            <th className="p-2">Quantity</th>
                            <th className="p-2">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data?.uniformPpe?.map((u: any) => (
                            <tr key={u.id} className="border-b border-slate-100">
                              <td className="p-2 font-medium">{u.itemName}</td>
                              <td className="p-2">{u.itemType}</td>
                              <td className="p-2">{u.sizeSpec || 'Standard'}</td>
                              <td className="p-2">{u.quantity}</td>
                              <td className="p-2">
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                                  {formatStatusLabel(u.status)}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* IT ACCESS TAB */}
            {activeTab === 'access' && (
              <div className="space-y-3 text-xs">
                <span className="font-bold text-slate-800 block">IT & Software Access Provisioning</span>
                {data?.accessRequests?.length === 0 ? (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-slate-500 text-center">
                    No active software or access requests.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {data?.accessRequests?.map((req: any) => (
                      <div key={req.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                        <div className="flex justify-between">
                          <span className="font-bold text-slate-900">{req.systemName}</span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700">
                            {formatStatusLabel(req.status)}
                          </span>
                        </div>
                        <div className="text-slate-600 text-[11px]">Type: {req.accessType}</div>
                        <div className="text-slate-500 font-mono text-[10px]">
                          Account: {req.accountIdentifier || 'Generating...'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ORIENTATION & POLICIES */}
            {activeTab === 'orientation' && (
              <div className="space-y-4 text-xs">
                <div>
                  <h4 className="font-bold text-slate-800 mb-2">Orientation Schedule & Attendance</h4>
                  {data?.orientations?.length === 0 ? (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded text-slate-500 text-center">
                      No orientation sessions currently scheduled.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {data?.orientations?.map((o: any) => (
                        <div key={o.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between items-center">
                          <div>
                            <span className="font-bold text-slate-900 block">{o.locationVenue || 'HR Training Room'}</span>
                            <span className="text-slate-500">Date: {o.orientationDate} • Trainer: {o.trainerName || 'HR Team'}</span>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">
                            {formatStatusLabel(o.status)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="font-bold text-slate-800 mb-2">Policy Acknowledgements</h4>
                  {data?.policies?.length === 0 ? (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded text-slate-500 text-center">
                      No policies assigned for formal acknowledgment.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[10px]">
                          <tr>
                            <th className="p-2">Policy Code</th>
                            <th className="p-2">Policy Title</th>
                            <th className="p-2">Version</th>
                            <th className="p-2">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data?.policies?.map((p: any) => (
                            <tr key={p.id} className="border-b border-slate-100">
                              <td className="p-2 font-mono text-[10px] font-bold">{p.policyCode}</td>
                              <td className="p-2">{p.policyName}</td>
                              <td className="p-2 font-mono text-[10px]">v{p.policyVersion}</td>
                              <td className="p-2">
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                                  {formatStatusLabel(p.status)}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* PROBATION SETUP */}
            {activeTab === 'probation' && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
                <span className="font-bold text-slate-800 text-sm block">
                  Probation Tracking & Confirmation Milestone
                </span>
                {data?.probations?.length === 0 ? (
                  <div className="text-slate-500">
                    Probation setup is automatically scheduled upon Employee Master registration.
                  </div>
                ) : (
                  data?.probations?.map((pb: any) => (
                    <div key={pb.id} className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <span className="text-slate-500 block">Probation Period:</span>
                        <span className="font-bold text-slate-900">{pb.probationPeriodMonths} Months</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Start Date:</span>
                        <span className="font-semibold text-slate-900">{pb.probationStartDate}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Confirmation Due Date:</span>
                        <span className="font-bold text-indigo-700">{pb.confirmationDueDate}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Status:</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          {formatStatusLabel(pb.status)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* STATUS HISTORY TAB */}
            {activeTab === 'history' && (
              <div className="space-y-2 text-xs">
                <span className="font-bold text-slate-800 block">Controlled State Transitions & Audit Trail</span>
                <div className="space-y-2">
                  {data?.statusHistory?.map((h: any) => (
                    <div key={h.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800">{h.newStatus}</span>
                          {h.previousStatus && (
                            <span className="text-[10px] text-slate-400">
                              (from {h.previousStatus})
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600 text-[11px] mt-0.5">{h.changeReason}</p>
                      </div>
                      <span className="text-[10px] text-slate-400 whitespace-nowrap">
                        {new Date(h.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2 text-xs">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
            >
              Close Record
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};
