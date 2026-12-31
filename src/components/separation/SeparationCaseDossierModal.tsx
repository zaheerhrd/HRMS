import React, { useState, useEffect } from 'react';
import {
  X,
  UserMinus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  FileText,
  ShieldCheck,
  CreditCard,
  Award,
  Layers,
  ArrowRight,
  Loader2,
  RotateCcw,
  History,
  DollarSign,
  AlertCircle,
  ExternalLink,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { consolidateClearanceTasksByDepartment } from '../../utils/clearanceConsolidation.ts';
import type {
  SeparationCase,
  SeparationStage,
  ResignationRequest,
  SeparationClearanceTask,
  SeparationFinalSettlement,
  SeparationCertificate,
  SeparationCaseHistory,
} from '../../types/separation.ts';
import {
  formatStatusLabel,
  formatHistoryText,
  formatSafeTimestamp,
  getCloseCaseBlocker,
  isSettlementEditable,
  isSettlementPaid,
  sortHistoryTrailNewestFirst,
} from '../../utils/uiLabels.ts';
import { formatDate } from '../../utils/dateUtils.ts';

interface SeparationCaseDossierModalProps {
  caseId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onOpenCalculateSettlement?: (caseItem: SeparationCase) => void;
  onOpenRecordPayment?: (settlement: SeparationFinalSettlement) => void;
  onOpenCertificate?: (caseItem: SeparationCase) => void;
  onOpenExitInterview?: (caseItem: SeparationCase) => void;
}

const STAGES: { stage: SeparationStage; label: string; number: number }[] = [
  { stage: 'INITIATION', label: 'Initiation', number: 1 },
  { stage: 'APPROVAL', label: 'Approval', number: 2 },
  { stage: 'NOTICE_PERIOD', label: 'Notice Period', number: 3 },
  { stage: 'EXIT_INTERVIEW', label: 'Exit Interview', number: 4 },
  { stage: 'CLEARANCE', label: 'Clearance', number: 5 },
  { stage: 'FINAL_SETTLEMENT', label: 'Final Settlement', number: 6 },
  { stage: 'SETTLEMENT_PAID', label: 'Settlement Paid', number: 7 },
  { stage: 'CERTIFICATE_ISSUED', label: 'Certificates', number: 8 },
  { stage: 'CLOSED', label: 'Case Closed', number: 9 },
];

export const SeparationCaseDossierModal: React.FC<SeparationCaseDossierModalProps> = ({
  caseId,
  isOpen,
  onClose,
  onRefresh,
  onOpenCalculateSettlement,
  onOpenRecordPayment,
  onOpenCertificate,
  onOpenExitInterview,
}) => {
  const { authFetch } = useAuth();

  const [caseData, setCaseData] = useState<SeparationCase | null>(null);
  const [resignations, setResignations] = useState<ResignationRequest[]>([]);
  const [clearanceTasks, setClearanceTasks] = useState<SeparationClearanceTask[]>([]);
  const [settlement, setSettlement] = useState<SeparationFinalSettlement | null>(null);
  const [certificates, setCertificates] = useState<SeparationCertificate[]>([]);
  const [historyTrail, setHistoryTrail] = useState<SeparationCaseHistory[]>([]);
  
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'clearance' | 'settlement' | 'certificates' | 'history'>('overview');
  const [advancingStage, setAdvancingStage] = useState(false);
  const [generatingClearance, setGeneratingClearance] = useState(false);
  const [closingCase, setClosingCase] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [resignationActionLoading, setResignationActionLoading] = useState(false);
  const [resignationRemarks, setResignationRemarks] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && caseId) {
      setShowCloseConfirm(false);
      setResignationRemarks('');
      loadCaseDetails();
    }
  }, [isOpen, caseId]);

  const loadCaseDetails = async () => {
    if (!caseId) return;
    try {
      setLoading(true);
      setActionError(null);
      const res = await authFetch(`/api/separation/cases/${caseId}`);
      if (res.ok) {
        const json = await res.json();
        const dossier = json.data || json.case || null;
        setCaseData(dossier);
        setResignations(dossier?.resignations || json.resignations || []);
        setClearanceTasks(
          consolidateClearanceTasksByDepartment(
            dossier?.clearanceTasks || json.clearanceTasks || []
          )
        );
        setSettlement(
          (dossier?.settlements && dossier.settlements[0]) ||
            dossier?.settlement ||
            json.settlement ||
            null
        );
        setCertificates(dossier?.certificates || json.certificates || []);
        setHistoryTrail(sortHistoryTrailNewestFirst(dossier?.history || json.history || []));
      } else {
        const errJson = await res.json().catch(() => ({}));
        setActionError(errJson.error || 'Failed to load case dossier');
      }
    } catch (err: any) {
      console.error(err);
      setActionError(err.message || 'Failed to load case dossier');
    } finally {
      setLoading(false);
    }
  };

  const handleResignationDecision = async (rsgId: string, action: 'approve' | 'reject') => {
    if (action === 'reject' && !resignationRemarks.trim()) {
      setActionError('Please enter rejection remarks before rejecting the resignation.');
      return;
    }
    try {
      setResignationActionLoading(true);
      setActionError(null);
      const res = await authFetch(`/api/separation/resignations/${rsgId}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'HR',
          remarks: resignationRemarks.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Failed to ${action} resignation`);
      }
      setResignationRemarks('');
      await loadCaseDetails();
      onRefresh();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setResignationActionLoading(false);
    }
  };

  const handleAdvanceStage = async (nextStage: SeparationStage) => {
    if (!caseId) return;
    try {
      setAdvancingStage(true);
      setActionError(null);
      const res = await authFetch(`/api/separation/cases/${caseId}/stage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nextStage, notes: `Advanced to ${formatStatusLabel(nextStage)}` }),
      });
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to update case stage');
      }
      await loadCaseDetails();
      onRefresh();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setAdvancingStage(false);
    }
  };

  const handleGenerateClearance = async () => {
    if (!caseId) return;
    try {
      setGeneratingClearance(true);
      setActionError(null);
      const res = await authFetch(`/api/separation/cases/${caseId}/generate-clearance`, {
        method: 'POST',
      });
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to generate clearance tasks');
      }
      await loadCaseDetails();
      onRefresh();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setGeneratingClearance(false);
    }
  };

  const handleCloseCase = async () => {
    if (!caseId) return;
    try {
      setClosingCase(true);
      setActionError(null);
      const res = await authFetch(`/api/separation/cases/${caseId}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ closureNotes: 'Case officially verified, settled, and closed.' }),
      });
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to close case');
      }
      setShowCloseConfirm(false);
      await loadCaseDetails();
      onRefresh();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setClosingCase(false);
    }
  };

  if (!isOpen || !caseId) return null;

  const currentStageIndex = caseData
    ? STAGES.findIndex((s) => s.stage === caseData.currentStage)
    : 0;

  const clearedCount = clearanceTasks.filter((t) => t.status === 'CLEARED' || t.status === 'WAIVED').length;
  const allCleared = clearanceTasks.length > 0 && clearedCount === clearanceTasks.length;
  const isCaseClosed =
    caseData?.currentStage === 'CLOSED' || caseData?.status === 'COMPLETED';
  const closeBlocker = caseData
    ? getCloseCaseBlocker({
        currentStage: caseData.currentStage,
        caseStatus: caseData.status,
        clearanceCount: clearanceTasks.length,
        clearedCount,
        settlementStatus: settlement?.status || null,
      })
    : null;
  const canEditSettlement = !isCaseClosed && isSettlementEditable(settlement?.status);
  const isReadyToClose = Boolean(caseData && !isCaseClosed && !closeBlocker);
  const nextStageItem =
    currentStageIndex >= 0 && currentStageIndex < STAGES.length - 1
      ? STAGES[currentStageIndex + 1]
      : null;
  const nextStageBlocker = (() => {
    if (!caseData || !nextStageItem || isCaseClosed) return null;
    if (
      nextStageItem.stage === 'NOTICE_PERIOD' &&
      resignations.length > 0 &&
      resignations[0].status !== 'APPROVED'
    ) {
      return 'Approve resignation first';
    }
    if (nextStageItem.stage === 'FINAL_SETTLEMENT' && !allCleared) {
      return clearanceTasks.length === 0
        ? 'Generate and clear all departments first'
        : `Clear all departments first (${clearedCount}/${clearanceTasks.length})`;
    }
    if (nextStageItem.stage === 'SETTLEMENT_PAID' && !isSettlementPaid(settlement?.status)) {
      return 'Process final settlement payment first';
    }
    if (nextStageItem.stage === 'CLOSED' && closeBlocker) {
      return closeBlocker;
    }
    return null;
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
              <UserMinus className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-white text-base">
                  Separation Case Dossier: {caseData?.caseNumber || 'Loading...'}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950">
                  {formatStatusLabel(caseData?.separationType)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    isCaseClosed
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : isReadyToClose
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {isCaseClosed
                    ? 'Closed'
                    : isReadyToClose
                    ? 'Ready to Close'
                    : formatStatusLabel(caseData?.status)}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {caseData?.employeeName} ({caseData?.employeeCode}) • {caseData?.departmentName} • {caseData?.designationName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Interactive Lifecycle Stage Stepper */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 overflow-x-auto custom-scrollbar shrink-0">
          <div className="flex items-center justify-between min-w-[700px] gap-2">
            {STAGES.map((s, idx) => {
              const isClosedFinal =
                s.stage === 'CLOSED' &&
                (caseData?.currentStage === 'CLOSED' || caseData?.status === 'COMPLETED');
              const isCertCompleted =
                s.stage === 'CERTIFICATE_ISSUED' &&
                (certificates.length > 0 || currentStageIndex > idx);
              const isReadyCloseStep = s.stage === 'CLOSED' && isReadyToClose;
              const isPast = idx < currentStageIndex || isClosedFinal || isCertCompleted;
              const isCurrent =
                (idx === currentStageIndex && !isClosedFinal && !isCertCompleted) ||
                (isReadyCloseStep && !isClosedFinal);
              return (
                <div key={s.stage} className="flex items-center gap-1.5 flex-1">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 transition-colors ${
                      isPast
                        ? 'bg-emerald-500 text-white'
                        : isCurrent
                        ? 'bg-amber-600 text-white ring-4 ring-amber-100'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isPast ? <CheckCircle2 className="w-3.5 h-3.5" /> : s.number}
                  </div>
                  <span
                    className={`text-[11px] font-medium whitespace-nowrap ${
                      isCurrent
                        ? 'text-amber-800 font-bold'
                        : isPast
                        ? 'text-emerald-700 font-semibold'
                        : 'text-slate-400'
                    }`}
                  >
                    {s.label}
                  </span>
                  {idx < STAGES.length - 1 && (
                    <div
                      className={`h-0.5 flex-1 mx-1 ${
                        isPast ? 'bg-emerald-400' : 'bg-slate-200'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-4 px-6 border-b border-slate-200 text-xs font-medium text-slate-600 bg-white shrink-0">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === 'overview'
                ? 'border-amber-600 text-amber-700 font-bold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            1. Case Overview
          </button>
          <button
            onClick={() => setActiveTab('clearance')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'clearance'
                ? 'border-amber-600 text-amber-700 font-bold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <span>2. Departmental Clearance</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-100 text-slate-600 font-bold">
              {clearedCount}/{clearanceTasks.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('settlement')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'settlement'
                ? 'border-amber-600 text-amber-700 font-bold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <span>3. Final Settlement</span>
            {settlement && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                isSettlementPaid(settlement.status)
                  ? 'bg-emerald-100 text-emerald-800'
                  : settlement.status === 'APPROVED'
                  ? 'bg-indigo-100 text-indigo-800'
                  : 'bg-amber-100 text-amber-800'
              }`}>
                {formatStatusLabel(settlement.status)}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('certificates')}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === 'certificates'
                ? 'border-amber-600 text-amber-700 font-bold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            4. Service Certificates ({certificates.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === 'history'
                ? 'border-amber-600 text-amber-700 font-bold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            5. Audit Trail & History ({historyTrail.length})
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {actionError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-slate-500 flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-amber-600" />
              <span className="text-xs">Loading case dossier details...</span>
            </div>
          ) : !caseData ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Case dossier not found
            </div>
          ) : activeTab === 'overview' ? (
            <div className="space-y-4">
              {/* Key Metrics Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] uppercase font-bold block">Initiation Date</span>
                  <span className="font-semibold text-slate-800 text-xs">{formatDate(caseData.initiationDate, '—')}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] uppercase font-bold block">Contractual Notice</span>
                  <span className="font-semibold text-slate-800 text-xs">{caseData.contractualNoticeDays} Days</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] uppercase font-bold block">Proposed LWD</span>
                  <span className="font-semibold text-amber-700 text-xs">{formatDate(caseData.proposedLastWorkingDate, '—')}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] uppercase font-bold block">Approved LWD</span>
                  <span className="font-semibold text-emerald-700 text-xs">{caseData.approvedLastWorkingDate ? formatDate(caseData.approvedLastWorkingDate) : 'Pending Approval'}</span>
                </div>
              </div>

              {/* Case Statement & Handover */}
              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3 shadow-2xs">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Reason & Handover Details
                </h4>
                <div className="text-xs grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-400 text-[11px] block">Reason Category:</span>
                    <span className="font-semibold text-slate-700">
                      {caseData.reasonCategory ? formatStatusLabel(caseData.reasonCategory) : 'Standard'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">Notice Treatment:</span>
                    <span className="font-semibold text-slate-700">
                      {caseData.noticePeriodTreatment ? formatStatusLabel(caseData.noticePeriodTreatment) : '—'}
                    </span>
                  </div>
                </div>
                {caseData.reasonDetails && (
                  <div className="text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <span className="text-slate-400 text-[10px] block font-bold">Statement:</span>
                    <p className="text-slate-700 mt-0.5">{caseData.reasonDetails}</p>
                  </div>
                )}
                {caseData.handoverNotes && (
                  <div className="text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <span className="text-slate-400 text-[10px] block font-bold">Handover Notes:</span>
                    <p className="text-slate-700 mt-0.5">{caseData.handoverNotes}</p>
                  </div>
                )}
              </div>

              {/* Linked Resignation Approval Card */}
              {resignations.length > 0 && (
                <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Resignation Request & Approval Status
                    </h4>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        resignations[0].status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : resignations[0].status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {formatStatusLabel(resignations[0].status)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400 text-[10px] block">Request #</span>
                      <span className="font-mono font-bold text-slate-800">
                        {resignations[0].resignationNumber}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Line Manager Decision</span>
                      <span className="font-semibold text-slate-700">
                        {resignations[0].managerDecision ? formatStatusLabel(resignations[0].managerDecision) : 'Pending'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">HR Final Decision</span>
                      <span className="font-semibold text-slate-700">
                        {resignations[0].hrDecision ? formatStatusLabel(resignations[0].hrDecision) : 'Pending'}
                      </span>
                    </div>
                  </div>
                  {['SUBMITTED', 'PENDING_MANAGER_APPROVAL', 'PENDING_HR_APPROVAL'].includes(
                    resignations[0].status
                  ) && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <input
                        type="text"
                        value={resignationRemarks}
                        onChange={(e) => setResignationRemarks(e.target.value)}
                        placeholder="Enter approval or rejection remarks..."
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={resignationActionLoading}
                          onClick={() => handleResignationDecision(resignations[0].id, 'approve')}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Resignation</span>
                        </button>
                        <button
                          type="button"
                          disabled={resignationActionLoading}
                          onClick={() => handleResignationDecision(resignations[0].id, 'reject')}
                          className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject Resignation</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Action Toolbar */}
              {isCaseClosed ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <h4 className="text-xs font-bold text-emerald-900">
                      Case Closed & Archived
                    </h4>
                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      This separation workflow is finalized. The employee&apos;s employment status is now{' '}
                      <strong className="font-semibold">Inactive</strong> (separation method:{' '}
                      <strong className="font-semibold">{formatStatusLabel(caseData.separationType)}</strong>).
                      Stage transitions, clearance generation, and settlement modifications are locked. All historical records remain preserved.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold text-amber-900">Current Stage Actions</h4>
                      <p className="text-[11px] text-amber-700">
                        {nextStageBlocker
                          ? `Next required step: ${nextStageBlocker}`
                          : 'Advance the case sequentially through each required stage'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {clearanceTasks.length === 0 && (caseData.currentStage === 'EXIT_INTERVIEW' || caseData.currentStage === 'CLEARANCE') && (
                        <button
                          type="button"
                          disabled={generatingClearance}
                          onClick={handleGenerateClearance}
                          className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-semibold hover:bg-amber-700 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                        >
                          {generatingClearance ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
                          <span>Generate 8-Dept Clearance</span>
                        </button>
                      )}
                      {nextStageItem && nextStageItem.stage !== 'CLOSED' && (
                        <button
                          type="button"
                          disabled={advancingStage || Boolean(nextStageBlocker)}
                          title={nextStageBlocker || undefined}
                          onClick={() => handleAdvanceStage(nextStageItem.stage)}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {advancingStage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                          <span>Advance to {nextStageItem.label}</span>
                        </button>
                      )}
                      {!showCloseConfirm && (
                        <button
                          type="button"
                          disabled={closingCase || Boolean(closeBlocker)}
                          title={closeBlocker || undefined}
                          onClick={() => setShowCloseConfirm(true)}
                          className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Final Close Case</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'clearance' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Departmental Clearance Tasks
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Required clearances from IT, Finance, Assets, Admin, Line Manager, and Stores
                  </p>
                </div>
                {!isCaseClosed && clearanceTasks.length === 0 && (
                  <button
                    type="button"
                    onClick={handleGenerateClearance}
                    disabled={generatingClearance}
                    className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Generate Standard Checklists</span>
                  </button>
                )}
              </div>

              {clearanceTasks.length === 0 ? (
                <div className="py-12 border-2 border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-400">
                  No clearance checklists generated yet for this separation case.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                  {clearanceTasks.map((t) => (
                    <div key={t.id} className="p-3.5 flex items-center justify-between text-xs hover:bg-slate-50 transition-colors">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800">{t.departmentName}</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            t.status === 'CLEARED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : t.status === 'ISSUE_REPORTED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {formatStatusLabel(t.status)}
                          </span>
                        </div>
                        <p className="text-slate-600 text-[11px] leading-relaxed">
                          {t.taskDescription || t.checklistSummary || 'Standard handover task'}
                        </p>
                        {t.recoveryAmountAssessed && Number(t.recoveryAmountAssessed) > 0 && (
                          <span className="text-rose-600 font-semibold text-[11px] block">
                            Damage/Loss Recovery Assessed: PKR {Number(t.recoveryAmountAssessed).toLocaleString()}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-3">
                        {!isCaseClosed && t.status !== 'CLEARED' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await authFetch(`/api/separation/clearance-tasks/${t.id}/update`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  status: 'CLEARED',
                                  remarks: 'Cleared by HR Admin',
                                  syncDepartmentTasks: true,
                                }),
                              });
                              await loadCaseDetails();
                              onRefresh();
                            }}
                            className="px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-medium cursor-pointer"
                          >
                            Mark Cleared
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : activeTab === 'settlement' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Final Settlement (Payables vs Deductions)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Comprehensive final dues including leave encashment, loan deductions, and gratuity
                  </p>
                </div>
                {canEditSettlement && caseData && onOpenCalculateSettlement && (
                  <button
                    type="button"
                    disabled={!allCleared}
                    title={!allCleared ? 'Clear all departmental clearances first' : undefined}
                    onClick={() => onOpenCalculateSettlement(caseData)}
                    className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    <span>{settlement ? 'Re-Calculate Draft' : 'Calculate Settlement'}</span>
                  </button>
                )}
              </div>

              {!settlement ? (
                <div className="py-12 border-2 border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-400">
                  No final settlement has been calculated yet. Click above to run draft calculation.
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs">
                      <span className="text-emerald-700 font-bold block text-[11px]">Total Payables</span>
                      <span className="text-emerald-950 font-bold text-base">
                        PKR {Number(settlement.totalPayablesAmount ?? settlement.totalPayables ?? 0).toLocaleString()}
                      </span>
                      <p className="text-[10px] text-emerald-600 mt-1">
                        Salary up to LWD, Leave encashment, Gratuity
                      </p>
                    </div>
                    <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl text-xs">
                      <span className="text-rose-700 font-bold block text-[11px]">Total Deductions</span>
                      <span className="text-rose-950 font-bold text-base">
                        PKR {Number(settlement.totalDeductionsAmount ?? settlement.totalDeductions ?? 0).toLocaleString()}
                      </span>
                      <p className="text-[10px] text-rose-600 mt-1">
                        Outstanding loans, notice shortfall, asset damage
                      </p>
                    </div>
                    <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xl text-xs">
                      <span className="text-indigo-700 font-bold block text-[11px]">Net Payable / Settlement</span>
                      <span className="text-indigo-950 font-bold text-base">
                        PKR {Number(settlement.netSettlementAmount ?? settlement.netPayable ?? 0).toLocaleString()}
                      </span>
                      <p className={`text-[10px] mt-1 ${isSettlementPaid(settlement.status) ? 'text-emerald-700' : 'text-indigo-600'}`}>
                        Status: <strong className="font-semibold">{formatStatusLabel(settlement.status)}</strong>
                      </p>
                    </div>
                  </div>

                  {!isCaseClosed && settlement.status === 'APPROVED' && onOpenRecordPayment && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between text-xs">
                      <span>Settlement approved by Management. Ready to disburse final funds.</span>
                      <button
                        type="button"
                        onClick={() => onOpenRecordPayment(settlement)}
                        className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                      >
                        Record Payment
                      </button>
                    </div>
                  )}

                  {isReadyToClose && isSettlementPaid(settlement.status) && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-emerald-900">
                        All departmental clearances are complete and settlement payment is processed. This case is ready to be finalized and closed.
                      </span>
                      <button
                        type="button"
                        disabled={closingCase}
                        onClick={() => setShowCloseConfirm(true)}
                        className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Final Close Case</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : activeTab === 'certificates' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Experience & Service Certificates
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Official relieving letters and verified service records
                  </p>
                </div>
                {caseData && onOpenCertificate && (
                  <button
                    type="button"
                    onClick={() => onOpenCertificate(caseData)}
                    className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Issue New Certificate</span>
                  </button>
                )}
              </div>

              {certificates.length === 0 ? (
                <div className="py-12 border-2 border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-400">
                  No service certificate generated yet.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {certificates.map((cert) => (
                    <div key={cert.id} className="p-3.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{cert.certificateNumber}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            {formatStatusLabel(cert.certificateType)}
                          </span>
                        </div>
                        <p className="text-slate-500 text-[11px] mt-0.5">
                          Service: {formatDate(cert.verifiedJoiningDate, '—')} to {formatDate(cert.verifiedLastWorkingDate, '—')}
                        </p>
                      </div>
                      <span className="text-emerald-700 font-semibold text-[11px]">{formatStatusLabel(cert.status)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Immutable Case Audit Trail
              </h4>
              {historyTrail.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">No history records found.</div>
              ) : (
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {historyTrail.map((h) => (
                    <div key={h.id} className="p-3 flex items-start gap-3 text-xs">
                      <History className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div className="space-y-0.5 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800">{formatHistoryText(h.title || h.action)}</span>
                          <span className="text-slate-400 text-[10px] whitespace-nowrap">
                            {formatSafeTimestamp(h.createdAt)}
                          </span>
                        </div>
                        <p className="text-slate-500 text-[11px]">{formatHistoryText(h.details || h.notes || 'Transition recorded')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Inline confirmation banner above footer when closing from any tab */}
        {showCloseConfirm && !isCaseClosed && caseData && (
          <div className="px-6 py-3 bg-emerald-50 border-t border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs shrink-0">
            <span className="text-emerald-950">
              Confirm closing this case? Employee status will be set to <strong>Inactive</strong> while preserving the separation method ({formatStatusLabel(caseData.separationType)}) and all historical records.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCloseConfirm(false)}
                className="px-2.5 py-1 text-slate-600 hover:bg-white rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={closingCase}
                onClick={handleCloseCase}
                className="px-3 py-1.5 bg-emerald-600 text-white font-semibold rounded-lg hover:bg-emerald-700 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {closingCase && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>Confirm Close</span>
              </button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-500">
            Lifecycle & Separation • Case ID: <span className="font-mono">{caseData?.caseNumber}</span>
          </span>
          <div className="flex items-center gap-2">
            {isReadyToClose && !showCloseConfirm && (
              <button
                type="button"
                disabled={closingCase}
                onClick={() => setShowCloseConfirm(true)}
                className="px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Final Close Case</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold hover:bg-slate-300 transition-colors cursor-pointer"
            >
              Close Dossier
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
