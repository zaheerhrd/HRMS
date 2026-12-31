import React, { useState, useEffect } from 'react';
import {
  Grid,
  Users,
  Award,
  Sparkles,
  TrendingUp,
  AlertTriangle,
  Sliders,
  CheckCircle2,
  Filter,
  BarChart3,
  RefreshCw,
  Plus,
  Star,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { PerformanceReview, PerformanceCycle, PerformanceCalibration, PerformanceIncrementSlab } from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';

interface TalentMatrixCalibrationViewProps {
  onNavigateSubView?: (subView: string) => void;
}

export const TalentMatrixCalibrationView: React.FC<TalentMatrixCalibrationViewProps> = ({ onNavigateSubView }) => {
  const { selectedCompany } = useCompany();
  const [reviews, setReviews] = useState<PerformanceReview[]>([]);
  const [cycles, setCycles] = useState<PerformanceCycle[]>([]);
  const [calibrations, setCalibrations] = useState<PerformanceCalibration[]>([]);
  const [slabs, setSlabs] = useState<PerformanceIncrementSlab[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [loading, setLoading] = useState(true);

  // Calibration modal
  const [isCalibModalOpen, setIsCalibModalOpen] = useState(false);
  const [calibReview, setCalibReview] = useState<PerformanceReview | null>(null);
  const [calibScore, setCalibScore] = useState(80);
  const [calibRating, setCalibRating] = useState('Exceeds Expectations');
  const [calibReason, setCalibReason] = useState('Departmental forced bell curve normalization');

  const fetchData = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const [revRes, cycRes, calRes, slabRes] = await Promise.all([
        fetch(`/api/performance/reviews?companyId=${selectedCompany.id}`),
        fetch(`/api/performance/cycles?companyId=${selectedCompany.id}`),
        fetch(`/api/performance/calibrations`),
        fetch(`/api/performance/increment-slabs?companyId=${selectedCompany.id}`),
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
      if (calRes.ok) {
        const calData = await calRes.json();
        setCalibrations(Array.isArray(calData) ? calData : []);
      }
      if (slabRes.ok) {
        const sData = await slabRes.json();
        setSlabs(Array.isArray(sData) ? sData : []);
      }
    } catch (err) {
      console.error('Error fetching matrix & calibration:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany?.id]);

  const activeReviews = reviews.filter(
    (r) => !selectedCycleId || r.performanceCycleId === selectedCycleId
  );

  // Group into 9 boxes based on score (Performance) and potential (estimated from score and rating)
  const getBoxCategory = (score: number) => {
    if (score >= 90) return { perf: 'HIGH', pot: 'HIGH', boxName: 'Star / Future Leader', color: 'bg-emerald-50 border-emerald-300 text-emerald-900' };
    if (score >= 82) return { perf: 'HIGH', pot: 'MEDIUM', boxName: 'High Performer', color: 'bg-teal-50 border-teal-300 text-teal-900' };
    if (score >= 75) return { perf: 'MEDIUM', pot: 'HIGH', boxName: 'Growth Employee', color: 'bg-indigo-50 border-indigo-300 text-indigo-900' };
    if (score >= 65) return { perf: 'MEDIUM', pot: 'MEDIUM', boxName: 'Core Contributor', color: 'bg-blue-50 border-blue-300 text-blue-900' };
    if (score >= 55) return { perf: 'MEDIUM', pot: 'LOW', boxName: 'Effective Staff', color: 'bg-amber-50 border-amber-300 text-amber-900' };
    if (score >= 45) return { perf: 'LOW', pot: 'MEDIUM', boxName: 'Inconsistent Performer', color: 'bg-orange-50 border-orange-300 text-orange-900' };
    return { perf: 'LOW', pot: 'LOW', boxName: 'Risk / Action Needed', color: 'bg-rose-50 border-rose-300 text-rose-900' };
  };

  const handleOpenCalibrate = (rev: PerformanceReview) => {
    const rawScore = Number(rev.calibratedFinalScore || rev.calculatedFinalScore) || 75;
    setCalibReview(rev);
    setCalibScore(rawScore);
    const matchingSlab = slabs.find(
      (s) => rawScore >= Number(s.minScore) && rawScore <= Number(s.maxScore)
    );
    setCalibRating(matchingSlab ? matchingSlab.ratingLabel : (rev.finalRating || 'Meets Expectations'));
    setCalibReason('Departmental forced bell curve normalization');
    setIsCalibModalOpen(true);
  };

  const handleScoreChange = (newScore: number) => {
    setCalibScore(newScore);
    const matching = slabs.find(
      (s) => newScore >= Number(s.minScore) && newScore <= Number(s.maxScore)
    );
    if (matching) {
      setCalibRating(matching.ratingLabel);
    }
  };

  const handleSaveCalibration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calibReview || !selectedCompany?.id) return;

    try {
      const res = await fetch('/api/performance/calibrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          performanceCycleId: calibReview.performanceCycleId,
          reviewId: calibReview.id,
          employeeId: calibReview.employeeId,
          originalScore: calibReview.calculatedFinalScore,
          originalRating: calibReview.finalRating || 'Meets Expectations',
          calibratedScore: calibScore,
          calibratedRating: calibRating,
          calibrationReason: calibReason,
        }),
      });

      if (res.ok) {
        setIsCalibModalOpen(false);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to calibrate score');
      }
    } catch (err) {
      console.error('Error saving calibration:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Grid className="w-5 h-5 text-purple-600" />
            9-Box Talent Matrix & Bell Curve Calibration
          </h2>
          <p className="text-xs text-slate-500">
            Map Performance vs. Potential to identify future leaders and calibrate corporate distribution quotas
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

          <button
            onClick={fetchData}
            className="p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-600 transition-colors"
            title="Refresh matrix"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 9-Box Matrix Grid Layout */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-600" />
            Interactive 9-Box Talent & Potential Grid
          </h3>
          <div className="text-[11px] text-slate-500">
            Showing <strong>{activeReviews.length} evaluated staff</strong>
          </div>
        </div>

        {/* The Grid: 3 rows (High, Med, Low Potential) x 3 columns (Low, Med, High Performance) */}
        <div className="grid grid-cols-3 gap-3 min-h-[420px]">
          {/* Row 1: High Potential */}
          {/* Box 1: Low Perf, High Pot */}
          <div className="border border-indigo-200 bg-indigo-50/30 rounded-xl p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold text-indigo-900">Enigma / Rough Diamond</span>
              <span className="text-[10px] font-mono text-indigo-600 font-bold">Low P / High Pot</span>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto max-h-28 custom-scrollbar">
              {activeReviews
                .filter((r) => Number(r.calculatedFinalScore) >= 60 && Number(r.calculatedFinalScore) < 70)
                .map((r) => (
                  <div key={r.id} className="text-[11px] p-1.5 bg-white rounded border border-indigo-100 shadow-2xs flex justify-between items-center">
                    <span className="font-semibold text-slate-800 truncate">{r.employeeName}</span>
                    <span className="font-mono text-indigo-600">{r.calculatedFinalScore}%</span>
                  </div>
                ))}
            </div>
            <div className="text-[10px] text-slate-500 mt-2">Action: Coaching & Clear KPIs</div>
          </div>

          {/* Box 2: Med Perf, High Pot */}
          <div className="border border-teal-200 bg-teal-50/30 rounded-xl p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold text-teal-900">High Potential Growth</span>
              <span className="text-[10px] font-mono text-teal-600 font-bold">Med P / High Pot</span>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto max-h-28 custom-scrollbar">
              {activeReviews
                .filter((r) => Number(r.calculatedFinalScore) >= 75 && Number(r.calculatedFinalScore) < 85)
                .map((r) => (
                  <div key={r.id} className="text-[11px] p-1.5 bg-white rounded border border-teal-100 shadow-2xs flex justify-between items-center">
                    <span className="font-semibold text-slate-800 truncate">{r.employeeName}</span>
                    <span className="font-mono text-teal-600">{r.calculatedFinalScore}%</span>
                  </div>
                ))}
            </div>
            <div className="text-[10px] text-slate-500 mt-2">Action: Stretch assignments & training</div>
          </div>

          {/* Box 3: High Perf, High Pot */}
          <div className="border-2 border-emerald-400 bg-emerald-50/60 rounded-xl p-3 flex flex-col justify-between shadow-xs">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-emerald-950 flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" /> Star / Future Leader
              </span>
              <span className="text-[10px] font-mono text-emerald-700 font-bold">High P / High Pot</span>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto max-h-28 custom-scrollbar">
              {activeReviews
                .filter((r) => Number(r.calculatedFinalScore) >= 88)
                .map((r) => (
                  <div key={r.id} className="text-[11px] p-1.5 bg-white rounded border border-emerald-200 shadow-2xs flex justify-between items-center">
                    <span className="font-bold text-slate-900 truncate">{r.employeeName}</span>
                    <span className="font-mono font-bold text-emerald-700">{r.calculatedFinalScore}%</span>
                  </div>
                ))}
            </div>
            <div className="text-[10px] text-emerald-800 font-semibold mt-2">Action: Fast-track promotion & retention</div>
          </div>

          {/* Row 2: Medium Potential */}
          {/* Box 4: Low Perf, Med Pot */}
          <div className="border border-slate-200 bg-slate-50/50 rounded-xl p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold text-slate-800">Inconsistent Contributor</span>
              <span className="text-[10px] font-mono text-slate-500 font-bold">Low P / Med Pot</span>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto max-h-28 custom-scrollbar">
              {activeReviews
                .filter((r) => Number(r.calculatedFinalScore) >= 50 && Number(r.calculatedFinalScore) < 60)
                .map((r) => (
                  <div key={r.id} className="text-[11px] p-1.5 bg-white rounded border border-slate-200 shadow-2xs flex justify-between items-center">
                    <span className="font-semibold text-slate-800 truncate">{r.employeeName}</span>
                    <span className="font-mono text-slate-600">{r.calculatedFinalScore}%</span>
                  </div>
                ))}
            </div>
            <div className="text-[10px] text-slate-500 mt-2">Action: Skills refresh & monitor</div>
          </div>

          {/* Box 5: Med Perf, Med Pot */}
          <div className="border border-blue-200 bg-blue-50/30 rounded-xl p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold text-blue-900">Core Professional</span>
              <span className="text-[10px] font-mono text-blue-600 font-bold">Med P / Med Pot</span>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto max-h-28 custom-scrollbar">
              {activeReviews
                .filter((r) => Number(r.calculatedFinalScore) >= 70 && Number(r.calculatedFinalScore) < 78)
                .map((r) => (
                  <div key={r.id} className="text-[11px] p-1.5 bg-white rounded border border-blue-100 shadow-2xs flex justify-between items-center">
                    <span className="font-semibold text-slate-800 truncate">{r.employeeName}</span>
                    <span className="font-mono text-blue-600">{r.calculatedFinalScore}%</span>
                  </div>
                ))}
            </div>
            <div className="text-[10px] text-slate-500 mt-2">Action: Sustain performance & engage</div>
          </div>

          {/* Box 6: High Perf, Med Pot */}
          <div className="border border-purple-200 bg-purple-50/40 rounded-xl p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold text-purple-900">High Performer</span>
              <span className="text-[10px] font-mono text-purple-600 font-bold">High P / Med Pot</span>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto max-h-28 custom-scrollbar">
              {activeReviews
                .filter((r) => Number(r.calculatedFinalScore) >= 82 && Number(r.calculatedFinalScore) < 88)
                .map((r) => (
                  <div key={r.id} className="text-[11px] p-1.5 bg-white rounded border border-purple-100 shadow-2xs flex justify-between items-center">
                    <span className="font-bold text-slate-800 truncate">{r.employeeName}</span>
                    <span className="font-mono text-purple-600">{r.calculatedFinalScore}%</span>
                  </div>
                ))}
            </div>
            <div className="text-[10px] text-slate-500 mt-2">Action: Incentive & domain lead</div>
          </div>

          {/* Row 3: Low Potential */}
          {/* Box 7: Low Perf, Low Pot */}
          <div className="border border-rose-300 bg-rose-50/40 rounded-xl p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold text-rose-900">Talent Risk (PIP)</span>
              <span className="text-[10px] font-mono text-rose-600 font-bold">Low P / Low Pot</span>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto max-h-28 custom-scrollbar">
              {activeReviews
                .filter((r) => Number(r.calculatedFinalScore) < 50 && Number(r.calculatedFinalScore) > 0)
                .map((r) => (
                  <div key={r.id} className="text-[11px] p-1.5 bg-white rounded border border-rose-200 shadow-2xs flex justify-between items-center">
                    <span className="font-semibold text-rose-900 truncate">{r.employeeName}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-rose-600 font-bold">{r.calculatedFinalScore}%</span>
                      {onNavigateSubView && (
                        <button
                          type="button"
                          onClick={() => onNavigateSubView('pip')}
                          className="text-[9px] bg-rose-600 hover:bg-rose-700 text-white font-semibold px-1.5 py-0.5 rounded transition-colors shadow-2xs"
                          title="Open in Performance Improvement Plans"
                        >
                          PIP &rarr;
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
            <div className="flex items-center justify-between text-[10px] text-rose-700 font-semibold mt-2">
              <span>Action: PIP or Separation</span>
              {onNavigateSubView && (
                <button
                  type="button"
                  onClick={() => onNavigateSubView('pip')}
                  className="text-rose-700 hover:text-rose-900 underline font-bold"
                >
                  Manage PIPs &rarr;
                </button>
              )}
            </div>
          </div>

          {/* Box 8: Med Perf, Low Pot */}
          <div className="border border-slate-200 bg-slate-50/50 rounded-xl p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold text-slate-700">Solid Workhorse</span>
              <span className="text-[10px] font-mono text-slate-500 font-bold">Med P / Low Pot</span>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto max-h-28 custom-scrollbar">
              {activeReviews
                .filter((r) => Number(r.calculatedFinalScore) >= 65 && Number(r.calculatedFinalScore) < 70)
                .map((r) => (
                  <div key={r.id} className="text-[11px] p-1.5 bg-white rounded border border-slate-200 shadow-2xs flex justify-between items-center">
                    <span className="font-semibold text-slate-800 truncate">{r.employeeName}</span>
                    <span className="font-mono text-slate-600">{r.calculatedFinalScore}%</span>
                  </div>
                ))}
            </div>
            <div className="text-[10px] text-slate-500 mt-2">Action: Retain in current grade</div>
          </div>

          {/* Box 9: High Perf, Low Pot */}
          <div className="border border-slate-200 bg-slate-50/50 rounded-xl p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold text-slate-700">Trusted Specialist</span>
              <span className="text-[10px] font-mono text-slate-500 font-bold">High P / Low Pot</span>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto max-h-28 custom-scrollbar">
              {activeReviews
                .filter((r) => Number(r.calculatedFinalScore) >= 78 && Number(r.calculatedFinalScore) < 82)
                .map((r) => (
                  <div key={r.id} className="text-[11px] p-1.5 bg-white rounded border border-slate-200 shadow-2xs flex justify-between items-center">
                    <span className="font-semibold text-slate-800 truncate">{r.employeeName}</span>
                    <span className="font-mono text-slate-600">{r.calculatedFinalScore}%</span>
                  </div>
                ))}
            </div>
            <div className="text-[10px] text-slate-500 mt-2">Action: Technical ladder compensation</div>
          </div>
        </div>
      </div>

      {/* Bell Curve Calibration Adjuster Table */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-purple-600" />
              Score Calibration & Normalization Ledger
            </h3>
            <p className="text-xs text-slate-500">
              Departmental score adjustments applied to align with corporate bell curve forced distribution
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3">Raw Score</th>
                <th className="py-2.5 px-3">Calibrated Score</th>
                <th className="py-2.5 px-3">Calibrated Rating</th>
                <th className="py-2.5 px-3 text-right">Quick Calibrate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeReviews.map((rev) => (
                <tr key={rev.id} className="hover:bg-purple-50/20 transition-colors">
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-slate-900">{rev.employeeName}</div>
                    <div className="text-[11px] font-mono text-slate-400">{rev.employeeCode}</div>
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-600">
                    {rev.calculatedFinalScore}%
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-purple-700">
                    {rev.calibratedFinalScore ? `${rev.calibratedFinalScore}%` : '-'}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                      {rev.finalRating || 'Meets Expectations'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      onClick={() => handleOpenCalibrate(rev)}
                      className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded text-xs font-semibold transition-colors"
                    >
                      Calibrate Score
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Calibration Modal */}
      <Modal
        isOpen={isCalibModalOpen}
        onClose={() => setIsCalibModalOpen(false)}
        title={`Calibrate Score: ${calibReview?.employeeName}`}
        maxWidth="md"
      >
        <form onSubmit={handleSaveCalibration} className="space-y-4">
          <div className="p-3 bg-slate-50 rounded-lg text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Original Raw Score:</span>
              <strong className="font-mono text-slate-900">{calibReview?.calculatedFinalScore}%</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Original Rating:</span>
              <strong className="text-slate-900">
                {(() => {
                  const raw = Number(calibReview?.calculatedFinalScore || 0);
                  const matching = slabs.find((s) => raw >= Number(s.minScore) && raw <= Number(s.maxScore));
                  return matching ? matching.ratingLabel : (calibReview?.finalRating || 'Meets Expectations');
                })()}
              </strong>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Calibrated Normalized Score (%) *
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              required
              value={calibScore}
              onChange={(e) => handleScoreChange(Number(e.target.value))}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono font-bold text-purple-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Calibrated Rating Band *
            </label>
            <select
              value={calibRating}
              onChange={(e) => setCalibRating(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 font-medium"
            >
              {slabs.length > 0 ? (
                slabs.slice().reverse().map((s) => (
                  <option key={s.id} value={s.ratingLabel}>
                    {s.ratingLabel} ({Number(s.minScore).toFixed(0)}% &ndash; {Number(s.maxScore).toFixed(0)}%)
                  </option>
                ))
              ) : (
                <>
                  <option value="Outstanding">Outstanding (75% &ndash; 100%)</option>
                  <option value="Exceeds Expectations">Exceeds Expectations (66% &ndash; 75%)</option>
                  <option value="Meets Expectations">Meets Expectations (51% &ndash; 65%)</option>
                  <option value="Needs Improvement">Needs Improvement (0% &ndash; 50%)</option>
                </>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Calibration Audit Reason *
            </label>
            <textarea
              rows={2}
              required
              value={calibReason}
              onChange={(e) => setCalibReason(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="Justification for forced bell curve distribution adjustment"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsCalibModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold"
            >
              Apply Calibration
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
