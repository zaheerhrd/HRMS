import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Edit2,
  Trash2,
  Users,
  ShieldAlert,
  Calendar,
  Sparkles,
  FileText,
  Zap,
  ArrowRight,
  TrendingDown,
  Check,
  Award,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { PerformanceImprovementPlan, PerformanceCycle } from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface PipCandidate {
  reviewId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  calculatedFinalScore: string;
  calibratedFinalScore: string | null;
  performanceCycleId: string;
  cycleName: string;
  reviewStatus: string;
  hasActivePip: boolean;
  activePipNumber: string | null;
  activePipId: string | null;
}

export const PerformanceImprovementPlansView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();
  const [plans, setPlans] = useState<(PerformanceImprovementPlan & { appraisalScore?: string })[]>([]);
  const [candidates, setCandidates] = useState<PipCandidate[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [cycles, setCycles] = useState<PerformanceCycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [formData, setFormData] = useState({
    employeeId: '',
    performanceCycleId: '',
    reason: '',
    performanceIssue: '',
    expectedStandard: '',
    improvementObjective: '',
    actionPlan: '',
    supportRequired: '',
    durationWeeks: 8,
    startDate: '',
    reviewDate: '',
  });

  const fetchData = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const [pipRes, candRes, empRes, cycRes] = await Promise.all([
        authFetch(`/api/performance/pip?companyId=${selectedCompany.id}`),
        authFetch(`/api/performance/pip/candidates?companyId=${selectedCompany.id}`),
        authFetch(`/api/employees?companyId=${selectedCompany.id}`),
        authFetch(`/api/performance/cycles?companyId=${selectedCompany.id}`),
      ]);

      if (pipRes.ok) {
        const pData = await pipRes.json();
        setPlans(Array.isArray(pData) ? pData : []);
      }
      if (candRes.ok) {
        const cData = await candRes.json();
        setCandidates(Array.isArray(cData) ? cData : []);
      }
      if (empRes.ok) {
        const eData = await empRes.json();
        setEmployeesList(Array.isArray(eData?.employees) ? eData.employees : Array.isArray(eData) ? eData : []);
      }
      if (cycRes.ok) {
        const cycData = await cycRes.json();
        setCycles(Array.isArray(cycData) ? cycData : []);
      }
    } catch (err) {
      console.error('Error fetching PIPs and candidates:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany?.id]);

  const openInitiateForCandidate = (cand: PipCandidate) => {
    const score = Number(cand.calibratedFinalScore || cand.calculatedFinalScore || 0).toFixed(2);
    setFormData({
      employeeId: cand.employeeId,
      performanceCycleId: cand.performanceCycleId || cycles[0]?.id || '',
      reason: `Appraisal deficit: Overall score ${score}% fell into 9-Box Talent Risk threshold`,
      performanceIssue: `Scored ${score}% in ${cand.cycleName || 'Annual Appraisal'}. Failed to meet the mandatory 50% performance benchmark.`,
      expectedStandard: 'Attain minimum 70% passing grade across core role KPIs and deliverables',
      improvementObjective: 'Structured recovery of productivity velocity, competency adherence, and zero defect leakage',
      actionPlan: 'Weekly paired review sessions with Line Supervisor and bi-weekly milestone check-ins',
      supportRequired: 'Supervisor guidance, tool mentorship, and scheduled progress check-ins',
      durationWeeks: 8,
      startDate: new Date().toISOString().split('T')[0],
      reviewDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    });
    setIsModalOpen(true);
  };

  const handleAutoSync = async () => {
    if (!selectedCompany?.id) return;
    try {
      setSyncing(true);
      const res = await authFetch('/api/performance/pip/auto-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: selectedCompany.id, durationWeeks: 8 }),
      });
      if (res.ok) {
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to auto-sync');
      }
    } catch (err) {
      console.error('Error auto syncing PIPs:', err);
    } finally {
      setSyncing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?.id) return;

    try {
      const res = await authFetch('/api/performance/pip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          companyId: selectedCompany.id,
          milestones: [
            { milestoneTitle: 'Week 2 Initial Alignment & Goal Reset', dueDate: formData.startDate },
            { milestoneTitle: 'Week 4 Mid-Term Progress Check & Quality Review', dueDate: formData.reviewDate },
            { milestoneTitle: `Week ${formData.durationWeeks} Final Milestone & Target Verification`, dueDate: formData.reviewDate },
          ],
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to create PIP');
      }
    } catch (err) {
      console.error('Error creating PIP:', err);
    }
  };

  const filteredPlans = plans.filter((p) => {
    const q = searchQuery.toLowerCase();
    return (
      (p.employeeName || '').toLowerCase().includes(q) ||
      (p.employeeCode || '').toLowerCase().includes(q) ||
      (p.pipNumber || '').toLowerCase().includes(q) ||
      (p.status || '').toLowerCase().includes(q)
    );
  });

  const unEnrolledCandidates = candidates.filter((c) => !c.hasActivePip);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            Performance Improvement Plans (PIP)
          </h2>
          <p className="text-xs text-slate-500">
            Structured 30/60/90-day corrective action frameworks, milestones, and mentor support &bull; Connected to Appraisals & 9-Box Grid
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search PIPs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-rose-500 w-52"
            />
          </div>

          {unEnrolledCandidates.length > 0 && (
            <button
              onClick={handleAutoSync}
              disabled={syncing}
              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
              title="Automatically creates PIP draft records for all low-performing appraisal candidates"
            >
              <Zap className="w-3.5 h-3.5" />
              {syncing ? 'Syncing...' : `Auto-Enroll Talent Risk (${unEnrolledCandidates.length})`}
            </button>
          )}

          <button
            onClick={() => {
              const defaultEmpId = candidates[0]?.employeeId || employeesList[0]?.id || '';
              const cand = candidates.find(c => c.employeeId === defaultEmpId);
              if (cand) {
                openInitiateForCandidate(cand);
              } else {
                setFormData({
                  employeeId: defaultEmpId,
                  performanceCycleId: cycles[0]?.id || '',
                  reason: 'Performance deficit in core deliverables',
                  performanceIssue: 'Sprint completion rate below required threshold',
                  expectedStandard: 'Maintain minimum 80% task completion and quality benchmark',
                  improvementObjective: 'Structured recovery of velocity with mentor check-ins',
                  actionPlan: 'Weekly paired programming sessions and daily sprint reviews',
                  supportRequired: 'Supervisor check-ins and training support',
                  durationWeeks: 8,
                  startDate: new Date().toISOString().split('T')[0],
                  reviewDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                });
                setIsModalOpen(true);
              }
            }}
            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            <Plus className="w-4 h-4" />
            Initiate PIP
          </button>
        </div>
      </div>

      {/* Auto-Identified Talent Risk Roster from 9-Box Grid & Appraisals */}
      {candidates.length > 0 && (
        <div className="bg-gradient-to-r from-rose-50 via-amber-50/50 to-white rounded-xl border border-rose-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                <TrendingDown className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-rose-950 uppercase tracking-wider flex items-center gap-2">
                  Auto-Identified from 9-Box Grid & Appraisals (Score &lt; 50%)
                  <span className="text-[10px] bg-rose-600 text-white font-mono px-2 py-0.5 rounded-full">
                    {candidates.length} Staff Flagged
                  </span>
                </h3>
                <p className="text-[11px] text-rose-700">
                  Employees segregated as Talent Risk (Low Performance / Low Potential). These team members are automatically surfaced for corrective action.
                </p>
              </div>
            </div>

            {unEnrolledCandidates.length > 0 && (
              <span className="text-[11px] font-semibold text-rose-700 bg-rose-100/70 border border-rose-300 px-2.5 py-1 rounded-md flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> {unEnrolledCandidates.length} Action Pending
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {candidates.map((cand) => {
              const score = Number(cand.calibratedFinalScore || cand.calculatedFinalScore || 0).toFixed(2);
              return (
                <div
                  key={cand.reviewId}
                  className="bg-white rounded-lg border border-rose-200/80 p-3 shadow-2xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div>
                        <span className="font-bold text-slate-900 text-xs block">{cand.employeeName}</span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {cand.employeeCode} &bull; {cand.departmentName}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200">
                        {score}%
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 mb-2">
                      <span className="text-slate-400">Cycle:</span> {cand.cycleName || 'Annual Appraisal'}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                    {cand.hasActivePip ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        Active ({cand.activePipNumber})
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        Not Enrolled
                      </span>
                    )}

                    {!cand.hasActivePip ? (
                      <button
                        onClick={() => openInitiateForCandidate(cand)}
                        className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded transition-colors shadow-2xs"
                      >
                        <Plus className="w-3 h-3" /> Initiate PIP
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-400 font-medium">In Monitoring</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 font-medium">Active PIPs</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {plans.filter((p) => p.status === 'ACTIVE').length}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">Formal corrective plans</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 font-medium">Talent Risk Staff</span>
            <TrendingDown className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1">
            {candidates.length}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">Identified in 9-Box (&lt; 50%)</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 font-medium">Milestones Tracked</span>
            <Sparkles className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-purple-700 mt-1">
            {plans.reduce((acc, p) => acc + (p.milestones || []).length, 0)}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">Active checkpoints</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 font-medium">Completed / Resolved</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {plans.filter((p) => p.status === 'COMPLETED').length}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">Benchmark recovered</p>
        </div>
      </div>

      {/* PIP Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Formal Performance Improvement Plans Register
            </h3>
            <span className="text-[10px] bg-slate-200 text-slate-700 font-semibold px-2 py-0.5 rounded">
              {filteredPlans.length} records
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">PIP Ref & Employee</th>
                <th className="py-3 px-4">Appraisal Score</th>
                <th className="py-3 px-4">Performance Deficit / Issue</th>
                <th className="py-3 px-4">Improvement Objective</th>
                <th className="py-3 px-4">Duration & Review</th>
                <th className="py-3 px-4">Milestones</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading improvement plans...
                  </td>
                </tr>
              ) : filteredPlans.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No active Performance Improvement Plans.
                  </td>
                </tr>
              ) : (
                filteredPlans.map((pip) => (
                  <tr key={pip.id} className="hover:bg-rose-50/20 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{pip.employeeName}</div>
                      <div className="text-[11px] font-mono text-rose-700 font-semibold">{pip.pipNumber}</div>
                      {pip.employeeCode && (
                        <div className="text-[10px] text-slate-400 font-mono">{pip.employeeCode} &bull; {pip.departmentName}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {pip.appraisalScore ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          <TrendingDown className="w-3 h-3 text-rose-600" />
                          {Number(pip.appraisalScore).toFixed(2)}%
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">&mdash;</span>
                      )}
                    </td>
                    <td className="py-3 px-4 max-w-xs text-slate-700">
                      {pip.performanceIssue}
                    </td>
                    <td className="py-3 px-4 max-w-xs text-slate-600">
                      {pip.improvementObjective}
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-mono text-[11px]">
                      <div>{pip.durationWeeks} weeks</div>
                      <div className="text-[10px] text-slate-400">Due: {pip.reviewDate}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                        {(pip.milestones || []).length} Milestones
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          pip.status === 'ACTIVE'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {formatStatusLabel(pip.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* PIP Initiation Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Initiate Performance Improvement Plan (PIP)"
        maxWidth="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Employee Under Review *
              </label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={formData.employeeId}
                onChange={(empId) => {
                  const cand = candidates.find(c => c.employeeId === empId);
                  if (cand) {
                    openInitiateForCandidate(cand);
                  } else {
                    setFormData({ ...formData, employeeId: empId });
                  }
                }}
                placeholder="Search employee by ID or name..."
                emptyLabel="Select Employee"
                size="sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Duration (Weeks) *
              </label>
              <select
                value={formData.durationWeeks}
                onChange={(e) => {
                  const w = Number(e.target.value);
                  const rev = new Date(Date.now() + w * 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                  setFormData({ ...formData, durationWeeks: w, reviewDate: rev });
                }}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-rose-500"
              >
                <option value={4}>4 Weeks (30 Days)</option>
                <option value={8}>8 Weeks (60 Days)</option>
                <option value={12}>12 Weeks (90 Days)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Performance Issue & Deficit *
            </label>
            <input
              type="text"
              required
              value={formData.performanceIssue}
              onChange={(e) => setFormData({ ...formData, performanceIssue: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-rose-500"
              placeholder="e.g. Scored 20.04% in Annual Appraisal. Failure to meet sprint velocity benchmarks."
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Expected Benchmark Standard *
              </label>
              <textarea
                rows={2}
                required
                value={formData.expectedStandard}
                onChange={(e) => setFormData({ ...formData, expectedStandard: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
                placeholder="What is the non-negotiable benchmark?"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Action Plan & Pairing Support *
              </label>
              <textarea
                rows={2}
                required
                value={formData.actionPlan}
                onChange={(e) => setFormData({ ...formData, actionPlan: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
                placeholder="What mentorship or pairing will take place?"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Improvement Objective *
              </label>
              <input
                type="text"
                required
                value={formData.improvementObjective}
                onChange={(e) => setFormData({ ...formData, improvementObjective: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
                placeholder="Key measurable objective"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Support & Training Budget
              </label>
              <input
                type="text"
                value={formData.supportRequired}
                onChange={(e) => setFormData({ ...formData, supportRequired: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
                placeholder="Training, mentoring or equipment support"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Start Date *
              </label>
              <input
                type="date"
                required
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Final Review Due Date *
              </label>
              <input
                type="date"
                required
                value={formData.reviewDate}
                onChange={(e) => setFormData({ ...formData, reviewDate: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow-2xs"
            >
              Formalize & Activate PIP
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
