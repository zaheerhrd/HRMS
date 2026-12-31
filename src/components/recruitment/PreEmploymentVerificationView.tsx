import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { PreEmploymentChecklist, VerificationStatus, Candidate } from '../../types/recruitment.ts';
import {
  ShieldCheck,
  CheckCircle,
  XCircle,
  Clock,
  Search,
  Filter,
  UserCheck,
  AlertCircle,
  HeartPulse,
  FileText,
  Building2,
  Sparkles,
  ArrowRight,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';

interface Props {
  initialCandidateId?: string;
  onNavigateToEmployeeProfile?: (employeeId: string) => void;
}

export const PreEmploymentVerificationView: React.FC<Props> = ({
  initialCandidateId,
  onNavigateToEmployeeProfile,
}) => {
  const { authFetch } = useAuth();

  const [checklists, setChecklists] = useState<PreEmploymentChecklist[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(initialCandidateId || 'ALL');
  const [activeTab, setActiveTab] = useState<'all' | 'medical'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Verification modal
  const [selectedCheckForVerify, setSelectedCheckForVerify] = useState<PreEmploymentChecklist | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<VerificationStatus>('VERIFIED');
  const [overrideReason, setOverrideReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Conversion state
  const [convertingCandidate, setConvertingCandidate] = useState<Candidate | null>(null);
  const [convertedResult, setConvertedResult] = useState<any | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const q = selectedCandidateId !== 'ALL' ? `?candidateId=${selectedCandidateId}` : '';
      const [chkRes, canRes] = await Promise.all([
        authFetch(`/api/recruitment/checklists${q}`),
        authFetch('/api/recruitment/candidates'),
      ]);

      if (chkRes.ok) setChecklists(await chkRes.json());
      if (canRes.ok) setCandidates(await canRes.json());
    } catch (e: any) {
      setError(e.message || 'Error loading verification checklists');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCandidateId]);

  const handleVerifyCheck = async () => {
    if (!selectedCheckForVerify) return;
    try {
      setIsSubmitting(true);
      const res = await authFetch(`/api/recruitment/checklists/${selectedCheckForVerify.id}/verify`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationStatus: verifyStatus,
          overrideReason: verifyStatus === 'OVERRIDDEN' ? overrideReason : null,
          remarks: remarks || `Verification recorded as ${verifyStatus}`,
        }),
      });

      if (res.ok) {
        setSelectedCheckForVerify(null);
        setOverrideReason('');
        setRemarks('');
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update verification status');
      }
    } catch (e: any) {
      alert(e.message || 'Error updating verification');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConvertToEmployee = async (cand: Candidate) => {
    if (!confirm(`Are you ready to execute candidate-to-employee conversion for ${cand.fullName}? This will automatically generate a new controlled Employee ID and initialize organizational assignments.`)) {
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await authFetch(`/api/recruitment/candidates/${cand.id}/convert-to-employee`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (res.ok) {
        const result = await res.json();
        setConvertedResult(result);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to convert candidate to employee');
      }
    } catch (e: any) {
      alert(e.message || 'Error executing employee conversion');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredChecklists = checklists.filter((chk) => {
    if (activeTab === 'medical') {
      return chk.checkType.toLowerCase().includes('medical');
    }
    return true;
  });

  const getStatusBadge = (status: VerificationStatus) => {
    switch (status) {
      case 'VERIFIED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300"><CheckCircle className="w-3 h-3" /> Verified</span>;
      case 'OVERRIDDEN':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300"><Clock className="w-3 h-3" /> Overridden</span>;
      case 'REJECTED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 border border-red-300"><XCircle className="w-3 h-3" /> Rejected</span>;
      case 'NOT_REQUIRED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">Not Required</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-300">Pending</span>;
    }
  };

  // Candidates eligible for conversion (in offer/pre-employment stages or available)
  const eligibleCandidates = candidates.filter((c) => c.candidateStatus !== 'HIRED');

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <span>Pre-Employment Verification & Onboarding Conversion</span>
          </h3>
          <p className="text-xs text-slate-500">
            Verify CNIC, degrees, prior work certificates, background clearance, and medical fitness before executing one-click employee onboarding.
          </p>
        </div>

        {/* View Switcher */}
        <div className="flex items-center gap-2">
          <div className="bg-slate-100 p-0.5 rounded-lg border border-slate-200 flex items-center">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'all'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>All Checks</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('medical')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'medical'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <HeartPulse className="w-3.5 h-3.5 text-rose-500" />
              <span>Medical Fitness Checks</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* SUCCESS CONVERSION BANNER */}
      {convertedResult && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 space-y-2">
          <div className="flex items-center gap-2 font-bold text-sm">
            <CheckCircle className="w-5 h-5 text-emerald-600" />
            <span>Employee Master Onboarding Conversion Succeeded!</span>
          </div>
          <p className="text-xs">
            {convertedResult.message}
          </p>
          {convertedResult.vacancyClosed && convertedResult.remainingPendingApplications > 0 && (
            <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              Note: {convertedResult.remainingPendingApplications} other application{convertedResult.remainingPendingApplications === 1 ? ' is' : 's are'} still in the pipeline for {convertedResult.vacancyCode}. You can review or close them from Position Vacancy Management.
            </p>
          )}
          <div className="p-3 bg-white rounded-lg border border-emerald-200 flex items-center justify-between text-xs">
            <div>
              <span className="font-bold text-slate-900">{convertedResult.employee?.fullName}</span>
              <span className="font-mono text-indigo-700 font-bold ml-2">({convertedResult.employee?.employeeId})</span>
            </div>
            <button
              type="button"
              onClick={() => {
                const empId = convertedResult.employee?.id;
                setConvertedResult(null);
                if (onNavigateToEmployeeProfile && empId) onNavigateToEmployeeProfile(empId);
              }}
              className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1"
            >
              <span>View Employee Dossier</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* FILTER BAR & CONVERSION SHORTCUTS */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1">
          <span className="text-xs font-semibold text-slate-700">Filter Candidate:</span>
          <select
            value={selectedCandidateId}
            onChange={(e) => setSelectedCandidateId(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Candidates in Pre-Employment</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.candidateNumber} - {c.fullName} ({c.candidateStatus})
              </option>
            ))}
          </select>
        </div>

        {/* Quick Conversion Action */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (eligibleCandidates.length > 0) {
                setConvertingCandidate(eligibleCandidates[0]);
              }
            }}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>One-Click Employee Conversion</span>
          </button>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Candidate</th>
                <th className="py-3 px-4">Verification Check Item</th>
                <th className="py-3 px-4 text-center">Type</th>
                <th className="py-3 px-4 text-center">Mandatory</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4">Verified By</th>
                <th className="py-3 px-4">Remarks / Override</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading verification records...
                  </td>
                </tr>
              ) : filteredChecklists.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No verification checklist items found for current selection.
                  </td>
                </tr>
              ) : (
                filteredChecklists.map((chk) => (
                  <tr key={chk.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {chk.candidateName || 'Candidate'}
                    </td>
                    <td className="py-3 px-4 text-slate-800 font-medium">
                      {chk.itemName}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                        {chk.checkType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-slate-700">
                      {chk.isMandatory ? 'Yes' : 'No'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {getStatusBadge(chk.verificationStatus)}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {chk.verifiedByName || '-'}
                    </td>
                    <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                      {chk.overrideReason ? `Override: ${chk.overrideReason}` : chk.remarks || '-'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCheckForVerify(chk);
                          setVerifyStatus(chk.verificationStatus);
                        }}
                        className="px-2.5 py-1 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded border border-indigo-200 transition-colors"
                      >
                        Verify / Override
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* VERIFY / OVERRIDE MODAL */}
      <Modal
        isOpen={!!selectedCheckForVerify}
        onClose={() => setSelectedCheckForVerify(null)}
        title={`Verification Clearance: ${selectedCheckForVerify?.itemName}`}
      >
        {selectedCheckForVerify && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Candidate:</span>
                <span className="font-semibold text-slate-900">{selectedCheckForVerify.candidateName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Item:</span>
                <span className="font-semibold text-slate-900">{selectedCheckForVerify.itemName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Check Category:</span>
                <span className="font-mono text-slate-800">{selectedCheckForVerify.checkType}</span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Clearance Decision *</label>
              <select
                value={verifyStatus}
                onChange={(e) => setVerifyStatus(e.target.value as VerificationStatus)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs font-semibold"
              >
                <option value="VERIFIED">VERIFIED - Certificate / Document Authenticated</option>
                <option value="OVERRIDDEN">OVERRIDDEN - HR Management Special Clearance</option>
                <option value="REJECTED">REJECTED - Discrepancy Found / Failed Check</option>
                <option value="NOT_REQUIRED">NOT_REQUIRED - Waived as per Policy</option>
              </select>
            </div>

            {verifyStatus === 'OVERRIDDEN' && (
              <div>
                <label className="block font-semibold text-amber-800 mb-1">Special Override Reason *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="State the formal business reason or exceptional approval..."
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  className="w-full border border-amber-200 rounded-lg p-2 bg-amber-50/50 focus:bg-white text-xs"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Verification Remarks / Reference Number</label>
              <textarea
                rows={2}
                placeholder="Doctor name, hospital lab reference, issuing university verification code..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedCheckForVerify(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleVerifyCheck}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Recording...' : 'Save Clearance'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* CONVERT CANDIDATE MODAL */}
      <Modal
        isOpen={!!convertingCandidate}
        onClose={() => setConvertingCandidate(null)}
        title="Execute Employee Onboarding Conversion"
        maxWidth="xl"
      >
        {convertingCandidate && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 text-emerald-900 leading-relaxed">
              <strong>Final Conversion Step:</strong> This action transforms the candidate into an active permanent/probationary employee inside the <strong>Employee Master</strong>.
              <ul className="list-disc ml-4 mt-1.5 space-y-0.5 text-[11px]">
                <li>Assigns next controlled sequential Employee ID (EMP-XXXX).</li>
                <li>Transfers candidate personal, contact, and identity details.</li>
                <li>Creates active organizational assignment record.</li>
                <li>Marks candidate record as permanently HIRED.</li>
              </ul>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Candidate Name:</span>
                <span className="font-bold text-slate-900">{convertingCandidate.fullName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Candidate ID:</span>
                <span className="font-mono text-indigo-700 font-bold">{convertingCandidate.candidateNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Email & Mobile:</span>
                <span className="text-slate-800">{convertingCandidate.email} • {convertingCandidate.mobile}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Designation Target:</span>
                <span className="text-slate-800 font-semibold">{convertingCandidate.currentDesignation || 'Hired Role'}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConvertingCandidate(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  const cand = convertingCandidate;
                  setConvertingCandidate(null);
                  handleConvertToEmployee(cand);
                }}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50 flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Confirm & Generate Employee ID</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
