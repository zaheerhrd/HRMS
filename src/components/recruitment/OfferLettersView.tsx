import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { CandidateOffer, OfferStatus, CandidateApplication } from '../../types/recruitment.ts';
import {
  FileText,
  Plus,
  Search,
  CheckCircle,
  XCircle,
  Clock,
  Printer,
  Eye,
  AlertCircle,
  ArrowRight,
  DollarSign,
  Calendar,
  Send,
  Check,
  X,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  buildGenerateOfferPayload,
  validateGenerateOfferInput,
  type OfferFormState,
} from '../../utils/offerLetterHelper.ts';

interface Props {
  initialApplicationId?: string;
  onNavigateToPreEmployment?: (candidateId?: string) => void;
}

export const OfferLettersView: React.FC<Props> = ({
  initialApplicationId,
  onNavigateToPreEmployment,
}) => {
  const { authFetch } = useAuth();

  const [offers, setOffers] = useState<CandidateOffer[]>([]);
  const [applications, setApplications] = useState<CandidateApplication[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [selectedOfferForPreview, setSelectedOfferForPreview] = useState<CandidateOffer | null>(null);
  const [selectedOfferForDecision, setSelectedOfferForDecision] = useState<CandidateOffer | null>(null);
  const [decisionType, setDecisionType] = useState<'ACCEPTED' | 'REJECTED'>('ACCEPTED');
  const [decisionNotes, setDecisionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [offerError, setOfferError] = useState<string | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  // Offer form state
  const [formData, setFormData] = useState<OfferFormState>({
    applicationId: initialApplicationId || '',
    positionId: '',
    designationId: '',
    gradeId: '',
    baseSalary: 120000,
    houseRentAllowance: 45000,
    utilityAllowance: 10000,
    conveyanceAllowance: 15000,
    grossSalary: 190000,
    benefitsSummary: 'Comprehensive Medical OPD/IPD for family, Group Life Insurance, EOBI, Contributory Provident Fund (8.33%), 30 Days Annual Paid Leave.',
    joiningDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
    expiryDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [offRes, appRes, desRes, grdRes, posRes] = await Promise.all([
        authFetch('/api/recruitment/offers'),
        authFetch('/api/recruitment/applications'),
        authFetch('/api/designations'),
        authFetch('/api/grades'),
        authFetch('/api/positions'),
      ]);

      if (offRes.ok) {
        const offData = await offRes.json();
        setOffers(Array.isArray(offData) ? offData : []);
      } else {
        const err = await offRes.json().catch(() => ({}));
        setError(err.error || 'Failed to load offer letters');
      }
      if (appRes.ok) {
        const appData = await appRes.json();
        setApplications(Array.isArray(appData) ? appData : appData.applications || []);
      }
      if (desRes.ok) {
        const desData = await desRes.json();
        setDesignations(Array.isArray(desData) ? desData : []);
      }
      if (grdRes.ok) {
        const grdData = await grdRes.json();
        setGrades(Array.isArray(grdData) ? grdData : []);
      }
      if (posRes.ok) {
        const posData = await posRes.json();
        setPositions(Array.isArray(posData) ? posData : []);
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching offers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (!isGenerateModalOpen) return;
    setFormData((prev) => {
      const nextAppId = prev.applicationId || applications[0]?.id || '';
      const nextPosId = prev.positionId || positions[0]?.id || '';
      const matchedPos = positions.find((p) => p.id === nextPosId);
      const nextDesigId = prev.designationId || matchedPos?.designationId || designations[0]?.id || '';
      const nextGradeId = prev.gradeId || matchedPos?.gradeId || grades[0]?.id || '';
      if (
        nextAppId === prev.applicationId &&
        nextPosId === prev.positionId &&
        nextDesigId === prev.designationId &&
        nextGradeId === prev.gradeId
      ) {
        return prev;
      }
      return {
        ...prev,
        applicationId: nextAppId,
        positionId: nextPosId,
        designationId: nextDesigId,
        gradeId: nextGradeId,
      };
    });
  }, [isGenerateModalOpen, applications, positions, designations, grades]);

  const handleGenerateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setOfferError(null);

    const payload = buildGenerateOfferPayload(formData, applications);
    const validationError = validateGenerateOfferInput(payload);
    if (validationError) {
      setOfferError(validationError);
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsGenerateModalOpen(false);
        setOfferError(null);
        fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        setOfferError(err.error || 'Failed to issue offer letter');
      }
    } catch (e: any) {
      setOfferError(e.message || 'Error issuing offer letter');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecordCandidateDecision = async () => {
    if (!selectedOfferForDecision) return;
    setDecisionError(null);
    try {
      setIsSubmitting(true);
      const res = await authFetch(`/api/recruitment/offers/${selectedOfferForDecision.id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: decisionType,
          notes: decisionNotes || `Candidate formally marked offer as ${decisionType}`,
        }),
      });

      if (res.ok) {
        setSelectedOfferForDecision(null);
        setDecisionNotes('');
        setDecisionError(null);
        fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        setDecisionError(err.error || 'Failed to record candidate decision');
      }
    } catch (e: any) {
      setDecisionError(e.message || 'Error recording decision');
    } finally {
      setIsSubmitting(false);
    }
  };

  const calculateGross = (base: number, hra: number, util: number, conv: number) => {
    const gross = Number(base) + Number(hra) + Number(util) + Number(conv);
    setFormData((prev) => ({
      ...prev,
      baseSalary: base,
      houseRentAllowance: hra,
      utilityAllowance: util,
      conveyanceAllowance: conv,
      grossSalary: gross,
    }));
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600" />
            <span>Offer Letters & Compensation Packages</span>
          </h3>
          <p className="text-xs text-slate-500">
            Formal employment offers, salary allowance breakdown, benefits summary, and candidate acceptance tracking.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setOfferError(null);
            const firstPos = positions[0];
            setFormData((prev) => ({
              ...prev,
              applicationId: prev.applicationId || applications[0]?.id || '',
              positionId: prev.positionId || firstPos?.id || '',
              designationId: prev.designationId || firstPos?.designationId || designations[0]?.id || '',
              gradeId: prev.gradeId || firstPos?.gradeId || grades[0]?.id || '',
            }));
            setIsGenerateModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Generate Offer Letter</span>
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Offer ID</th>
                <th className="py-3 px-4">Candidate Name</th>
                <th className="py-3 px-4">Designation & Grade</th>
                <th className="py-3 px-4">Base Salary</th>
                <th className="py-3 px-4">Gross Salary</th>
                <th className="py-3 px-4">Joining Date</th>
                <th className="py-3 px-4">Valid Until</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Loading offer letters...
                  </td>
                </tr>
              ) : offers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No offer letters generated yet.
                  </td>
                </tr>
              ) : (
                offers.map((off) => (
                  <tr key={off.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                      {off.offerNumber}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {off.candidateName || 'Candidate'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{off.designationName}</div>
                      <div className="text-[11px] text-slate-500">{off.gradeName}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      PKR {Number(off.baseSalary).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-700">
                      PKR {Number(off.grossSalary).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-900">
                      {formatDate(off.joiningDate)}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500">
                      {formatDate(off.expiryDate)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        off.offerStatus === 'ACCEPTED'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : off.offerStatus === 'REJECTED'
                          ? 'bg-red-100 text-red-800 border border-red-300'
                          : 'bg-indigo-100 text-indigo-800 border border-indigo-300'
                      }`}>
                        {off.offerStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedOfferForPreview(off)}
                          className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded transition-colors flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Letter</span>
                        </button>

                        {(off.offerStatus === 'ISSUED' || off.offerStatus === 'APPROVED' || off.offerStatus === 'DRAFT') && (
                          <button
                            type="button"
                            onClick={() => {
                              setDecisionError(null);
                              setSelectedOfferForDecision(off);
                              setDecisionType('ACCEPTED');
                            }}
                            className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded border border-emerald-200 transition-colors"
                          >
                            Candidate Decision
                          </button>
                        )}

                        {off.offerStatus === 'ACCEPTED' && (
                          <button
                            type="button"
                            onClick={() => onNavigateToPreEmployment && onNavigateToPreEmployment(off.candidateId)}
                            className="px-2 py-1 text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded border border-indigo-200 transition-colors flex items-center gap-1"
                          >
                            <span>Onboard</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* GENERATE OFFER MODAL */}
      <Modal
        isOpen={isGenerateModalOpen}
        onClose={() => {
          setOfferError(null);
          setIsGenerateModalOpen(false);
        }}
        title="Generate Formal Employment Offer"
        maxWidth="2xl"
      >
        <form onSubmit={handleGenerateOffer} className="space-y-4 text-xs">
          {offerError && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{offerError}</span>
            </div>
          )}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Target Application *</label>
            <select
              required
              value={formData.applicationId}
              onChange={(e) => setFormData({ ...formData, applicationId: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
            >
              <option value="">Select Candidate Application</option>
              {applications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.candidateName} - {app.applicationNumber} ({app.vacancyTitle})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Position *</label>
              <select
                required
                value={formData.positionId}
                onChange={(e) => {
                  const posId = e.target.value;
                  const matchedPos = positions.find((p) => p.id === posId);
                  setFormData((prev) => ({
                    ...prev,
                    positionId: posId,
                    designationId: matchedPos?.designationId || prev.designationId,
                    gradeId: matchedPos?.gradeId || prev.gradeId,
                  }));
                }}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Position</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>{p.positionTitle}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
              <select
                required
                value={formData.designationId}
                onChange={(e) => setFormData({ ...formData, designationId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Designation</option>
                {designations.map((d) => (
                  <option key={d.id} value={d.id}>{d.designationName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Grade *</label>
              <select
                required
                value={formData.gradeId}
                onChange={(e) => setFormData({ ...formData, gradeId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Grade</option>
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>{g.gradeName}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Salary Breakdown */}
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
            <span className="font-bold text-slate-800 block">Monthly Compensation Breakdown (PKR)</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-slate-600 mb-0.5">Basic Salary</label>
                <input
                  type="number"
                  value={formData.baseSalary}
                  onChange={(e) => calculateGross(Number(e.target.value), formData.houseRentAllowance, formData.utilityAllowance, formData.conveyanceAllowance)}
                  className="w-full border border-slate-200 rounded px-2 py-1 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-0.5">House Rent (HRA)</label>
                <input
                  type="number"
                  value={formData.houseRentAllowance}
                  onChange={(e) => calculateGross(formData.baseSalary, Number(e.target.value), formData.utilityAllowance, formData.conveyanceAllowance)}
                  className="w-full border border-slate-200 rounded px-2 py-1 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-0.5">Utilities</label>
                <input
                  type="number"
                  value={formData.utilityAllowance}
                  onChange={(e) => calculateGross(formData.baseSalary, formData.houseRentAllowance, Number(e.target.value), formData.conveyanceAllowance)}
                  className="w-full border border-slate-200 rounded px-2 py-1 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-0.5">Conveyance</label>
                <input
                  type="number"
                  value={formData.conveyanceAllowance}
                  onChange={(e) => calculateGross(formData.baseSalary, formData.houseRentAllowance, formData.utilityAllowance, Number(e.target.value))}
                  className="w-full border border-slate-200 rounded px-2 py-1 bg-white font-mono"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-between items-center font-bold">
              <span className="text-slate-700">Calculated Gross Monthly Salary:</span>
              <span className="text-sm font-mono text-emerald-700">
                PKR {formData.grossSalary.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Expected Joining Date *</label>
              <input
                type="date"
                required
                value={formData.joiningDate}
                onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Offer Expiry Date *</label>
              <input
                type="date"
                required
                value={formData.expiryDate}
                onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Benefits & Perks Summary</label>
            <textarea
              rows={2}
              value={formData.benefitsSummary}
              onChange={(e) => setFormData({ ...formData, benefitsSummary: e.target.value })}
              className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsGenerateModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Issuing...' : 'Issue Offer Letter'}
            </button>
          </div>
        </form>
      </Modal>

      {/* CANDIDATE DECISION MODAL */}
      <Modal
        isOpen={!!selectedOfferForDecision}
        onClose={() => {
          setDecisionError(null);
          setSelectedOfferForDecision(null);
        }}
        title={`Record Candidate Response: ${selectedOfferForDecision?.offerNumber}`}
      >
        {selectedOfferForDecision && (
          <div className="space-y-4 text-xs">
            {decisionError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{decisionError}</span>
              </div>
            )}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Candidate:</span>
                <span className="font-semibold text-slate-900">{selectedOfferForDecision.candidateName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Gross Salary:</span>
                <span className="font-mono font-bold text-emerald-700">
                  PKR {Number(selectedOfferForDecision.grossSalary).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Agreed Joining Date:</span>
                <span className="font-mono text-slate-900">{formatDate(selectedOfferForDecision.joiningDate)}</span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">Candidate Response</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDecisionType('ACCEPTED')}
                  className={`p-2.5 rounded-lg border flex items-center justify-center gap-2 font-semibold transition-colors ${
                    decisionType === 'ACCEPTED'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-700 ring-1 ring-emerald-500'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>Offer Accepted</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDecisionType('REJECTED')}
                  className={`p-2.5 rounded-lg border flex items-center justify-center gap-2 font-semibold transition-colors ${
                    decisionType === 'REJECTED'
                      ? 'bg-red-50 border-red-500 text-red-700 ring-1 ring-red-500'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <X className="w-4 h-4 text-red-600" />
                  <span>Offer Declined</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Acceptance / Rejection Notes</label>
              <textarea
                rows={2}
                placeholder="Candidate notes or signed offer receipt confirmation..."
                value={decisionNotes}
                onChange={(e) => setDecisionNotes(e.target.value)}
                className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedOfferForDecision(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleRecordCandidateDecision}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Recording...' : 'Confirm Candidate Response'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* OFFER LETTER PREVIEW MODAL */}
      <Modal
        isOpen={!!selectedOfferForPreview}
        onClose={() => setSelectedOfferForPreview(null)}
        title={`Formal Employment Offer: ${selectedOfferForPreview?.offerNumber}`}
        maxWidth="3xl"
      >
        {selectedOfferForPreview && (
          <div className="space-y-4 text-xs">
            <div className="bg-slate-50 p-6 rounded-xl border border-slate-200 font-serif leading-relaxed text-slate-800 space-y-4 shadow-inner">
              <div className="text-center pb-3 border-b border-slate-300">
                <h3 className="text-lg font-bold tracking-tight text-slate-900 font-sans uppercase">
                  Letter of Employment Offer
                </h3>
                <span className="text-xs font-mono text-slate-500">Ref: {selectedOfferForPreview.offerNumber}</span>
              </div>

              <div className="flex justify-between font-sans text-xs">
                <div>
                  <span className="font-semibold block">To: {selectedOfferForPreview.candidateName}</span>
                  <span className="text-slate-500">Subject: Offer of Appointment</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Date: {selectedOfferForPreview.offerDate}</span>
                </div>
              </div>

              <p>
                We are pleased to offer you the position of <strong className="font-sans text-indigo-900">{selectedOfferForPreview.designationName}</strong> in grade <strong className="font-sans">{selectedOfferForPreview.gradeName}</strong>.
              </p>

              <div className="bg-white p-3 rounded-lg border border-slate-200 font-sans text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span>Gross Monthly Remuneration:</span>
                  <span className="font-mono font-bold text-slate-900">
                    PKR {Number(selectedOfferForPreview.grossSalary).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Basic Salary Component:</span>
                  <span className="font-mono">PKR {Number(selectedOfferForPreview.baseSalary).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Proposed Joining Date:</span>
                  <span className="font-mono text-slate-800">{formatDate(selectedOfferForPreview.joiningDate)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Offer Acceptance Deadline:</span>
                  <span className="font-mono text-red-600 font-semibold">{formatDate(selectedOfferForPreview.expiryDate)}</span>
                </div>
              </div>

              <div>
                <span className="font-bold font-sans block mb-1">Benefits & Entitlements:</span>
                <p className="font-sans text-xs text-slate-600">
                  {selectedOfferForPreview.benefitsSummary || 'Standard corporate benefits as per HR Policy.'}
                </p>
              </div>

              <p className="text-[11px] text-slate-500 italic pt-2">
                This offer is subject to satisfactory completion of pre-employment background verification and medical clearance.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedOfferForPreview(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
