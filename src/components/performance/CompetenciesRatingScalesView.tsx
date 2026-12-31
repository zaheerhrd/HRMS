import React, { useState, useEffect } from 'react';
import {
  Award,
  Layers,
  Plus,
  Search,
  CheckCircle2,
  Edit2,
  Trash2,
  Sliders,
  Sparkles,
  Shield,
  Star,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { CompetencyItem, RatingScale } from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const CompetenciesRatingScalesView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [activeTab, setActiveTab] = useState<'competencies' | 'scales'>('competencies');
  const [competencies, setCompetencies] = useState<CompetencyItem[]>([]);
  const [ratingScales, setRatingScales] = useState<RatingScale[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Competency modal state
  const [isCompModalOpen, setIsCompModalOpen] = useState(false);
  const [compForm, setCompForm] = useState({
    competencyCode: '',
    competencyName: '',
    category: 'CORE',
    description: '',
    isActive: true,
  });

  // Scale modal state
  const [isScaleModalOpen, setIsScaleModalOpen] = useState(false);
  const [scaleForm, setScaleForm] = useState({
    scaleCode: '',
    scaleName: '',
    scaleType: '5_POINT',
    description: '',
  });

  const fetchData = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const [compRes, scaleRes] = await Promise.all([
        fetch(`/api/performance/competencies?companyId=${selectedCompany.id}`),
        fetch(`/api/performance/rating-scales?companyId=${selectedCompany.id}`),
      ]);

      if (compRes.ok) {
        const cData = await compRes.json();
        setCompetencies(Array.isArray(cData) ? cData : []);
      }
      if (scaleRes.ok) {
        const sData = await scaleRes.json();
        setRatingScales(Array.isArray(sData) ? sData : []);
      }
    } catch (err) {
      console.error('Error fetching competencies & scales:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany?.id]);

  const handleSaveCompetency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?.id) return;
    try {
      const res = await fetch('/api/performance/competencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...compForm, companyId: selectedCompany.id }),
      });
      if (res.ok) {
        setIsCompModalOpen(false);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save competency');
      }
    } catch (err) {
      console.error('Error saving competency:', err);
    }
  };

  const handleSaveScale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?.id) return;
    try {
      // Create standard bands for 5 point scale
      const defaultBands = [
        { ratingLevel: '5.00', ratingLabel: 'Outstanding', minScore: '90.00', maxScore: '100.00', colorCode: '#10B981', sortOrder: 1 },
        { ratingLevel: '4.00', ratingLabel: 'Exceeds Expectations', minScore: '80.00', maxScore: '89.99', colorCode: '#3B82F6', sortOrder: 2 },
        { ratingLevel: '3.00', ratingLabel: 'Meets Expectations', minScore: '65.00', maxScore: '79.99', colorCode: '#6366F1', sortOrder: 3 },
        { ratingLevel: '2.00', ratingLabel: 'Needs Improvement', minScore: '50.00', maxScore: '64.99', colorCode: '#F59E0B', sortOrder: 4 },
        { ratingLevel: '1.00', ratingLabel: 'Unsatisfactory', minScore: '0.00', maxScore: '49.99', colorCode: '#EF4444', sortOrder: 5 },
      ];

      const res = await fetch('/api/performance/rating-scales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...scaleForm,
          companyId: selectedCompany.id,
          bands: defaultBands,
        }),
      });
      if (res.ok) {
        setIsScaleModalOpen(false);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save rating scale');
      }
    } catch (err) {
      console.error('Error saving scale:', err);
    }
  };

  const filteredCompetencies = competencies.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      (c.competencyName || '').toLowerCase().includes(q) ||
      (c.competencyCode || '').toLowerCase().includes(q) ||
      (c.category || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-purple-600" />
            Competency Library & Rating Scales
          </h2>
          <p className="text-xs text-slate-500">
            Configure behavioral & leadership competencies and calibrate corporate grading bands
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'competencies' ? (
            <button
              onClick={() => {
                setCompForm({
                  competencyCode: `COMP-${Math.floor(10 + Math.random() * 90)}`,
                  competencyName: '',
                  category: 'CORE',
                  description: '',
                  isActive: true,
                });
                setIsCompModalOpen(true);
              }}
              className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
            >
              <Plus className="w-4 h-4" />
              Add Competency
            </button>
          ) : (
            <button
              onClick={() => {
                setScaleForm({
                  scaleCode: 'SCALE-5P',
                  scaleName: 'Corporate 5-Point Rating Scale',
                  scaleType: '5_POINT',
                  description: 'Standard 5-point performance grading rubric',
                });
                setIsScaleModalOpen(true);
              }}
              className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
            >
              <Plus className="w-4 h-4" />
              New Rating Scale
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-6">
        <button
          onClick={() => setActiveTab('competencies')}
          className={`pb-3 text-xs font-bold transition-all relative flex items-center gap-1.5 ${
            activeTab === 'competencies'
              ? 'text-purple-600 border-b-2 border-purple-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Competency Library ({competencies.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('scales')}
          className={`pb-3 text-xs font-bold transition-all relative flex items-center gap-1.5 ${
            activeTab === 'scales'
              ? 'text-purple-600 border-b-2 border-purple-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Rating Scales & Bands ({ratingScales.length})</span>
        </button>
      </div>

      {/* Tab 1: Competencies */}
      {activeTab === 'competencies' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search competencies..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-purple-500 w-60"
              />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Code & Competency Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description & Behaviors</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      Loading competencies...
                    </td>
                  </tr>
                ) : filteredCompetencies.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      No competencies defined yet.
                    </td>
                  </tr>
                ) : (
                  filteredCompetencies.map((comp) => (
                    <tr key={comp.id} className="hover:bg-purple-50/20 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{comp.competencyName}</div>
                        <div className="text-[11px] font-mono text-purple-600">{comp.competencyCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                          {formatStatusLabel(comp.category)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-md">
                        {comp.description || 'No description provided'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Active
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Rating Scales */}
      {activeTab === 'scales' && (
        <div className="space-y-6">
          {ratingScales.length === 0 ? (
            <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-400 text-xs">
              <Sliders className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              <span>No rating scales found. Click &quot;New Rating Scale&quot; to configure.</span>
            </div>
          ) : (
            ratingScales.map((scale) => (
              <div key={scale.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                      {scale.scaleName}
                    </h3>
                    <div className="text-xs text-slate-500 font-mono mt-0.5">
                      Code: {scale.scaleCode} &bull; Type: {scale.scaleType}
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold">
                    Active Scale
                  </span>
                </div>

                {/* Rating Bands Rubric */}
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Calibrated Performance Score Bands
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                    {(scale.bands || []).map((band) => (
                      <div
                        key={band.id}
                        className="p-3 border rounded-xl space-y-1.5 bg-slate-50/50"
                        style={{ borderColor: `${band.colorCode || '#10B981'}40` }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: band.colorCode || '#10B981' }}
                          />
                          <span className="font-mono text-xs font-bold text-slate-800">
                            Lvl {band.ratingLevel}
                          </span>
                        </div>
                        <div className="font-bold text-xs text-slate-900">{band.ratingLabel}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {band.minScore}% - {band.maxScore}%
                        </div>
                        {band.description && (
                          <div className="text-[10px] text-slate-500 line-clamp-2">
                            {band.description}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Competency Modal */}
      <Modal
        isOpen={isCompModalOpen}
        onClose={() => setIsCompModalOpen(false)}
        title="Add Organizational Competency"
        maxWidth="md"
      >
        <form onSubmit={handleSaveCompetency} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Code *</label>
              <input
                type="text"
                required
                value={compForm.competencyCode}
                onChange={(e) => setCompForm({ ...compForm, competencyCode: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
                placeholder="COMP-01"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
              <select
                value={compForm.category}
                onChange={(e) => setCompForm({ ...compForm, category: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              >
                <option value="CORE">Core</option>
                <option value="LEADERSHIP">Leadership</option>
                <option value="FUNCTIONAL">Functional</option>
                <option value="BEHAVIORAL">Behavioral</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Competency Name *</label>
            <input
              type="text"
              required
              value={compForm.competencyName}
              onChange={(e) => setCompForm({ ...compForm, competencyName: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="e.g. Strategic Thinking & Vision"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description & Expected Behaviors</label>
            <textarea
              rows={3}
              value={compForm.description}
              onChange={(e) => setCompForm({ ...compForm, description: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="Observable indicators of this competency in practice"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsCompModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold"
            >
              Save Competency
            </button>
          </div>
        </form>
      </Modal>

      {/* Scale Modal */}
      <Modal
        isOpen={isScaleModalOpen}
        onClose={() => setIsScaleModalOpen(false)}
        title="Create Rating Scale"
        maxWidth="md"
      >
        <form onSubmit={handleSaveScale} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Scale Code *</label>
            <input
              type="text"
              required
              value={scaleForm.scaleCode}
              onChange={(e) => setScaleForm({ ...scaleForm, scaleCode: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
              placeholder="SCALE-5P"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Scale Name *</label>
            <input
              type="text"
              required
              value={scaleForm.scaleName}
              onChange={(e) => setScaleForm({ ...scaleForm, scaleName: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="e.g. Standard 5-Point Corporate Scale"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={scaleForm.description}
              onChange={(e) => setScaleForm({ ...scaleForm, description: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="Applies default 5 bands (Outstanding, Exceeds, Meets, Needs Improvement, Unsatisfactory)"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsScaleModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold"
            >
              Create Scale
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
