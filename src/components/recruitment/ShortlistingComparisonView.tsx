import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { RecruitmentComparisonConfig, Vacancy } from '../../types/recruitment.ts';
import { Modal } from '../common/Modal.tsx';
import {
  Layers,
  Star,
  ArrowRight,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface Props {
  onNavigateToSelection?: (applicationId?: string) => void;
}

export const ShortlistingComparisonView: React.FC<Props> = ({ onNavigateToSelection }) => {
  const { authFetch } = useAuth();

  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [selectedVacancyId, setSelectedVacancyId] = useState<string>('');
  const [comparisonCandidates, setComparisonCandidates] = useState<any[]>([]);
  const [config, setConfig] = useState<RecruitmentComparisonConfig>({
    vacancyId: '',
    technicalWeight: 30,
    aptitudeWeight: 15,
    codingPracticalWeight: 15,
    caseStudyWeight: 15,
    interviewWeight: 25,
    otherAssessmentWeight: 0,
  });
  const [isWeightsOpen, setIsWeightsOpen] = useState(false);
  const [savingWeights, setSavingWeights] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchVacancies = async () => {
    try {
      const res = await authFetch('/api/recruitment/vacancies');
      if (res.ok) {
        const data: Vacancy[] = await res.json();
        setVacancies(data);
        if (data.length > 0) {
          setSelectedVacancyId(data[0].id);
        }
      }
    } catch (e) {
      console.error('Error fetching vacancies for comparison:', e);
    }
  };

  const fetchComparisonData = async (vacId: string) => {
    if (!vacId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await authFetch(`/api/recruitment/comparison?vacancyId=${vacId}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setComparisonCandidates(data);
        } else {
          setComparisonCandidates(Array.isArray(data?.candidates) ? data.candidates : []);
          if (data?.comparisonConfig) {
            setConfig(data.comparisonConfig);
          }
        }
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to load comparison data');
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching comparison data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVacancies();
  }, []);

  useEffect(() => {
    if (selectedVacancyId) {
      fetchComparisonData(selectedVacancyId);
    }
  }, [selectedVacancyId]);

  const handleSaveWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVacancyId) return;
    try {
      setSavingWeights(true);
      const res = await authFetch(`/api/recruitment/comparison-config/${selectedVacancyId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (res.ok) {
        setIsWeightsOpen(false);
        await fetchComparisonData(selectedVacancyId);
      }
    } finally {
      setSavingWeights(false);
    }
  };

  const selectedVac = vacancies.find((v) => v.id === selectedVacancyId);
  const weightSum =
    Number(config.technicalWeight) +
    Number(config.aptitudeWeight) +
    Number(config.codingPracticalWeight) +
    Number(config.caseStudyWeight) +
    Number(config.interviewWeight) +
    Number(config.otherAssessmentWeight);

  const renderCategoryScore = (val: number | null | undefined) => {
    if (val === null || val === undefined) return <span className="text-slate-400">—</span>;
    return <span className="font-mono font-bold text-indigo-700 tabular-nums">{val}%</span>;
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600" />
            <span>Candidate Shortlisting & Side-by-Side Comparison</span>
          </h3>
          <p className="text-xs text-slate-500">
            Compare shortlisted candidates across experience, assessment categories, interview ratings, weighted overall score, and salary expectations.
          </p>
        </div>

        {/* Vacancy Selector + Weights Button */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">Target Vacancy:</span>
          <select
            value={selectedVacancyId}
            onChange={(e) => setSelectedVacancyId(e.target.value)}
            className="text-xs font-semibold bg-white border border-slate-300 rounded-lg px-3 py-1.5 shadow-2xs focus:ring-1 focus:ring-indigo-500 max-w-xs"
          >
            {vacancies.map((v) => (
              <option key={v.id} value={v.id}>
                {v.vacancyCode} - {v.vacancyTitle}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selectedVacancyId}
            onClick={() => setIsWeightsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
            <span>Weights</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Vacancy Info Ribbon */}
      {selectedVac && (
        <div className="p-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-xs font-bold text-indigo-300">{selectedVac.vacancyCode}</span>
              <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                {formatStatusLabel(selectedVac.status)}
              </span>
            </div>
            <h4 className="text-base font-bold tracking-tight">{selectedVac.vacancyTitle}</h4>
            <span className="text-xs text-slate-300">
              {selectedVac.departmentName} • {selectedVac.locationName}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold">
            <div className="text-center">
              <span className="text-[10px] uppercase text-slate-400 block">Approved</span>
              <span className="text-lg font-bold tabular-nums">{selectedVac.approvedHeadcount}</span>
            </div>
            <div className="text-center">
              <span className="text-[10px] uppercase text-slate-400 block">Filled</span>
              <span className="text-lg font-bold text-emerald-400 tabular-nums">
                {selectedVac.currentFilledHeadcount ?? 0}
              </span>
            </div>
            <div className="text-center">
              <span className="text-[10px] uppercase text-slate-400 block">Available</span>
              <span className="text-lg font-bold text-blue-400 tabular-nums">
                {selectedVac.availableVacancies ??
                  Math.max(0, selectedVac.approvedHeadcount - (selectedVac.currentFilledHeadcount || 0))}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* SIDE-BY-SIDE MATRIX */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200">
          Loading comparison data for shortlisted applicants...
        </div>
      ) : comparisonCandidates.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200 space-y-2">
          <p className="font-semibold text-sm">No applications registered for this vacancy yet.</p>
          <p className="text-xs text-slate-400">
            Apply candidates to this vacancy from the Central Candidate Master to compare qualifications and scores.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="py-3 px-4 font-bold text-slate-700 w-52 border-r border-slate-200 uppercase tracking-wider text-[11px]">
                    Candidate Metrics
                  </th>
                  {comparisonCandidates.map((c) => (
                    <th key={c.id} className="py-3 px-4 min-w-[230px] border-r border-slate-200 last:border-r-0">
                      <div className="font-bold text-slate-900 text-sm">{c.candidateName}</div>
                      <div className="text-[10px] text-indigo-700 font-mono">{c.applicationNumber}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Recruitment Stage
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {formatStatusLabel(c.currentStage)}
                      </span>
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Weighted Overall Score
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm tabular-nums text-slate-900">
                          {c.weightedOverallScore !== null && c.weightedOverallScore !== undefined
                            ? `${c.weightedOverallScore}%`
                            : '—'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            c.overallStatus === 'PASS'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : c.overallStatus === 'FAIL'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : c.overallStatus === 'PENDING_EVALUATION'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {c.overallStatus || 'PENDING'}
                        </span>
                      </div>
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Technical Test Score ({config.technicalWeight}%)
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0">
                      {renderCategoryScore(c.categoryScores?.technical ?? c.testScore)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Aptitude / Psychometric ({config.aptitudeWeight}%)
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0">
                      {renderCategoryScore(c.categoryScores?.aptitude)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Coding / Practical ({config.codingPracticalWeight}%)
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0">
                      {renderCategoryScore(c.categoryScores?.codingPractical)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Case Study / SJT ({config.caseStudyWeight}%)
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0">
                      {renderCategoryScore(c.categoryScores?.caseStudy)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Interview Evaluation ({config.interviewWeight}%)
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0">
                      {c.interviewScore ? (
                        <div>
                          <div className="flex items-center gap-1 font-bold text-amber-600">
                            <Star className="w-3.5 h-3.5 fill-amber-500" />
                            <span>{c.interviewScore} / 5.0</span>
                          </div>
                          <span className="text-[10px] font-bold text-emerald-700 block mt-0.5">
                            {c.panelRecommendation || 'Recommended'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">Pending Interview</span>
                      )}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Experience (Total / Rel)
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0 font-semibold text-slate-900">
                      {c.totalExperienceYears || '0'} yrs total • {c.relevantExperienceYears || '0'} yrs relevant
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Highest Qualification
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0 text-slate-800">
                      {c.highestQualification || 'Bachelor Degree'}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Current Employment
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0">
                      <div className="font-semibold text-slate-900">{c.currentDesignation || 'Not listed'}</div>
                      <div className="text-[11px] text-slate-500">{c.currentEmployer || '-'}</div>
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Current vs Expected Salary
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0 font-mono">
                      <div>Current: PKR {c.currentSalary ? Number(c.currentSalary).toLocaleString() : '-'}</div>
                      <div className="font-bold text-indigo-700">
                        Expected: PKR {c.expectedSalary ? Number(c.expectedSalary).toLocaleString() : '-'}
                      </div>
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Notice Period
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0 font-semibold text-slate-800">
                      {c.noticePeriodDays || 30} Days
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200">
                    Core Technical Skills
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-2.5 px-4 border-r border-slate-200 last:border-r-0 text-[11px] text-slate-700">
                      {c.primarySkills || 'General profile skills'}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-3 px-4 font-bold text-slate-800 bg-slate-50/70 border-r border-slate-200">
                    Hiring Action
                  </td>
                  {comparisonCandidates.map((c) => (
                    <td key={c.id} className="py-3 px-4 border-r border-slate-200 last:border-r-0">
                      <button
                        type="button"
                        onClick={() => onNavigateToSelection && onNavigateToSelection(c.id)}
                        className="w-full py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold text-xs shadow-2xs transition-colors flex items-center justify-center gap-1.5"
                      >
                        <span>Select Candidate</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Configurable Weights Modal */}
      <Modal
        isOpen={isWeightsOpen}
        onClose={() => setIsWeightsOpen(false)}
        title="Configure Weighted Candidate Comparison"
        maxWidth="lg"
      >
        <form onSubmit={handleSaveWeights} className="space-y-4 text-xs">
          <p className="text-slate-600">
            Adjust assessment category and interview weights for this vacancy. Weighted overall percentage is normalized dynamically across conducted stages.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Technical Tests Weight %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={config.technicalWeight}
                onChange={(e) => setConfig({ ...config, technicalWeight: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Aptitude / Psychometric Weight %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={config.aptitudeWeight}
                onChange={(e) => setConfig({ ...config, aptitudeWeight: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Coding / Practical Weight %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={config.codingPracticalWeight}
                onChange={(e) => setConfig({ ...config, codingPracticalWeight: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Case Study / SJT Weight %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={config.caseStudyWeight}
                onChange={(e) => setConfig({ ...config, caseStudyWeight: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Interview Evaluation Weight %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={config.interviewWeight}
                onChange={(e) => setConfig({ ...config, interviewWeight: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Other Assessments Weight %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={config.otherAssessmentWeight}
                onChange={(e) => setConfig({ ...config, otherAssessmentWeight: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between font-semibold">
            <span>Configured Weight Total:</span>
            <span className={`font-mono ${weightSum === 100 ? 'text-emerald-700' : 'text-amber-700'}`}>
              {weightSum}%
            </span>
          </div>

          <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsWeightsOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingWeights}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold"
            >
              {savingWeights ? 'Saving...' : 'Save Weights'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
