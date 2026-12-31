import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { CandidateSelection, CandidateApplication } from '../../types/recruitment.ts';
import {
  UserCheck,
  Plus,
  Search,
  CheckCircle,
  XCircle,
  Clock,
  Briefcase,
  AlertCircle,
  ArrowRight,
  Building2,
  DollarSign,
  Calendar,
  Check,
  X,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';

interface Props {
  initialApplicationId?: string;
  onNavigateToOffers?: (applicationId?: string) => void;
}

export const SelectionApprovalView: React.FC<Props> = ({
  initialApplicationId,
  onNavigateToOffers,
}) => {
  const { authFetch } = useAuth();

  const [selections, setSelections] = useState<CandidateSelection[]>([]);
  const [applications, setApplications] = useState<CandidateApplication[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [employmentTypes, setEmploymentTypes] = useState<any[]>([]);
  const [employeeCategories, setEmployeeCategories] = useState<any[]>([]);
  const [internalEmployees, setInternalEmployees] = useState<any[]>([]);
  const [costCentres, setCostCentres] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [isProposeModalOpen, setIsProposeModalOpen] = useState(false);
  const [selectedSelectionForReview, setSelectedSelectionForReview] = useState<CandidateSelection | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [reviewComments, setReviewComments] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Proposal form state
  const [proposalData, setProposalData] = useState({
    applicationId: initialApplicationId || '',
    recommendedDesignationId: '',
    recommendedGradeId: '',
    proposedSalary: '',
    employmentTypeId: '',
    employeeCategoryId: '',
    proposedJoiningDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
    reportingManagerEmployeeId: '',
    costCentreId: '',
    selectionRemarks: '',
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [selRes, appRes, desRes, grdRes, etRes, catRes, empRes, ccRes] = await Promise.all([
        authFetch('/api/recruitment/selections'),
        authFetch('/api/recruitment/applications'),
        authFetch('/api/designations'),
        authFetch('/api/grades'),
        authFetch('/api/employment-types'),
        authFetch('/api/employee-categories'),
        authFetch('/api/employees'),
        authFetch('/api/cost-centres'),
      ]);

      if (selRes.ok) {
        const d = await selRes.json();
        setSelections(Array.isArray(d) ? d : d.selections || []);
      }
      if (appRes.ok) {
        const d = await appRes.json();
        setApplications(Array.isArray(d) ? d : d.applications || []);
      }
      if (desRes.ok) {
        const d = await desRes.json();
        setDesignations(Array.isArray(d) ? d : []);
      }
      if (grdRes.ok) {
        const d = await grdRes.json();
        setGrades(Array.isArray(d) ? d : []);
      }
      if (etRes.ok) {
        const d = await etRes.json();
        setEmploymentTypes(Array.isArray(d) ? d : []);
      }
      if (catRes.ok) {
        const d = await catRes.json();
        setEmployeeCategories(Array.isArray(d) ? d : []);
      }
      if (empRes.ok) {
        const empData = await empRes.json();
        setInternalEmployees(Array.isArray(empData) ? empData : empData.employees || empData.data || []);
      }
      if (ccRes.ok) {
        const d = await ccRes.json();
        setCostCentres(Array.isArray(d) ? d : []);
      }
    } catch (e: any) {
      setError(e.message || 'Error loading selections');
      setSelections([]);
      setApplications([]);
      setInternalEmployees([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleProposeSelection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proposalData.applicationId || !proposalData.recommendedDesignationId || !proposalData.recommendedGradeId || !proposalData.proposedSalary) {
      alert('Please fill mandatory proposal details');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/selections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(proposalData),
      });

      if (res.ok) {
        setIsProposeModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit selection proposal');
      }
    } catch (e: any) {
      alert(e.message || 'Error submitting selection');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReviewSelection = async () => {
    if (!selectedSelectionForReview) return;
    try {
      setIsSubmitting(true);
      const res = await authFetch(`/api/recruitment/selections/${selectedSelectionForReview.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: reviewAction,
          comments: reviewComments || (reviewAction === 'APPROVED' ? 'Approved for hiring' : 'Rejected'),
        }),
      });

      if (res.ok) {
        setSelectedSelectionForReview(null);
        setReviewComments('');
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to process selection approval');
      }
    } catch (e: any) {
      alert(e.message || 'Error processing approval');
    } finally {
      setIsSubmitting(false);
    }
  };

  const safeSelections = Array.isArray(selections) ? selections : [];
  const safeEmployees = Array.isArray(internalEmployees) ? internalEmployees : [];
  const safeApplications = Array.isArray(applications) ? applications : [];

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-indigo-600" />
            <span>Selection & Hiring Approvals</span>
          </h3>
          <p className="text-xs text-slate-500">
            Formal hiring decision proposals including grade, proposed salary package, manager assignment, and management sign-off.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (safeApplications.length > 0) {
              setProposalData((prev) => ({ ...prev, applicationId: safeApplications[0].id }));
            }
            setIsProposeModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Propose Candidate Selection</span>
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
                <th className="py-3 px-4">Candidate</th>
                <th className="py-3 px-4">Vacancy</th>
                <th className="py-3 px-4">Proposed Designation & Grade</th>
                <th className="py-3 px-4">Proposed Salary</th>
                <th className="py-3 px-4">Proposed Joining</th>
                <th className="py-3 px-4">Reporting Manager</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading selection records...
                  </td>
                </tr>
              ) : safeSelections.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No candidate selection proposals recorded yet.
                  </td>
                </tr>
              ) : (
                safeSelections.map((sel) => (
                  <tr key={sel.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {sel.candidateName || 'Candidate'}
                    </td>
                    <td className="py-3 px-4 text-slate-800">
                      {sel.vacancyTitle || 'Vacancy'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{sel.recommendedDesignationName}</div>
                      <div className="text-[11px] text-slate-500">{sel.recommendedGradeName}</div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      PKR {Number(sel.proposedSalary).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {sel.proposedJoiningDate}
                    </td>
                    <td className="py-3 px-4 text-slate-800">
                      {sel.reportingManagerName || 'Reporting Manager'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        sel.selectionStatus === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : sel.selectionStatus === 'REJECTED'
                          ? 'bg-red-100 text-red-800 border border-red-300'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}>
                        {sel.selectionStatus?.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {sel.selectionStatus === 'PENDING_APPROVAL' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSelectionForReview(sel);
                              setReviewAction('APPROVED');
                            }}
                            className="px-2.5 py-1 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded border border-emerald-200 transition-colors"
                          >
                            Approve/Reject
                          </button>
                        )}

                        {sel.selectionStatus === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => onNavigateToOffers && onNavigateToOffers(sel.applicationId)}
                            className="px-2.5 py-1 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded border border-indigo-200 transition-colors flex items-center gap-1"
                          >
                            <span>Issue Offer</span>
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

      {/* PROPOSAL MODAL */}
      <Modal
        isOpen={isProposeModalOpen}
        onClose={() => setIsProposeModalOpen(false)}
        title="Propose Candidate Selection & Terms"
        maxWidth="2xl"
      >
        <form onSubmit={handleProposeSelection} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Selected Application *</label>
            <select
              required
              value={proposalData.applicationId}
              onChange={(e) => setProposalData({ ...proposalData, applicationId: e.target.value })}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Recommended Designation *</label>
              <select
                required
                value={proposalData.recommendedDesignationId}
                onChange={(e) => setProposalData({ ...proposalData, recommendedDesignationId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Designation</option>
                {designations.map((d) => (
                  <option key={d.id} value={d.id}>{d.designationName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Recommended Grade *</label>
              <select
                required
                value={proposalData.recommendedGradeId}
                onChange={(e) => setProposalData({ ...proposalData, recommendedGradeId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Grade</option>
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>{g.gradeName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Proposed Gross Salary (PKR) *</label>
              <input
                type="number"
                required
                placeholder="e.g. 150000"
                value={proposalData.proposedSalary}
                onChange={(e) => setProposalData({ ...proposalData, proposedSalary: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Proposed Joining Date *</label>
              <input
                type="date"
                required
                value={proposalData.proposedJoiningDate}
                onChange={(e) => setProposalData({ ...proposalData, proposedJoiningDate: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Employment Type</label>
              <select
                value={proposalData.employmentTypeId}
                onChange={(e) => setProposalData({ ...proposalData, employmentTypeId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Employment Type</option>
                {employmentTypes.map((et) => (
                  <option key={et.id} value={et.id}>{et.typeName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Employee Category</label>
              <select
                value={proposalData.employeeCategoryId}
                onChange={(e) => setProposalData({ ...proposalData, employeeCategoryId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Employee Category</option>
                {employeeCategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.categoryName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Reporting Line Manager</label>
              <EmployeeSearchSelect
                employees={safeEmployees}
                value={proposalData.reportingManagerEmployeeId}
                onChange={(val) => setProposalData({ ...proposalData, reportingManagerEmployeeId: val })}
                placeholder="Search manager by ID or name..."
                emptyLabel="Select Manager (Employees Master)"
                allowClear
                size="sm"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Cost Centre</label>
              <select
                value={proposalData.costCentreId}
                onChange={(e) => setProposalData({ ...proposalData, costCentreId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Cost Centre</option>
                {costCentres.map((cc) => (
                  <option key={cc.id} value={cc.id}>{cc.costCentreName || cc.centreName}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Hiring Proposal Justification</label>
            <textarea
              rows={2}
              placeholder="State rationale for candidate selection..."
              value={proposalData.selectionRemarks}
              onChange={(e) => setProposalData({ ...proposalData, selectionRemarks: e.target.value })}
              className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsProposeModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Submitting...' : 'Submit Selection Proposal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* REVIEW / APPROVE MODAL */}
      <Modal
        isOpen={!!selectedSelectionForReview}
        onClose={() => setSelectedSelectionForReview(null)}
        title={`Review Selection Decision: ${selectedSelectionForReview?.candidateName}`}
      >
        {selectedSelectionForReview && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Candidate:</span>
                <span className="font-semibold text-slate-900">{selectedSelectionForReview.candidateName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Designation & Grade:</span>
                <span className="font-semibold text-slate-900">
                  {selectedSelectionForReview.recommendedDesignationName} ({selectedSelectionForReview.recommendedGradeName})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Proposed Salary:</span>
                <span className="font-mono font-bold text-indigo-700">
                  PKR {Number(selectedSelectionForReview.proposedSalary).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Joining Date:</span>
                <span className="font-mono text-slate-900">{selectedSelectionForReview.proposedJoiningDate}</span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">Sign-off Decision</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReviewAction('APPROVED')}
                  className={`p-2.5 rounded-lg border flex items-center justify-center gap-2 font-semibold transition-colors ${
                    reviewAction === 'APPROVED'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-700 ring-1 ring-emerald-500'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>Approve Selection</span>
                </button>

                <button
                  type="button"
                  onClick={() => setReviewAction('REJECTED')}
                  className={`p-2.5 rounded-lg border flex items-center justify-center gap-2 font-semibold transition-colors ${
                    reviewAction === 'REJECTED'
                      ? 'bg-red-50 border-red-500 text-red-700 ring-1 ring-red-500'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <X className="w-4 h-4 text-red-600" />
                  <span>Reject Selection</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Review Comments</label>
              <textarea
                rows={2}
                placeholder="Approval rationale or rejection feedback..."
                value={reviewComments}
                onChange={(e) => setReviewComments(e.target.value)}
                className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedSelectionForReview(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleReviewSelection}
                className={`px-5 py-2 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50 ${
                  reviewAction === 'APPROVED' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {isSubmitting ? 'Processing...' : `Confirm ${reviewAction === 'APPROVED' ? 'Approval' : 'Rejection'}`}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
