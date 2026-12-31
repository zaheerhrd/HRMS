import React, { useState, useEffect } from 'react';
import {
  X,
  Shield,
  AlertTriangle,
  FileText,
  Clock,
  User,
  Building,
  CheckCircle2,
  Calendar,
  Send,
  Scale,
  Users,
  DollarSign,
  AlertCircle,
  History,
  ExternalLink,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineCase } from '../../types/discipline.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface CaseDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  caseId: string | null;
  onRefreshParent: () => void;
  onOpenShowCause: (caseItem: DisciplineCase) => void;
  onOpenResponse: (caseItem: DisciplineCase) => void;
  onOpenDecision: (caseItem: DisciplineCase) => void;
}

export const CaseDossierModal: React.FC<CaseDossierModalProps> = ({
  isOpen,
  onClose,
  caseId,
  onRefreshParent,
  onOpenShowCause,
  onOpenResponse,
  onOpenDecision,
}) => {
  const { authFetch } = useAuth();
  const [loading, setLoading] = useState(false);
  const [caseData, setCaseData] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'notices' | 'investigation' | 'hearings' | 'decision' | 'penalties' | 'appeals' | 'history'>('overview');
  const [closing, setClosing] = useState(false);
  const [closureReason, setClosureReason] = useState('');
  const [showCloseBox, setShowCloseBox] = useState(false);

  useEffect(() => {
    if (isOpen && caseId) {
      fetchCaseDetails();
    }
  }, [isOpen, caseId]);

  const fetchCaseDetails = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`/api/discipline/cases/${caseId}`);
      if (res.ok) {
        const data = await res.json();
        setCaseData(data.data);
      }
    } catch (err: any) {
      console.warn('Failed to load case dossier:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCloseCase = async () => {
    if (!closureReason.trim() || !caseId) return;
    try {
      setClosing(true);
      const res = await authFetch(`/api/discipline/cases/${caseId}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ closureReason }),
      });
      if (res.ok) {
        setShowCloseBox(false);
        fetchCaseDetails();
        onRefreshParent();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setClosing(false);
    }
  };

  if (!isOpen) return null;

  const stageColors: Record<string, string> = {
    CASE_INITIATION: 'bg-slate-700 text-slate-200',
    INITIAL_REVIEW: 'bg-blue-900/60 text-blue-300 border border-blue-500/30',
    SHOW_CAUSE: 'bg-amber-900/60 text-amber-300 border border-amber-500/30',
    INVESTIGATION: 'bg-purple-900/60 text-purple-300 border border-purple-500/30',
    HEARING: 'bg-indigo-900/60 text-indigo-300 border border-indigo-500/30',
    DECISION: 'bg-teal-900/60 text-teal-300 border border-teal-500/30',
    WARNING_ISSUED: 'bg-orange-900/60 text-orange-300 border border-orange-500/30',
    PENALTY_ENFORCED: 'bg-red-900/60 text-red-300 border border-red-500/30',
    APPEAL: 'bg-pink-900/60 text-pink-300 border border-pink-500/30',
    CLOSED: 'bg-emerald-900/60 text-emerald-300 border border-emerald-500/30',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-5xl w-full text-slate-200 shadow-2xl relative my-6 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-white tracking-wide">
                  {caseData?.caseNumber || 'Loading Case...'}
                </span>
                {caseData && (
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${stageColors[caseData.currentStage] || 'bg-slate-800 text-slate-300'}`}>
                    {formatStatusLabel(caseData.currentStage)}
                  </span>
                )}
                {caseData && (
                  <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono">
                    {caseData.confidentialityLevel}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {caseData ? `${caseData.employeeName} (${caseData.employeeCode}) • ${caseData.departmentName || 'Dept N/A'} • ${caseData.companyName || ''}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {caseData && caseData.status !== 'CLOSED' && (
              <button
                onClick={() => setShowCloseBox(!showCloseBox)}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1.5 rounded-md font-medium border border-slate-700 transition-colors"
              >
                {showCloseBox ? 'Cancel Close' : 'Close Case'}
              </button>
            )}
            <button onClick={onClose} className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Quick Close Box if open */}
        {showCloseBox && (
          <div className="p-4 bg-red-950/40 border-b border-red-900/40 flex flex-col md:flex-row gap-3 items-center">
            <div className="flex-1 w-full">
              <label className="block text-[11px] font-semibold text-red-300 mb-1">Formal Case Closure Justification</label>
              <input
                type="text"
                placeholder="Reason for closing case (e.g. Sanction fulfilled, Exonerated after appeal, Settled)..."
                value={closureReason}
                onChange={(e) => setClosureReason(e.target.value)}
                className="w-full bg-slate-900 border border-red-800/60 rounded px-3 py-1.5 text-xs text-white"
              />
            </div>
            <button
              onClick={handleCloseCase}
              disabled={closing || !closureReason.trim()}
              className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded text-xs font-semibold disabled:opacity-50 mt-4 md:mt-0"
            >
              {closing ? 'Closing...' : 'Confirm Closure'}
            </button>
          </div>
        )}

        {/* Stage Workflow Pipeline Bar */}
        {caseData && (
          <div className="bg-slate-950 px-5 py-2.5 border-b border-slate-800/80 overflow-x-auto custom-scrollbar">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 min-w-max">
              {[
                { stage: 'CASE_INITIATION', label: '1. Initiation' },
                { stage: 'INITIAL_REVIEW', label: '2. Review' },
                { stage: 'SHOW_CAUSE', label: '3. Show Cause' },
                { stage: 'INVESTIGATION', label: '4. Investigation' },
                { stage: 'HEARING', label: '5. Hearing' },
                { stage: 'DECISION', label: '6. Decision' },
                { stage: 'WARNING_ISSUED', label: '7. Warning' },
                { stage: 'PENALTY_ENFORCED', label: '8. Penalty' },
                { stage: 'APPEAL', label: '9. Appeal' },
                { stage: 'CLOSED', label: '10. Closed' },
              ].map((step, idx) => {
                const isCurrent = caseData.currentStage === step.stage;
                return (
                  <React.Fragment key={step.stage}>
                    <div
                      className={`px-2 py-1 rounded font-medium flex items-center gap-1 text-[10px] ${
                        isCurrent
                          ? 'bg-indigo-600 text-white font-bold shadow-xs'
                          : 'bg-slate-900 text-slate-500'
                      }`}
                    >
                      <span>{step.label}</span>
                    </div>
                    {idx < 9 && <ChevronRight className="w-3 h-3 text-slate-700 shrink-0" />}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-800 bg-slate-900 px-5 gap-1 text-xs font-medium overflow-x-auto custom-scrollbar">
          {[
            { key: 'overview', label: 'Case Dossier' },
            { key: 'notices', label: `Show Cause (${caseData?.notices?.length || 0})` },
            { key: 'investigation', label: `Investigation (${caseData?.investigations?.length || 0})` },
            { key: 'hearings', label: `Hearings (${caseData?.hearings?.length || 0})` },
            { key: 'decision', label: `Decisions (${caseData?.decisions?.length || 0})` },
            { key: 'penalties', label: `Penalties & Warnings (${(caseData?.warnings?.length || 0) + (caseData?.penalties?.length || 0)})` },
            { key: 'appeals', label: `Appeals (${caseData?.appeals?.length || 0})` },
            { key: 'history', label: `Audit Log (${caseData?.history?.length || 0})` },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`py-2.5 px-3 border-b-2 font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.key
                  ? 'border-indigo-500 text-white font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content Body */}
        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-4">
          {loading ? (
            <div className="text-center py-12 text-slate-500 text-xs">Loading case dossier...</div>
          ) : !caseData ? (
            <div className="text-center py-12 text-slate-500 text-xs">Case record not found.</div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  {/* Action Bar */}
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-400 font-medium">Quick Workflow Actions:</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => onOpenShowCause(caseData)}
                        className="text-xs bg-amber-600/30 hover:bg-amber-600 text-amber-200 px-3 py-1.5 rounded-md font-medium border border-amber-500/40 transition-colors flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Issue Show Cause Notice
                      </button>
                      <button
                        onClick={() => onOpenResponse(caseData)}
                        className="text-xs bg-blue-600/30 hover:bg-blue-600 text-blue-200 px-3 py-1.5 rounded-md font-medium border border-blue-500/40 transition-colors flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Record Employee Response
                      </button>
                      <button
                        onClick={() => onOpenDecision(caseData)}
                        className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-md font-semibold transition-colors flex items-center gap-1.5"
                      >
                        <Scale className="w-3.5 h-3.5" />
                        Record Formal Decision
                      </button>
                    </div>
                  </div>

                  {/* Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-2">
                      <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wide">Allegation Summary</h4>
                      <p className="text-sm font-semibold text-white">{caseData.allegedViolation}</p>
                      <p className="text-xs text-slate-400 whitespace-pre-wrap leading-relaxed">{caseData.description}</p>
                    </div>

                    <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-2 text-xs">
                      <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wide">Case Particulars</h4>
                      <div className="grid grid-cols-2 gap-2 text-slate-400">
                        <div><span className="text-slate-500">Incident Date:</span> <span className="text-white font-medium">{formatDate(caseData.incidentDate)}</span></div>
                        <div><span className="text-slate-500">Reported Date:</span> <span className="text-white font-medium">{formatDate(caseData.reportedDate)}</span></div>
                        <div><span className="text-slate-500">Source:</span> <span className="text-white font-medium">{caseData.sourceType}</span></div>
                        <div><span className="text-slate-500">Priority:</span> <span className="text-white font-medium">{caseData.priority}</span></div>
                        <div><span className="text-slate-500">Category:</span> <span className="text-white font-medium">{caseData.categoryName || 'Uncategorized'}</span></div>
                        <div><span className="text-slate-500">Location:</span> <span className="text-white font-medium">{caseData.incidentLocation || 'N/A'}</span></div>
                        <div><span className="text-slate-500">Assigned HR:</span> <span className="text-white font-medium">{caseData.assignedHrName || 'Unassigned'}</span></div>
                        <div><span className="text-slate-500">Final Decision:</span> <span className="text-emerald-400 font-medium">{caseData.finalDecision || 'Pending'}</span></div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'notices' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-300 uppercase">Show Cause Notices Issued</h4>
                    <button
                      onClick={() => onOpenShowCause(caseData)}
                      className="text-xs bg-amber-600 hover:bg-amber-500 text-white px-2.5 py-1 rounded font-medium flex items-center gap-1"
                    >
                      <Send className="w-3 h-3" />
                      Issue New Notice
                    </button>
                  </div>
                  {(!caseData.notices || caseData.notices.length === 0) ? (
                    <div className="p-8 text-center text-slate-500 text-xs bg-slate-950 border border-slate-800 rounded-lg">
                      No show cause notices issued yet for this case.
                    </div>
                  ) : (
                    caseData.notices.map((n: any) => (
                      <div key={n.id} className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold text-amber-400">{n.noticeNumber}</span>
                          <span className="text-slate-400">Due: <strong className="text-white">{formatDate(n.responseDeadline)}</strong> ({n.responseDueDays} days window)</span>
                        </div>
                        <p className="text-xs font-semibold text-white">{n.allegationsSummary}</p>
                        <p className="text-xs text-slate-400">{n.detailedParticulars}</p>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px] text-slate-500">
                          <span>Delivery: {n.deliveryMethod}</span>
                          <span>Acknowledged: {n.acknowledgedByEmployee ? `Yes (${formatDate(n.acknowledgementDate)})` : 'Pending'}</span>
                          <span className="text-amber-400 font-medium">{formatStatusLabel(n.status)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'investigation' && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-300 uppercase">Investigation & Evidence Register</h4>
                  {(!caseData.investigations || caseData.investigations.length === 0) ? (
                    <div className="p-8 text-center text-slate-500 text-xs bg-slate-950 border border-slate-800 rounded-lg">
                      No formal investigations registered for this case.
                    </div>
                  ) : (
                    caseData.investigations.map((inv: any) => (
                      <div key={inv.id} className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-purple-400">{inv.investigationNumber}</span>
                          <span className="text-purple-300 bg-purple-950/60 px-2 py-0.5 rounded border border-purple-800/40">{formatStatusLabel(inv.status)}</span>
                        </div>
                        <p><strong className="text-slate-400">Allegations Investigated:</strong> {inv.allegations}</p>
                        {inv.findings && <p><strong className="text-slate-400">Findings:</strong> {inv.findings}</p>}
                        {inv.recommendations && <p><strong className="text-slate-400">Recommendations:</strong> {inv.recommendations}</p>}
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'hearings' && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-300 uppercase">Formal Disciplinary Hearings</h4>
                  {(!caseData.hearings || caseData.hearings.length === 0) ? (
                    <div className="p-8 text-center text-slate-500 text-xs bg-slate-950 border border-slate-800 rounded-lg">
                      No hearings scheduled for this case yet.
                    </div>
                  ) : (
                    caseData.hearings.map((h: any) => (
                      <div key={h.id} className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-indigo-400">{h.hearingNumber}</span>
                          <span className="text-slate-400">{formatDate(h.hearingDate)} at {h.hearingTime} • {h.location}</span>
                        </div>
                        <p><strong className="text-slate-400">Agenda:</strong> {h.agenda}</p>
                        {h.proceedingsNotes && <p><strong className="text-slate-400">Proceedings:</strong> {h.proceedingsNotes}</p>}
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'decision' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-300 uppercase">Formal Disciplinary Determinations</h4>
                    <button
                      onClick={() => onOpenDecision(caseData)}
                      className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1 rounded font-medium flex items-center gap-1"
                    >
                      <Scale className="w-3 h-3" />
                      Record Decision
                    </button>
                  </div>
                  {(!caseData.decisions || caseData.decisions.length === 0) ? (
                    <div className="p-8 text-center text-slate-500 text-xs bg-slate-950 border border-slate-800 rounded-lg">
                      No formal decision issued for this case yet.
                    </div>
                  ) : (
                    caseData.decisions.map((d: any) => (
                      <div key={d.id} className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-emerald-400">{d.decisionNumber}</span>
                          <span className="text-xs font-bold text-indigo-300 bg-indigo-950/60 px-2.5 py-0.5 rounded border border-indigo-800/40">
                            {formatStatusLabel(d.decisionType)}
                          </span>
                        </div>
                        <p><strong className="text-slate-400">Established Findings:</strong> {d.allegationsEstablished}</p>
                        <p><strong className="text-slate-400">Findings:</strong> {d.findings}</p>
                        <p><strong className="text-slate-400">Reasoning:</strong> {d.reasoning}</p>
                        {d.prescribedAction && <p><strong className="text-slate-400">Prescribed Action:</strong> {d.prescribedAction}</p>}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px] text-slate-500">
                          <span>Effective: {formatDate(d.effectiveDate)}</span>
                          <span>Appeal Allowed: {d.appealAllowed ? `Yes (Deadline: ${formatDate(d.appealDeadlineDate)})` : 'No'}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'penalties' && (
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-slate-300 uppercase">Warnings & Penalties Enforced</h4>
                  <div className="space-y-2">
                    {caseData.warnings?.map((w: any) => (
                      <div key={w.id} className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs space-y-1">
                        <div className="flex items-center justify-between font-mono">
                          <span className="text-orange-400 font-bold">{w.warningNumber} ({formatStatusLabel(w.warningType)})</span>
                          <span className="text-slate-500">Expires: {w.expiryDate ? formatDate(w.expiryDate) : 'N/A'}</span>
                        </div>
                        <p className="text-slate-300">{w.reason}</p>
                      </div>
                    ))}
                    {caseData.penalties?.map((p: any) => (
                      <div key={p.id} className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs space-y-1">
                        <div className="flex items-center justify-between font-mono">
                          <span className="text-red-400 font-bold">{p.penaltyNumber} ({formatStatusLabel(p.actionType)})</span>
                          <span className="text-slate-500">{formatStatusLabel(p.status)}</span>
                        </div>
                        <p className="text-slate-200 font-semibold">{p.actionTitle}</p>
                        <p className="text-slate-400">{p.description}</p>
                        {p.isPayrollRecovery && (
                          <div className="p-2 bg-red-950/40 border border-red-900/40 rounded text-red-300 text-[11px] font-mono">
                            Payroll Recovery: PKR {p.payrollRecoveryAmount} ({p.payrollRecoveryPeriod})
                          </div>
                        )}
                      </div>
                    ))}
                    {(!caseData.warnings?.length && !caseData.penalties?.length) && (
                      <div className="p-8 text-center text-slate-500 text-xs bg-slate-950 border border-slate-800 rounded-lg">
                        No warnings or penalties registered for this case.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'appeals' && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-300 uppercase">Appeals Lodged</h4>
                  {(!caseData.appeals || caseData.appeals.length === 0) ? (
                    <div className="p-8 text-center text-slate-500 text-xs bg-slate-950 border border-slate-800 rounded-lg">
                      No appeals have been lodged for this case.
                    </div>
                  ) : (
                    caseData.appeals.map((apl: any) => (
                      <div key={apl.id} className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-pink-400">{apl.appealNumber}</span>
                          <span className="text-slate-400">Date: {formatDate(apl.appealDate)} • Status: {formatStatusLabel(apl.status)}</span>
                        </div>
                        <p><strong className="text-slate-400">Grounds of Appeal:</strong> {apl.grounds}</p>
                        {apl.appealOutcome && (
                          <div className="p-2 bg-slate-900 rounded border border-slate-800 text-slate-300">
                            <strong>Outcome:</strong> {apl.appealOutcome} - {apl.decisionReason}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'history' && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 uppercase">Case Audit Trail Stream</h4>
                  {caseData.history?.map((h: any) => (
                    <div key={h.id} className="p-3 bg-slate-950 border border-slate-800/80 rounded-lg text-xs flex items-start gap-3">
                      <div className="w-2 h-2 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                      <div className="flex-1 space-y-0.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{h.title}</span>
                          <span className="text-[10px] text-slate-500">{new Date(h.createdAt).toLocaleString()}</span>
                        </div>
                        {h.details && <p className="text-slate-400 text-[11px]">{h.details}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
