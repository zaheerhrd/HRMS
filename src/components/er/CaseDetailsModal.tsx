import React, { useState, useEffect } from 'react';
import {
  X,
  UserCheck,
  ShieldAlert,
  Clock,
  CheckCircle2,
  Calendar,
  AlertTriangle,
  Building2,
  MapPin,
  FileText,
  History,
  Send,
  Plus,
  ArrowRightCircle,
  ExternalLink,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ERCase, ERCaseStatus } from '../../types/er.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface CaseDetailsModalProps {
  caseId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onRefresh?: () => void;
  onOpenInvestigationModal?: (caseItem: any) => void;
  onOpenResolutionModal?: (caseItem: any) => void;
}

export const CaseDetailsModal: React.FC<CaseDetailsModalProps> = ({
  caseId,
  isOpen,
  onClose,
  onRefresh,
  onOpenInvestigationModal,
  onOpenResolutionModal,
}) => {
  const { authFetch } = useAuth();
  const [caseDetails, setCaseDetails] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'investigation' | 'meetings' | 'resolution' | 'timeline'>('overview');

  // Status transition state
  const [newStatus, setNewStatus] = useState<ERCaseStatus>('UNDER_REVIEW');
  const [statusNotes, setStatusNotes] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  useEffect(() => {
    if (isOpen && caseId) {
      loadDetails();
    } else {
      setCaseDetails(null);
    }
  }, [isOpen, caseId]);

  const loadDetails = async () => {
    if (!caseId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/er/cases/${caseId}`);
      if (!res.ok) throw new Error('Failed to load case details');
      const data = await res.json();
      setCaseDetails(data);
      setNewStatus(data.status);
    } catch (err: any) {
      setError(err.message || 'Error fetching case');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async () => {
    if (!caseId || !newStatus) return;
    setIsUpdatingStatus(true);
    try {
      const res = await authFetch(`/api/er/cases/${caseId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus,
          notes: statusNotes,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update status');
      }
      setStatusNotes('');
      await loadDetails();
      onRefresh?.();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-bold text-slate-800 bg-slate-200/80 px-2.5 py-1 rounded">
              {caseDetails?.caseNumber || 'Loading...'}
            </span>
            <span className="text-xs uppercase tracking-wider font-semibold text-slate-500">
              {formatStatusLabel(caseDetails?.caseType || 'CASE')}
            </span>
            {caseDetails?.confidentialityLevel && caseDetails.confidentialityLevel !== 'NORMAL' && (
              <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                {caseDetails.confidentialityLevel}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-200 bg-white">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'investigation', label: `Investigations (${caseDetails?.investigations?.length || 0})` },
              { id: 'meetings', label: `Hearings & Meetings (${caseDetails?.meetings?.length || 0})` },
              { id: 'resolution', label: `Resolution & Appeals (${caseDetails?.resolutions?.length || 0})` },
              { id: 'timeline', label: `History Timeline (${caseDetails?.history?.length || 0})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 text-xs font-medium transition-colors border-b-2 whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-indigo-600 text-indigo-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
          {loading ? (
            <div className="py-16 text-center text-slate-400 text-sm">Loading case dossier...</div>
          ) : error ? (
            <div className="p-4 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">{error}</div>
          ) : caseDetails ? (
            <>
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  {/* Subject and Primary Details */}
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">{caseDetails.subject}</h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                      <span>Logged on {formatDate(caseDetails.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Priority: <strong className="text-slate-700">{caseDetails.priority}</strong></span>
                      <span aria-hidden="true">·</span>
                      <span>Current Status: <strong className="text-indigo-600">{formatStatusLabel(caseDetails.status)}</strong></span>
                      {caseDetails.targetResolutionDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Target SLA: {caseDetails.targetResolutionDate}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Description Box */}
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="text-xs uppercase tracking-wider font-semibold text-slate-500 block mb-1">
                      Case Summary & Description
                    </span>
                    <p className="text-sm text-slate-700 whitespace-pre-wrap">{caseDetails.description}</p>
                    {caseDetails.desiredOutcome && (
                      <div className="mt-3 pt-3 border-t border-slate-200">
                        <span className="text-xs font-semibold text-slate-600 block">Requested Outcome:</span>
                        <p className="text-xs text-slate-600 mt-0.5">{caseDetails.desiredOutcome}</p>
                      </div>
                    )}
                  </div>

                  {/* Parties & Location Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-lg border border-slate-200 bg-white space-y-2">
                      <span className="text-xs uppercase tracking-wider font-semibold text-slate-500 block">
                        Complainant / Grievant
                      </span>
                      <div className="text-sm font-medium text-slate-900">
                        {caseDetails.isAnonymous ? (
                          <span className="text-slate-500 italic">Anonymous Submission (Identity Protected)</span>
                        ) : (
                          <>
                            {caseDetails.employeeName || 'Not specified'}
                            {caseDetails.employeeCode && (
                              <span className="font-mono text-xs text-slate-500 ml-2">({caseDetails.employeeCode})</span>
                            )}
                          </>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        Department: {caseDetails.departmentName || '—'}
                      </div>
                    </div>

                    <div className="p-4 rounded-lg border border-slate-200 bg-white space-y-2">
                      <span className="text-xs uppercase tracking-wider font-semibold text-slate-500 block">
                        Respondent / Second Party
                      </span>
                      <div className="text-sm font-medium text-slate-900">
                        {caseDetails.respondentEmployeeName || caseDetails.respondentName || 'None Named'}
                        {caseDetails.respondentEmployeeCode && (
                          <span className="font-mono text-xs text-slate-500 ml-2">({caseDetails.respondentEmployeeCode})</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        Incident Location: {caseDetails.incidentLocation || caseDetails.locationName || '—'}
                      </div>
                    </div>
                  </div>

                  {/* Assigned Officer & Workflow Controls */}
                  <div className="p-4 rounded-lg border border-indigo-100 bg-indigo-50/40 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs uppercase tracking-wider font-semibold text-indigo-900 block">
                          Assigned Investigating Officer
                        </span>
                        <span className="text-sm font-medium text-slate-900">
                          {caseDetails.assignedUserName || 'Unassigned — Pending Assignment'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {onOpenInvestigationModal && (
                          <button
                            onClick={() => onOpenInvestigationModal(caseDetails)}
                            className="px-3 py-1.5 text-xs font-medium text-indigo-700 bg-white border border-indigo-200 rounded-lg hover:bg-indigo-50 transition-colors"
                          >
                            Launch Investigation
                          </button>
                        )}
                        {onOpenResolutionModal && (
                          <button
                            onClick={() => onOpenResolutionModal(caseDetails)}
                            className="px-3 py-1.5 text-xs font-medium text-emerald-700 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 transition-colors"
                          >
                            Propose Resolution
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quick Status Update Form */}
                    <div className="pt-3 border-t border-indigo-100/80 flex flex-col sm:flex-row items-center gap-3">
                      <select
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value as ERCaseStatus)}
                        className="w-full sm:w-48 text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                      >
                        <option value="SUBMITTED">SUBMITTED</option>
                        <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
                        <option value="UNDER_REVIEW">UNDER REVIEW</option>
                        <option value="INVESTIGATION">INVESTIGATION</option>
                        <option value="HEARING">HEARING</option>
                        <option value="DECISION_PENDING">DECISION PENDING</option>
                        <option value="RESOLUTION_PROPOSED">RESOLUTION PROPOSED</option>
                        <option value="RESOLVED">RESOLVED</option>
                        <option value="CLOSED">CLOSED</option>
                        <option value="REJECTED">REJECTED</option>
                        <option value="WITHDRAWN">WITHDRAWN</option>
                        <option value="ESCALATED">ESCALATED</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Optional transition notes..."
                        value={statusNotes}
                        onChange={(e) => setStatusNotes(e.target.value)}
                        className="w-full flex-1 text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                      />
                      <button
                        onClick={handleUpdateStatus}
                        disabled={isUpdatingStatus}
                        className="w-full sm:w-auto px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 shrink-0"
                      >
                        {isUpdatingStatus ? 'Updating...' : 'Update Status'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'investigation' && (
                <div className="space-y-4">
                  {caseDetails.investigations?.length === 0 ? (
                    <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl">
                      <p className="text-sm text-slate-500">No formal investigation logged for this case.</p>
                      {onOpenInvestigationModal && (
                        <button
                          onClick={() => onOpenInvestigationModal(caseDetails)}
                          className="mt-3 px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
                        >
                          Launch Investigation
                        </button>
                      )}
                    </div>
                  ) : (
                    caseDetails.investigations.map((inv: any) => (
                      <div key={inv.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                              {inv.investigationNumber}
                            </span>
                            <span className="text-xs font-semibold text-slate-700">{formatStatusLabel(inv.status)}</span>
                          </div>
                          <span className="text-xs text-slate-400">
                            Lead: {inv.leadInvestigatorName || 'Unassigned'}
                          </span>
                        </div>
                        {inv.allegationsSummary && (
                          <div className="text-xs text-slate-600">
                            <strong className="text-slate-700">Allegations:</strong> {inv.allegationsSummary}
                          </div>
                        )}
                        {inv.findings && (
                          <div className="text-xs text-slate-600">
                            <strong className="text-slate-700">Findings:</strong> {inv.findings}
                          </div>
                        )}
                        {inv.recommendations && (
                          <div className="text-xs text-slate-600">
                            <strong className="text-slate-700">Recommendations:</strong> {inv.recommendations}
                          </div>
                        )}
                        {inv.disciplinaryReferral && (
                          <div className="p-2 bg-amber-50 text-amber-800 text-xs rounded border border-amber-200 flex items-center gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                            <span>Referred for disciplinary action: {inv.disciplinaryNotes || 'Standard referral'}</span>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'meetings' && (
                <div className="space-y-4">
                  {caseDetails.meetings?.length === 0 ? (
                    <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl text-sm text-slate-500">
                      No management hearings or meetings recorded yet.
                    </div>
                  ) : (
                    caseDetails.meetings.map((m: any) => (
                      <div key={m.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-bold text-slate-800">{m.meetingNumber}</span>
                          <span className="text-xs text-slate-500">{m.meetingDate} {m.startTime || ''}</span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900">{m.title}</h4>
                        <div className="text-xs text-slate-500">Type: {m.meetingType} · Location: {m.location}</div>
                        {m.findingsAndDecisions && (
                          <p className="text-xs text-slate-700 mt-2 bg-slate-50 p-2.5 rounded border border-slate-100">
                            {m.findingsAndDecisions}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'resolution' && (
                <div className="space-y-4">
                  {caseDetails.resolutions?.length === 0 ? (
                    <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl">
                      <p className="text-sm text-slate-500">No formal resolution proposed yet.</p>
                      {onOpenResolutionModal && (
                        <button
                          onClick={() => onOpenResolutionModal(caseDetails)}
                          className="mt-3 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors"
                        >
                          Propose Resolution
                        </button>
                      )}
                    </div>
                  ) : (
                    caseDetails.resolutions.map((r: any) => (
                      <div key={r.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-bold text-slate-800">{r.resolutionNumber}</span>
                          <span className="text-xs font-semibold text-slate-700">Type: {r.resolutionType}</span>
                        </div>
                        <p className="text-sm text-slate-800 font-medium">{r.decisionSummary}</p>
                        {r.correctiveActions && (
                          <div className="text-xs text-slate-600">
                            <strong>Corrective Actions:</strong> {r.correctiveActions}
                          </div>
                        )}
                        {r.preventiveActions && (
                          <div className="text-xs text-slate-600">
                            <strong>Preventive Actions:</strong> {r.preventiveActions}
                          </div>
                        )}
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                          <span>Employee Acceptance: <strong className="text-slate-800">{r.employeeAcceptanceStatus}</strong></span>
                          <span>Resolved By: {r.resolvedByName || 'HR Lead'}</span>
                        </div>
                        {r.appealStatus && r.appealStatus !== 'NONE' && (
                          <div className="p-2.5 bg-rose-50 text-rose-800 text-xs rounded border border-rose-200">
                            <strong>Appeal ({r.appealStatus}):</strong> {r.appealReason || 'No appeal reason provided'}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'timeline' && (
                <div className="space-y-4">
                  {caseDetails.history?.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 text-sm">No historical log entries.</div>
                  ) : (
                    <div className="relative border-l border-slate-200 ml-4 pl-4 space-y-4">
                      {caseDetails.history.map((h: any) => (
                        <div key={h.id} className="relative">
                          <div className="absolute -left-6 top-1 w-2.5 h-2.5 rounded-full bg-indigo-500" />
                          <div className="text-xs font-semibold text-slate-900">{h.title}</div>
                          <div className="text-xs text-slate-400">
                            {new Date(h.createdAt).toLocaleString()} · {h.actionByName || 'System'}
                          </div>
                          {h.details && <p className="text-xs text-slate-600 mt-1">{h.details}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Confidential Employee Relations Dossier
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
