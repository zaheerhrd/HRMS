import React, { useState, useEffect } from 'react';
import {
  Shield,
  Users,
  Target,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Award,
  X,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type {
  SuccessionCriticalPosition,
  SuccessionCandidate,
  ReadinessLevel,
  CriticalityLevel,
} from '../../types/movement.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const SuccessionPlanningView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [activeTab, setActiveTab] = useState<'positions' | 'pipeline'>('positions');
  const [criticalPositions, setCriticalPositions] = useState<SuccessionCriticalPosition[]>([]);
  const [candidates, setCandidates] = useState<SuccessionCandidate[]>([]);
  const [loading, setLoading] = useState(true);

  // Masters for modals
  const [positionsList, setPositionsList] = useState<any[]>([]);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);

  // Modals
  const [showPosModal, setShowPosModal] = useState(false);
  const [showCandModal, setShowCandModal] = useState(false);
  const [selectedCritPosId, setSelectedCritPosId] = useState<string>('');

  // Position Form
  const [posForm, setPosForm] = useState({
    positionId: '',
    departmentId: '',
    criticalityLevel: 'CRITICAL' as CriticalityLevel,
    businessImpact: 'SEVERE' as const,
    vacancyRisk: 'HIGH' as const,
    replacementDifficulty: 'HARD_TO_FILL' as const,
    requiredExperienceYears: 6,
    keyCompetencies: '',
    impactDescription: '',
  });

  // Candidate Form
  const [candForm, setCandForm] = useState({
    candidateEmployeeId: '',
    readinessLevel: 'READY_NOW' as ReadinessLevel,
    readinessTargetDate: '',
    strengths: '',
    competencyGaps: '',
    developmentPlan: '',
    emergencySuccessor: false,
    riskLevel: 'LOW' as const,
    hrRemarks: '',
  });

  const fetchData = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const [posRes, candRes] = await Promise.all([
        authFetch(`/api/movement/succession/critical-positions?companyId=${selectedCompanyId}`),
        authFetch(`/api/movement/succession/candidates?companyId=${selectedCompanyId}`),
      ]);

      if (posRes.ok) setCriticalPositions(await posRes.json());
      if (candRes.ok) setCandidates(await candRes.json());
    } catch (err) {
      console.error('Error fetching succession data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMasters = async () => {
    if (!selectedCompanyId) return;
    try {
      const [posRes, deptRes, empRes] = await Promise.all([
        authFetch(`/api/positions?companyId=${selectedCompanyId}`),
        authFetch(`/api/departments?companyId=${selectedCompanyId}`),
        authFetch(`/api/employees?companyId=${selectedCompanyId}&activeOnly=true`),
      ]);
      if (posRes.ok) setPositionsList(await posRes.json());
      if (deptRes.ok) setDepartmentsList(await deptRes.json());
      if (empRes.ok) {
        const eData = await empRes.json();
        const rawList = Array.isArray(eData) ? eData : eData.employees || [];
        setEmployeesList(rawList.filter((e: any) => !isEmployeeProfileLocked(e)));
      }
    } catch (err) {
      console.error('Error fetching masters for succession:', err);
    }
  };

  useEffect(() => {
    fetchData();
    fetchMasters();
  }, [selectedCompanyId]);

  const handleCreatePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId || !posForm.positionId) return;
    try {
      const res = await authFetch('/api/movement/succession/critical-positions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...posForm, companyId: selectedCompanyId }),
      });
      if (res.ok) {
        setShowPosModal(false);
        await fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCritPosId || !candForm.candidateEmployeeId) return;
    try {
      const res = await authFetch('/api/movement/succession/candidates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...candForm, criticalPositionId: selectedCritPosId }),
      });
      if (res.ok) {
        setShowCandModal(false);
        await fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const getReadinessBadge = (lvl: string) => {
    switch (lvl) {
      case 'READY_NOW':
        return <span className="px-2 py-0.5 text-[10px] font-extrabold bg-emerald-100 text-emerald-800 rounded">Ready Now</span>;
      case 'READY_1_YEAR':
        return <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800 rounded">Ready 1 Year</span>;
      case 'READY_2_YEARS':
        return <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded">Ready 2 Years</span>;
      default:
        return <span className="px-2 py-0.5 text-[10px] font-bold bg-purple-100 text-purple-800 rounded">Development Required</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Succession Planning & Leadership Pipeline</h2>
          <p className="text-xs text-slate-500">
            Identify critical organizational roles, assess successor bench strength, and monitor readiness
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowPosModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Critical Role</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('positions')}
          className={`pb-3 px-2 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === 'positions'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>Critical Positions Matrix ({criticalPositions.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('pipeline')}
          className={`pb-3 px-2 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === 'pipeline'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Successor Candidates Bench ({candidates.length})</span>
        </button>
      </div>

      {/* Tab 1: Critical Positions Matrix */}
      {activeTab === 'positions' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {criticalPositions.map((pos) => (
            <div
              key={pos.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs hover:border-purple-300 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between pb-3 border-b border-slate-100 mb-3">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">{pos.positionTitle}</h3>
                    <div className="text-[11px] text-slate-400 font-medium">
                      {pos.departmentName} • {pos.locationName}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase rounded bg-rose-100 text-rose-800">
                    {pos.criticalityLevel}
                  </span>
                </div>

                {/* Holder & Risk Snapshot */}
                <div className="space-y-2 text-xs mb-4">
                  <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl">
                    <span className="text-slate-500 font-medium text-[11px]">Current Position Holder:</span>
                    <span className="font-bold text-slate-800">{pos.currentHolderName}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2 border border-slate-100 rounded-lg">
                      <span className="text-slate-400 block text-[10px]">Vacancy Risk</span>
                      <span className="font-bold text-slate-700">{pos.vacancyRisk}</span>
                    </div>
                    <div className="p-2 border border-slate-100 rounded-lg">
                      <span className="text-slate-400 block text-[10px]">Replacement Difficulty</span>
                      <span className="font-bold text-slate-700">{formatStatusLabel(pos.replacementDifficulty)}</span>
                    </div>
                  </div>
                </div>

                {/* Successor Bench Summary */}
                <div className="flex items-center justify-between p-3 bg-purple-50/50 rounded-xl text-xs mb-3">
                  <div>
                    <span className="text-purple-800 font-bold block">
                      {pos.successorCount} Identified Successor{pos.successorCount === 1 ? '' : 's'}
                    </span>
                    <span className="text-[11px] text-purple-600 font-medium">
                      {pos.readyNowCount} Ready Now
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCritPosId(pos.id);
                      setShowCandModal(true);
                    }}
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-lg shadow-xs cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nominate</span>
                  </button>
                </div>
              </div>

              {pos.impactDescription && (
                <div className="text-[11px] text-slate-500 border-t border-slate-100 pt-2">
                  <strong>Impact:</strong> {pos.impactDescription}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Successor Bench */}
      {activeTab === 'pipeline' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          {candidates.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="font-bold">No successor candidates nominated yet</p>
              <p className="text-xs text-slate-400 mt-1">Select a critical position above and click Nominate.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">Candidate</th>
                    <th className="py-3 px-4">Target Critical Position</th>
                    <th className="py-3 px-4">Readiness Level</th>
                    <th className="py-3 px-4">Target Date</th>
                    <th className="py-3 px-4">Key Strengths</th>
                    <th className="py-3 px-4">Development Focus</th>
                    <th className="py-3 px-4">Emergency Standby</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {candidates.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{c.candidateName}</div>
                        <div className="text-[10px] text-slate-400">
                          {c.candidateDesignation} • {c.candidateDepartment}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-bold text-purple-900">{c.criticalPositionTitle}</td>
                      <td className="py-3 px-4">{getReadinessBadge(c.readinessLevel)}</td>
                      <td className="py-3 px-4 text-slate-600 font-medium">
                        {c.readinessTargetDate || 'Immediate'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-[200px] truncate" title={c.strengths || ''}>
                        {c.strengths || 'Evaluated on core skills'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-[200px] truncate" title={c.competencyGaps || ''}>
                        {c.competencyGaps || 'Continuous leadership development'}
                      </td>
                      <td className="py-3 px-4">
                        {c.emergencySuccessor ? (
                          <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-1.5 py-0.5 rounded">
                            Yes
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">Standard</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Critical Position Modal */}
      {showPosModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="font-black text-sm text-slate-900">Add Critical Organizational Position</h3>
              <button onClick={() => setShowPosModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePosition} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Position Role</label>
                <select
                  required
                  value={posForm.positionId}
                  onChange={(e) => setPosForm({ ...posForm, positionId: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                >
                  <option value="">-- Choose Position --</option>
                  {positionsList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.positionTitle} ({p.positionCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Criticality Level</label>
                  <select
                    value={posForm.criticalityLevel}
                    onChange={(e) => setPosForm({ ...posForm, criticalityLevel: e.target.value as any })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="CRITICAL">Critical</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Vacancy Risk</label>
                  <select
                    value={posForm.vacancyRisk}
                    onChange={(e) => setPosForm({ ...posForm, vacancyRisk: e.target.value as any })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="HIGH">High Risk</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Business Impact Description</label>
                <textarea
                  rows={2}
                  value={posForm.impactDescription}
                  onChange={(e) => setPosForm({ ...posForm, impactDescription: e.target.value })}
                  placeholder="Operational disruption, financial exposure, client delivery impact..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPosModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs shadow-md cursor-pointer"
                >
                  Save Critical Position
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Nominate Successor Candidate Modal */}
      {showCandModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="font-black text-sm text-slate-900">Nominate Successor Candidate</h3>
              <button onClick={() => setShowCandModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCandidate} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Candidate Employee</label>
                <EmployeeSearchSelect
                  employees={employeesList}
                  value={candForm.candidateEmployeeId}
                  onChange={(val) => setCandForm({ ...candForm, candidateEmployeeId: val })}
                  placeholder="Search candidate by ID or name..."
                  emptyLabel="-- Choose Candidate --"
                  size="sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Readiness Level</label>
                  <select
                    value={candForm.readinessLevel}
                    onChange={(e) => setCandForm({ ...candForm, readinessLevel: e.target.value as any })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="READY_NOW">Ready Now (Immediate)</option>
                    <option value="READY_1_YEAR">Ready Within 1 Year</option>
                    <option value="READY_2_YEARS">Ready Within 2 Years</option>
                    <option value="DEVELOPMENT_REQUIRED">Development Required</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Readiness Target Date</label>
                  <input
                    type="date"
                    value={candForm.readinessTargetDate}
                    onChange={(e) => setCandForm({ ...candForm, readinessTargetDate: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Candidate Key Strengths</label>
                <input
                  type="text"
                  placeholder="Technical mastery, plant experience, team leadership..."
                  value={candForm.strengths}
                  onChange={(e) => setCandForm({ ...candForm, strengths: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Development Gaps & Training Focus</label>
                <textarea
                  rows={2}
                  placeholder="Specific competencies or mentoring required before assuming role..."
                  value={candForm.competencyGaps}
                  onChange={(e) => setCandForm({ ...candForm, competencyGaps: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="emergency"
                  checked={candForm.emergencySuccessor}
                  onChange={(e) => setCandForm({ ...candForm, emergencySuccessor: e.target.checked })}
                  className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                />
                <label htmlFor="emergency" className="text-xs font-semibold text-slate-700">
                  Designate as Immediate Emergency Successor
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCandModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs shadow-md cursor-pointer"
                >
                  Confirm Successor Nomination
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
