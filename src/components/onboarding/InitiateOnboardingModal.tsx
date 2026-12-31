import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import {
  UserPlus,
  Calendar,
  Briefcase,
  Building2,
  CheckCircle,
  AlertCircle,
  Layers,
  FileText,
  Clock,
  UserCheck,
} from 'lucide-react';

interface EligibleCandidate {
  candidateId: string;
  applicationId: string;
  offerId: string;
  offerNumber: string;
  offerStatus: string;
  joiningDate: string;
  baseSalary: string;
  grossSalary: string;
  candidateName: string;
  candidateNumber: string;
  email: string;
  mobile: string;
  vacancyId: string;
  vacancyTitle: string;
  positionId: string;
  positionTitle: string;
  designationId: string;
  designationName: string;
  departmentId: string;
  departmentName: string;
  locationId: string;
  locationName: string;
  companyId: string;
  companyName: string;
}

interface InitiateOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const InitiateOnboardingModal: React.FC<InitiateOnboardingModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [eligibleList, setEligibleList] = useState<EligibleCandidate[]>([]);
  const [selectedEligible, setSelectedEligible] = useState<EligibleCandidate | null>(null);
  const [expectedJoiningDate, setExpectedJoiningDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Aux masters for overrides
  const [shifts, setShifts] = useState<any[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [managers, setManagers] = useState<any[]>([]);
  const [selectedManagerId, setSelectedManagerId] = useState('');

  useEffect(() => {
    if (isOpen) {
      fetchEligibleCandidates();
      fetchAuxMasters();
    } else {
      setSelectedEligible(null);
      setError(null);
      setRemarks('');
    }
  }, [isOpen]);

  const fetchEligibleCandidates = async () => {
    setFetching(true);
    setError(null);
    try {
      const res = await authFetch('/api/onboarding/eligible-candidates');
      if (res.ok) {
        const data = await res.json();
        setEligibleList(data);
        if (data.length > 0) {
          selectCandidate(data[0]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch eligible candidates:', err);
      setError('Failed to load eligible candidates from Recruitment.');
    } finally {
      setFetching(false);
    }
  };

  const fetchAuxMasters = async () => {
    try {
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const empQ = activeCompany ? `?companyId=${activeCompany.id}&format=array` : '?format=array';
      const [sRes, mRes] = await Promise.all([
        authFetch(`/api/shifts${q}`),
        authFetch(`/api/employees${empQ}`),
      ]);
      if (sRes.ok) {
        const sData = await sRes.json();
        setShifts(Array.isArray(sData) ? sData : sData?.shifts || []);
      }
      if (mRes.ok) {
        const mData = await mRes.json();
        setManagers(Array.isArray(mData) ? mData : mData?.employees || mData?.data || []);
      }
    } catch (err) {
      console.error('Failed to load auxiliary masters:', err);
    }
  };

  const selectCandidate = (cand: EligibleCandidate) => {
    setSelectedEligible(cand);
    setExpectedJoiningDate(cand.joiningDate || new Date().toISOString().split('T')[0]);
  };

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEligible) {
      setError('Please select an eligible candidate with an accepted offer.');
      return;
    }
    if (!expectedJoiningDate) {
      setError('Expected joining date is required.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await authFetch('/api/onboarding/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateId: selectedEligible.candidateId,
          applicationId: selectedEligible.applicationId,
          offerId: selectedEligible.offerId,
          vacancyId: selectedEligible.vacancyId,
          companyId: selectedEligible.companyId,
          locationId: selectedEligible.locationId,
          departmentId: selectedEligible.departmentId,
          positionId: selectedEligible.positionId,
          designationId: selectedEligible.designationId,
          shiftId: selectedShiftId || null,
          reportingManagerEmployeeId: selectedManagerId || null,
          expectedJoiningDate,
          remarks,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to initiate onboarding record');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'An error occurred while creating the onboarding record.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Initiate Employee Onboarding" maxWidth="3xl">
      <form onSubmit={handleInitiate} className="space-y-5">
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
        )}

        {/* Recruitment Integration Banner */}
        <div className="bg-linear-to-r from-indigo-50 to-emerald-50 border border-indigo-100 rounded-xl p-4 flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-slate-900 block text-sm">
              Recruitment → Onboarding Pipeline
            </span>
            Selecting an accepted offer transitions the candidate into formal Onboarding. The system
            automatically generates initial onboarding tasks, required document checklists, and
            compliance milestones without creating a duplicate record.
          </div>
        </div>

        {fetching ? (
          <div className="py-12 text-center text-slate-400 text-sm">
            Scanning candidate master & accepted offers...
          </div>
        ) : eligibleList.length === 0 ? (
          <div className="py-8 text-center bg-slate-50 border border-slate-200 rounded-xl">
            <UserPlus className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">No Pending Accepted Offers Found</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              All candidates with accepted offers have already been initiated into Onboarding, or no
              offers currently have 'ACCEPTED' or 'APPROVED' status.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Select Candidate from Accepted Offers ({eligibleList.length} Available) *
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-48 overflow-y-auto p-1 border border-slate-200 rounded-lg">
                {eligibleList.map(cand => {
                  const isSelected = selectedEligible?.offerId === cand.offerId;
                  return (
                    <div
                      key={cand.offerId}
                      onClick={() => selectCandidate(cand)}
                      className={`p-3 rounded-lg border text-left cursor-pointer transition-all ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-500'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-slate-900">{cand.candidateName}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {cand.candidateNumber}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">{cand.designationName || cand.positionTitle}</div>
                      <div className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                        <span>Offer: {cand.offerNumber}</span>
                        <span className="text-emerald-700 font-semibold">{cand.offerStatus}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {selectedEligible && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Target Organizational Allocation (From Recruitment Master)
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs text-slate-600">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Position Title</span>
                    <span className="font-semibold text-slate-800">{selectedEligible.positionTitle || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Department</span>
                    <span className="font-semibold text-slate-800">{selectedEligible.departmentName || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Location / Branch</span>
                    <span className="font-semibold text-slate-800">{selectedEligible.locationName || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Offered Gross Salary</span>
                    <span className="font-semibold text-emerald-700">
                      PKR {Number(selectedEligible.grossSalary || 0).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Email Address</span>
                    <span className="font-medium text-slate-800">{selectedEligible.email}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Mobile Number</span>
                    <span className="font-medium text-slate-800">{selectedEligible.mobile}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Expected Joining Date *
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="date"
                    value={expectedJoiningDate}
                    onChange={e => setExpectedJoiningDate(e.target.value)}
                    required
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Shift Allocation (Initial)
                </label>
                <select
                  value={selectedShiftId}
                  onChange={e => setSelectedShiftId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- General Day Shift (Default) --</option>
                  {shifts.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.shiftName} ({s.startTime} - {s.endTime})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reporting Manager (Initial)
                </label>
                <EmployeeSearchSelect
                  employees={managers}
                  value={selectedManagerId}
                  onChange={(val) => setSelectedManagerId(val)}
                  placeholder="Search manager by ID or name..."
                  emptyLabel="-- Select Reporting Manager --"
                  allowClear
                  size="sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Onboarding Initiation Remarks
              </label>
              <textarea
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
                rows={2}
                placeholder="Special joining instructions, orientation schedule, or equipment requirements..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || !selectedEligible}
            className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50 transition-colors shadow-xs"
          >
            {loading ? 'Initiating Onboarding...' : 'Start Onboarding Record'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
