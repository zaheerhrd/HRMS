import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMss } from './MssContext';
import {
  Award,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Calendar,
  User,
  Star,
  Target,
  FileText,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';

interface PerformanceReview {
  id: string;
  appraisalPeriodId: string;
  periodName?: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName?: string;
  designationName?: string;
  stage: string;
  status: string;
  selfRating?: number;
  selfComments?: string;
  supervisorRating?: number;
  supervisorComments?: string;
  hodRating?: number;
  hodComments?: string;
}

export const MssPerformanceReviewsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeManagerId, managerProfile } = useMss();

  const [reviews, setReviews] = useState<PerformanceReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Assessment Modal State
  const [selectedReview, setSelectedReview] = useState<PerformanceReview | null>(null);
  const [score, setScore] = useState<number>(4);
  const [strengths, setStrengths] = useState('');
  const [improvements, setImprovements] = useState('');
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchReviews = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await authFetch(
        `/api/mss/performance/reviews${activeManagerId ? `?asManagerId=${activeManagerId}` : ''}`
      );
      if (res.ok) {
        const data = await res.json();
        setReviews(data || []);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to fetch performance reviews');
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching performance reviews');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReviews();
  }, [activeManagerId]);

  const handleOpenAssess = (rev: PerformanceReview) => {
    setSelectedReview(rev);
    setScore(rev.supervisorRating || 4);
    setComments(rev.supervisorComments || '');
    setStrengths('');
    setImprovements('');
  };

  const handleSubmitAssessment = async () => {
    if (!selectedReview) return;
    if (!comments.trim()) {
      alert('Please provide supervisor evaluation comments.');
      return;
    }

    try {
      setSubmitting(true);
      const fullComments = `${comments.trim()}${
        strengths ? `\n\nKey Strengths: ${strengths.trim()}` : ''
      }${improvements ? `\nDevelopment Recommendations: ${improvements.trim()}` : ''}`;

      const res = await authFetch(
        `/api/mss/performance/reviews/${selectedReview.id}/assess${
          activeManagerId ? `?asManagerId=${activeManagerId}` : ''
        }`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            score,
            comments: fullComments,
          }),
        }
      );

      if (res.ok) {
        setSuccessMessage(
          `Performance review submitted successfully for ${selectedReview.employeeName}`
        );
        setSelectedReview(null);
        await fetchReviews();
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit performance assessment');
      }
    } catch (e: any) {
      alert(e.message || 'Error submitting assessment');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = reviews.filter(
    (r) =>
      r.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.departmentName && r.departmentName.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white flex items-center justify-center font-bold shadow-xs">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Team Performance Reviews
              </h2>
              <p className="text-xs text-slate-500">
                Conduct supervisor assessments, rate goal achievements, and recommend employee development
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchReviews}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer self-end md:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {successMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-medium flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
        <div className="relative max-w-md w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search reviews by employee or department..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
        <span className="text-xs text-slate-500 font-medium">
          {filtered.length} review(s) in scope
        </span>
      </div>

      {/* Reviews Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-indigo-500" />
            <span>Loading performance reviews...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-xs flex flex-col items-center justify-center gap-2">
            <AlertCircle className="w-6 h-6" />
            <span>{error}</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500" />
            <span className="font-semibold text-slate-700 text-sm">No Pending Appraisals</span>
            <span>All team members in your authorized hierarchy have been evaluated or appraisal cycle is closed.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Cycle / Period</th>
                  <th className="py-3 px-4">Stage</th>
                  <th className="py-3 px-4">Self-Appraisal</th>
                  <th className="py-3 px-4">Supervisor Score</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center text-xs">
                          {r.employeeName.charAt(0)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{r.employeeName}</div>
                          <div className="text-[11px] text-slate-500">
                            {r.employeeCode} • {r.designationName || 'Staff'} • {r.departmentName || 'Operations'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-800">
                      {r.periodName || 'Annual Review 2026'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {r.stage || 'SUPERVISOR_ASSESSMENT'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {r.selfRating ? (
                        <div className="flex items-center gap-1 font-mono font-semibold text-slate-800">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                          <span>{r.selfRating} / 5</span>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Not submitted</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {r.supervisorRating ? (
                        <div className="flex items-center gap-1 font-mono font-bold text-indigo-700">
                          <Star className="w-3.5 h-3.5 text-indigo-600 fill-indigo-600" />
                          <span>{r.supervisorRating} / 5</span>
                        </div>
                      ) : (
                        <span className="text-amber-600 font-medium">Pending Review</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenAssess(r)}
                        className="px-3 py-1 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer shadow-2xs"
                      >
                        {r.supervisorRating ? 'Update Assessment' : 'Assess Employee'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {selectedReview && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-gradient-to-r from-indigo-600 to-indigo-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-200" />
                <h3 className="font-bold text-sm">
                  Supervisor Assessment: {selectedReview.employeeName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReview(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Employee ID:</span>
                  <span className="font-mono font-semibold text-slate-800">{selectedReview.employeeCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Department / Role:</span>
                  <span className="font-medium text-slate-800">
                    {selectedReview.departmentName} &bull; {selectedReview.designationName}
                  </span>
                </div>
                {selectedReview.selfComments && (
                  <div className="pt-2 border-t border-slate-200 mt-2">
                    <span className="text-slate-500 block mb-0.5 font-semibold">Employee Self-Appraisal Remarks:</span>
                    <p className="text-slate-700 italic bg-white p-2 rounded border border-slate-200 text-[11px]">
                      "{selectedReview.selfComments}"
                    </p>
                  </div>
                )}
              </div>

              {/* Score rating */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Supervisor Overall Rating (1 to 5) *
                </label>
                <div className="flex items-center gap-3">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setScore(star)}
                      className={`flex flex-col items-center justify-center p-2.5 rounded-xl border transition-all cursor-pointer ${
                        score === star
                          ? 'bg-indigo-50 border-indigo-600 text-indigo-700 shadow-xs'
                          : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                      }`}
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= score
                            ? 'text-amber-500 fill-amber-500'
                            : 'text-slate-300'
                        }`}
                      />
                      <span className="text-[10px] font-bold mt-1">{star} Star{star > 1 ? 's' : ''}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Key Strengths & Achievements
                </label>
                <textarea
                  rows={2}
                  value={strengths}
                  onChange={(e) => setStrengths(e.target.value)}
                  placeholder="Highlight key accomplishments, quality of work, and proactive initiatives..."
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Development Needs & Training Recommendations
                </label>
                <textarea
                  rows={2}
                  value={improvements}
                  onChange={(e) => setImprovements(e.target.value)}
                  placeholder="Identify areas for improvement, technical training requirements, or leadership mentoring..."
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Supervisor Evaluation Comments *
                </label>
                <textarea
                  rows={3}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Comprehensive feedback explaining the score and performance expectations..."
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedReview(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSubmitAssessment}
                  disabled={submitting}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Submit Assessment</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
