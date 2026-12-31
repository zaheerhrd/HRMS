import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Award,
  AlertCircle,
  ChevronRight,
  TrendingUp,
  Sliders,
  Sparkles,
  FileCheck,
  Send,
  Star,
  Plus,
  Target,
  AlertTriangle,
  Calculator,
  Unlock,
  Edit2,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { PerformanceReview, PerformanceCycle } from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const PerformanceReviewsView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [reviews, setReviews] = useState<PerformanceReview[]>([]);
  const [cycles, setCycles] = useState<PerformanceCycle[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Evaluation modal
  const [evaluatingReview, setEvaluatingReview] = useState<PerformanceReview | null>(null);
  const [evalScore, setEvalScore] = useState(85);
  const [evalComments, setEvalComments] = useState('');
  const [evalStrengths, setEvalStrengths] = useState('');
  const [evalImprovements, setEvalImprovements] = useState('');
  const [evalRole, setEvalRole] = useState<'self' | 'supervisor' | 'hod' | 'finalize'>('supervisor');
  const [evalItems, setEvalItems] = useState<any[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  // New review modal
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newEmployeeId, setNewEmployeeId] = useState('');

  const fetchData = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const [revRes, cycRes, empRes] = await Promise.all([
        fetch(`/api/performance/reviews?companyId=${selectedCompany.id}`),
        fetch(`/api/performance/cycles?companyId=${selectedCompany.id}`),
        fetch(`/api/employees?companyId=${selectedCompany.id}`),
      ]);

      if (revRes.ok) {
        const rData = await revRes.json();
        setReviews(Array.isArray(rData) ? rData : []);
      }
      if (cycRes.ok) {
        const cData = await cycRes.json();
        const cList = Array.isArray(cData) ? cData : [];
        setCycles(cList);
        if (cList.length > 0 && !selectedCycleId) {
          setSelectedCycleId(cList[0].id);
        }
      }
      if (empRes.ok) {
        const eData = await empRes.json();
        setEmployeesList(Array.isArray(eData?.employees) ? eData.employees : Array.isArray(eData) ? eData : []);
      }
    } catch (err) {
      console.error('Error fetching reviews:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany?.id]);

  const calculateTotalScore = (items: any[]) => {
    if (!items || items.length === 0) return 0;
    const total = items.reduce((sum, it) => sum + Number(it.weightedScore || 0), 0);
    return Number(total.toFixed(2));
  };

  const getRatingBadge = (score: number) => {
    if (score >= 90) return { label: 'Outstanding (90%+)', color: 'bg-purple-100 text-purple-800 border-purple-300' };
    if (score >= 80) return { label: 'Exceeds Expectations (80-89%)', color: 'bg-indigo-100 text-indigo-800 border-indigo-300' };
    if (score >= 65) return { label: 'Meets Expectations (65-79%)', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
    if (score >= 50) return { label: 'Needs Improvement (50-64%)', color: 'bg-amber-100 text-amber-800 border-amber-300' };
    return { label: 'Unsatisfactory (< 50%)', color: 'bg-rose-100 text-rose-800 border-rose-300' };
  };

  const handleOpenEvaluation = async (rev: PerformanceReview, role: 'self' | 'supervisor' | 'hod' | 'finalize') => {
    setEvaluatingReview(rev);
    setEvalRole(role);
    setEvalComments(
      role === 'self'
        ? rev.employeeComments || ''
        : role === 'supervisor'
        ? rev.supervisorComments || ''
        : rev.hodComments || ''
    );
    setEvalStrengths(rev.strengths || '');
    setEvalImprovements(rev.areasForImprovement || '');

    try {
      setLoadingItems(true);
      const res = await fetch(`/api/performance/reviews/${rev.id}/items`);
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data) ? data : [];
        setEvalItems(items);
        const computed = calculateTotalScore(items);
        setEvalScore(items.length > 0 ? computed : Number(rev.calculatedFinalScore || 0));
      } else {
        setEvalItems([]);
        setEvalScore(Number(rev.calculatedFinalScore || 0));
      }
    } catch (err) {
      console.error('Error fetching review items:', err);
      setEvalItems([]);
    } finally {
      setLoadingItems(false);
    }
  };

  const handleItemActualChange = (index: number, newActual: string) => {
    const updated = [...evalItems];
    const it = { ...updated[index] };
    it.actualValue = newActual;

    const target = Number(it.targetValue || 0);
    const actual = Number(newActual || 0);
    const weight = Number(it.weight || 0);

    const achPct = target > 0 ? (actual / target) * 100 : 0;
    const weightedScore = (achPct * weight) / 100;

    it.achievementPercentage = achPct.toFixed(2);
    it.weightedScore = weightedScore.toFixed(2);
    if (evalRole === 'self') it.selfRating = achPct.toFixed(2);
    if (evalRole === 'supervisor') it.supervisorRating = achPct.toFixed(2);
    if (evalRole === 'hod') it.hodRating = achPct.toFixed(2);

    updated[index] = it;
    setEvalItems(updated);

    const total = calculateTotalScore(updated);
    setEvalScore(total);
  };

  const handleSaveEvaluation = async (advance: boolean = false) => {
    if (!evaluatingReview) return;

    try {
      let nextStatus = evaluatingReview.status;
      if (advance) {
        if (evalRole === 'self') nextStatus = 'SUPERVISOR_REVIEW';
        else if (evalRole === 'supervisor') nextStatus = 'HOD_REVIEW';
        else if (evalRole === 'hod') nextStatus = 'APPROVED';
        else if (evalRole === 'finalize') nextStatus = 'FINALIZED';
      }

      const res = await fetch(`/api/performance/reviews/${evaluatingReview.id}/advance-stage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nextStatus: advance ? nextStatus : 'CURRENT',
          score: evalScore,
          comments: evalComments,
          fieldType: evalRole,
          items: evalItems,
        }),
      });

      // Also update strengths/improvement if provided
      if (evalStrengths || evalImprovements) {
        await fetch(`/api/performance/reviews/${evaluatingReview.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            strengths: evalStrengths,
            areasForImprovement: evalImprovements,
          }),
        });
      }

      if (res.ok) {
        setEvaluatingReview(null);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save evaluation');
      }
    } catch (err) {
      console.error('Error saving evaluation:', err);
    }
  };

  const handleReopenReview = async (targetStatus: string = 'SUPERVISOR_REVIEW') => {
    if (!evaluatingReview) return;
    if (!confirm(`Unlock and reopen this appraisal form back to ${targetStatus.replace('_', ' ')}?`)) return;

    try {
      const res = await fetch(`/api/performance/reviews/${evaluatingReview.id}/reopen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetStatus }),
      });

      if (res.ok) {
        setEvaluatingReview(null);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to reopen review');
      }
    } catch (err) {
      console.error('Error reopening review:', err);
    }
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?.id || !newEmployeeId || !selectedCycleId) {
      alert('Please select an employee and cycle');
      return;
    }

    try {
      const res = await fetch('/api/performance/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          performanceCycleId: selectedCycleId,
          employeeId: newEmployeeId,
          status: 'SELF_APPRAISAL',
        }),
      });

      if (res.ok) {
        setIsNewModalOpen(false);
        setNewEmployeeId('');
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to initiate review');
      }
    } catch (err) {
      console.error('Error initiating review:', err);
    }
  };

  const filteredReviews = reviews.filter((r) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      (r.employeeName || '').toLowerCase().includes(q) ||
      (r.employeeCode || '').toLowerCase().includes(q) ||
      (r.finalRating || '').toLowerCase().includes(q);
    const matchesCycle = !selectedCycleId || r.performanceCycleId === selectedCycleId;
    const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
    return matchesSearch && matchesCycle && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-purple-600" />
            Performance Evaluations & Appraisal Reviews
          </h2>
          <p className="text-xs text-slate-500">
            Multi-stage assessment pipeline: Employee Self Evaluation &rarr; Supervisor Review &rarr; HOD Signoff &rarr; Final Rating
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedCycleId}
            onChange={(e) => setSelectedCycleId(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="">All Cycles</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>{c.cycleName}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="ALL">All Stages</option>
            <option value="SELF_APPRAISAL">Self Appraisal</option>
            <option value="SUPERVISOR_REVIEW">Supervisor Review</option>
            <option value="HOD_REVIEW">HOD Review</option>
            <option value="APPROVED">Approved</option>
            <option value="FINALIZED">Finalized</option>
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search reviews..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-purple-500 w-48"
            />
          </div>

          <button
            onClick={() => setIsNewModalOpen(true)}
            className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            <Plus className="w-4 h-4" />
            Initiate Review
          </button>
        </div>
      </div>

      {/* Reviews Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Cycle</th>
                <th className="py-3 px-4">Self Score</th>
                <th className="py-3 px-4">Supervisor Score</th>
                <th className="py-3 px-4">Final Score & Rating</th>
                <th className="py-3 px-4">Stage Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading appraisal reviews...
                  </td>
                </tr>
              ) : filteredReviews.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No appraisal records found. Click &quot;Initiate Review&quot; to begin.
                  </td>
                </tr>
              ) : (
                filteredReviews.map((rev) => {
                  const score = Number(rev.calculatedFinalScore || 0);
                  const ratingBadgeColor: Record<string, string> = {
                    Outstanding: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    'Exceeds Expectations': 'bg-blue-50 text-blue-700 border-blue-200',
                    'Meets Expectations': 'bg-indigo-50 text-indigo-700 border-indigo-200',
                    'Needs Improvement': 'bg-amber-50 text-amber-700 border-amber-200',
                    Unsatisfactory: 'bg-rose-50 text-rose-700 border-rose-200',
                  };

                  return (
                    <tr key={rev.id} className="hover:bg-purple-50/20 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{rev.employeeName}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {rev.employeeCode} &bull; {rev.designationName || rev.departmentName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 text-[11px]">
                        {rev.cycleName || 'Annual Review'}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        {rev.selfScore ? `${rev.selfScore}%` : <span className="text-slate-400 italic">Pending</span>}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        {rev.supervisorScore ? `${rev.supervisorScore}%` : <span className="text-slate-400 italic">Pending</span>}
                      </td>
                      <td className="py-3 px-4">
                        {score > 0 ? (
                          <div className="space-y-1">
                            <span className="font-bold font-mono text-slate-900">{score}%</span>
                            <div>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  ratingBadgeColor[rev.finalRating || ''] || 'bg-slate-50 text-slate-600'
                                }`}
                              >
                                {rev.finalRating || 'Unrated'}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Not calculated</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            rev.status === 'FINALIZED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : rev.status === 'APPROVED'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : rev.status === 'HOD_REVIEW'
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {rev.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {rev.status === 'SELF_APPRAISAL' && (
                            <button
                              onClick={() => handleOpenEvaluation(rev, 'self')}
                              className="px-2 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded text-[11px] font-semibold transition-colors"
                            >
                              Self Review
                            </button>
                          )}
                          {rev.status === 'SUPERVISOR_REVIEW' && (
                            <button
                              onClick={() => handleOpenEvaluation(rev, 'supervisor')}
                              className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded text-[11px] font-semibold transition-colors"
                            >
                              Grade as Manager
                            </button>
                          )}
                          {rev.status === 'HOD_REVIEW' && (
                            <button
                              onClick={() => handleOpenEvaluation(rev, 'hod')}
                              className="px-2 py-1 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded text-[11px] font-semibold transition-colors"
                            >
                              HOD Signoff
                            </button>
                          )}
                          {rev.status === 'APPROVED' && (
                            <button
                              onClick={() => handleOpenEvaluation(rev, 'finalize')}
                              className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded text-[11px] font-semibold transition-colors"
                            >
                              Finalize
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenEvaluation(rev, 'supervisor')}
                            className="px-2 py-1 bg-slate-100 hover:bg-purple-50 hover:text-purple-700 text-slate-700 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors"
                            title="Edit / adjust appraisal scorecard and ratings"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit Form</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Evaluation Modal */}
      <Modal
        isOpen={Boolean(evaluatingReview)}
        onClose={() => setEvaluatingReview(null)}
        title={`Appraisal Evaluation: ${evaluatingReview?.employeeName}`}
        maxWidth="4xl"
      >
        <form onSubmit={(e) => { e.preventDefault(); handleSaveEvaluation(false); }} className="space-y-4">
          <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-purple-950">
                {evaluatingReview?.employeeName}
                {(evaluatingReview?.employeeCode || evaluatingReview?.employeeId) && (
                  <span className="ml-1 font-mono font-normal text-purple-800">
                    ({evaluatingReview?.employeeCode || evaluatingReview?.employeeId})
                  </span>
                )}
              </span>
              <span className="font-mono text-purple-800">{evaluatingReview?.designationName}</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-purple-800/80 pt-1">
              <div>
                Current Stage: <strong className="font-mono">{formatStatusLabel(evaluatingReview?.status)}</strong> &bull; Review Role:{' '}
                <strong className="uppercase font-mono">{evalRole}</strong>
              </div>
              {evaluatingReview && evaluatingReview.status !== 'SELF_APPRAISAL' && (
                <button
                  type="button"
                  onClick={() => handleReopenReview('SUPERVISOR_REVIEW')}
                  className="px-2.5 py-1 bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shrink-0 shadow-2xs"
                  title="Unlock evaluation so supervisor can regrade or update"
                >
                  <Unlock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Unlock / Reopen Stage</span>
                </button>
              )}
            </div>
          </div>

          {/* Dynamic Objective KRA Scorecard */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-purple-600" />
                  Measurable KRA Scorecard & Objectives
                </h4>
                <p className="text-[11px] text-slate-500">
                  Enter the actual values achieved for each assigned KPI. The achievement % and weighted points are computed mathematically.
                </p>
              </div>

              {/* Total Live Score & Derived Rating Badge */}
              <div className="flex items-center gap-2.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl shrink-0">
                <span className="text-[11px] font-semibold text-slate-500">Calculated Score:</span>
                <span className="text-base font-bold font-mono text-purple-700">
                  {evalScore}%
                </span>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${getRatingBadge(evalScore).color}`}>
                  {getRatingBadge(evalScore).label}
                </span>
              </div>
            </div>

            {loadingItems ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading assigned KRAs...</div>
            ) : evalItems.length === 0 ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">No individual KRAs assigned yet for this employee in this cycle!</span>
                    <p className="text-[11px] text-amber-700 mt-0.5">
                      You can assign measurable KRAs in <strong>Employee KRA Assignments</strong>, or enter an overall evaluation score directly below to evaluate without individual KRAs:
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 pt-2 border-t border-amber-200/80">
                  <label className="text-xs font-semibold text-slate-800">Overall Appraisal Score (%):</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={evalScore}
                    onChange={(e) => setEvalScore(Number(e.target.value))}
                    className="w-24 text-center font-mono font-bold text-sm p-1.5 border border-purple-300 rounded-lg bg-white text-purple-700 shadow-2xs"
                  />
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${getRatingBadge(evalScore).color}`}>
                    {getRatingBadge(evalScore).label}
                  </span>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">KRA & Category</th>
                      <th className="py-2.5 px-3 text-center">Weight</th>
                      <th className="py-2.5 px-3 text-center">Target</th>
                      <th className="py-2.5 px-3 text-center w-36">Actual Achieved</th>
                      <th className="py-2.5 px-3 text-center">Achievement %</th>
                      <th className="py-2.5 px-3 text-right">Points Earned</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {evalItems.map((it, idx) => {
                      const ach = Number(it.achievementPercentage || 0);
                      const points = Number(it.weightedScore || 0);
                      return (
                        <tr key={it.id || idx} className="hover:bg-purple-50/20 transition-colors">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{it.title}</div>
                            {it.kraCategory && (
                              <span className="text-[10px] text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded font-medium">
                                {it.kraCategory}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-700">
                            {it.weight}%
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-800 font-semibold">
                            {it.targetValue} {it.unit || ''}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={it.actualValue || ''}
                                onChange={(e) => handleItemActualChange(idx, e.target.value)}
                                className="w-20 text-center font-mono font-bold text-xs p-1.5 border border-purple-300 rounded-lg bg-purple-50/30 focus:ring-2 focus:ring-purple-500 focus:bg-white"
                                placeholder="0.00"
                              />
                              <span className="text-[11px] text-slate-500 font-mono">{it.unit || ''}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center justify-center gap-2">
                              <div className="w-14 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`h-1.5 rounded-full ${
                                    ach >= 90 ? 'bg-emerald-500' : ach >= 70 ? 'bg-blue-500' : 'bg-amber-500'
                                  }`}
                                  style={{ width: `${Math.min(ach, 100)}%` }}
                                />
                              </div>
                              <span className="font-bold font-mono text-[11px] text-slate-800">
                                {ach.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-purple-700">
                            {points.toFixed(2)} pts
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-xs">
                    <tr>
                      <td className="py-2.5 px-3 text-slate-700 uppercase tracking-wider text-[11px]">
                        Total Summary
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-800">
                        {evalItems.reduce((acc, it) => acc + Number(it.weight || 0), 0).toFixed(0)}%
                      </td>
                      <td colSpan={3} className="py-2.5 px-3 text-right text-slate-500 text-[11px]">
                        Formula: &Sigma; (Achievement % &times; Weight) =
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-sm text-purple-700">
                        {evalScore}%
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Demonstrated Key Strengths
              </label>
              <textarea
                rows={3}
                value={evalStrengths}
                onChange={(e) => setEvalStrengths(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
                placeholder="Key accomplishments and notable behaviors..."
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Areas for Improvement
              </label>
              <textarea
                rows={3}
                value={evalImprovements}
                onChange={(e) => setEvalImprovements(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
                placeholder="Growth opportunities and skill gaps..."
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Evaluator Comments & Justification
            </label>
            <textarea
              rows={2}
              value={evalComments}
              onChange={(e) => setEvalComments(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              placeholder="Overall assessment feedback..."
            />
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200">
            <div className="flex items-center gap-2">
              {evaluatingReview && evaluatingReview.status !== 'SELF_APPRAISAL' && (
                <button
                  type="button"
                  onClick={() => handleReopenReview('SUPERVISOR_REVIEW')}
                  className="px-3 py-1.5 border border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
                  title="Unlock and reset review workflow stage back to supervisor review"
                >
                  <Unlock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Unlock to Supervisor Review</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEvaluatingReview(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSaveEvaluation(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-2xs"
                title="Save scorecard values and comments without advancing review stage"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Save &amp; Update Form</span>
              </button>
              {evaluatingReview?.status !== 'FINALIZED' && (
                <button
                  type="button"
                  onClick={() => handleSaveEvaluation(true)}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-2xs"
                  title="Save and advance to next review workflow stage"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit &amp; Advance Stage</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </Modal>

      {/* New Review Modal */}
      <Modal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="Initiate Employee Performance Review"
        maxWidth="md"
      >
        <form onSubmit={handleCreateReview} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Appraisal Cycle *
            </label>
            <select
              required
              value={selectedCycleId}
              onChange={(e) => setSelectedCycleId(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
            >
              <option value="">Select Cycle</option>
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>{c.cycleName}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Employee to Evaluate *
            </label>
            <EmployeeSearchSelect
              employees={employeesList}
              value={newEmployeeId}
              onChange={(val) => setNewEmployeeId(val)}
              placeholder="Search employee by ID or name..."
              emptyLabel="Select Employee"
              size="sm"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsNewModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold"
            >
              Initiate Review
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
