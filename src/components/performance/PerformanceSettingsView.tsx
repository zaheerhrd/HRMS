import React, { useState, useEffect } from 'react';
import {
  Settings,
  Save,
  CheckCircle2,
  AlertCircle,
  Shield,
  Sliders,
  Scale,
  Sparkles,
  Award,
  Plus,
  Trash2,
  Edit3,
  Percent,
  TrendingUp,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { PerformanceSettings, PerformanceIncrementSlab } from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';

export const PerformanceSettingsView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const [formData, setFormData] = useState<PerformanceSettings>({
    id: '',
    companyId: '',
    defaultCycleType: 'ANNUAL',
    allowSelfAppraisal: true,
    requireHodReview: true,
    allowGoalCascading: true,
    enforce100PercentWeight: true,
    minPassingScore: '60.00',
    pipTriggerScore: '50.00',
  });

  // Increment Slabs state
  const [slabs, setSlabs] = useState<PerformanceIncrementSlab[]>([]);
  const [loadingSlabs, setLoadingSlabs] = useState(false);
  const [isSlabModalOpen, setIsSlabModalOpen] = useState(false);
  const [editingSlab, setEditingSlab] = useState<PerformanceIncrementSlab | null>(null);
  const [slabFormData, setSlabFormData] = useState({
    slabName: '',
    minScore: '0.00',
    maxScore: '100.00',
    incrementPercentage: '10.00',
    ratingLabel: 'Meets Expectations',
    allowPromotion: false,
    description: '',
  });

  const fetchSettings = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/performance/settings?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        if (data) {
          setFormData(data);
        }
      }
    } catch (err) {
      console.error('Error fetching performance settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSlabs = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoadingSlabs(true);
      const res = await fetch(`/api/performance/increment-slabs?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setSlabs(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching increment slabs:', err);
    } finally {
      setLoadingSlabs(false);
    }
  };

  useEffect(() => {
    if (selectedCompany?.id) {
      fetchSettings();
      fetchSlabs();
    }
  }, [selectedCompany?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?.id) return;

    try {
      setSaving(true);
      const res = await fetch('/api/performance/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          companyId: selectedCompany.id,
        }),
      });

      if (res.ok) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 4000);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update settings');
      }
    } catch (err) {
      console.error('Error saving settings:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenAddSlab = () => {
    setEditingSlab(null);
    setSlabFormData({
      slabName: '',
      minScore: '0.00',
      maxScore: '100.00',
      incrementPercentage: '10.00',
      ratingLabel: 'Meets Expectations',
      allowPromotion: false,
      description: '',
    });
    setIsSlabModalOpen(true);
  };

  const handleOpenEditSlab = (slab: PerformanceIncrementSlab) => {
    setEditingSlab(slab);
    setSlabFormData({
      slabName: slab.slabName,
      minScore: String(slab.minScore),
      maxScore: String(slab.maxScore),
      incrementPercentage: String(slab.incrementPercentage),
      ratingLabel: slab.ratingLabel,
      allowPromotion: Boolean(slab.allowPromotion),
      description: slab.description || '',
    });
    setIsSlabModalOpen(true);
  };

  const handleSaveSlab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?.id) return;

    try {
      const url = editingSlab
        ? `/api/performance/increment-slabs/${editingSlab.id}`
        : '/api/performance/increment-slabs';
      const method = editingSlab ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...slabFormData,
          companyId: selectedCompany.id,
        }),
      });

      if (res.ok) {
        setIsSlabModalOpen(false);
        await fetchSlabs();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save slab');
      }
    } catch (err) {
      console.error('Error saving slab:', err);
    }
  };

  const handleDeleteSlab = async (id: string) => {
    if (!confirm('Are you sure you want to delete this increment slab?')) return;
    try {
      const res = await fetch(`/api/performance/increment-slabs/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchSlabs();
      } else {
        alert('Failed to delete slab');
      }
    } catch (err) {
      console.error('Error deleting slab:', err);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div>
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Settings className="w-5 h-5 text-purple-600" />
          Performance Management Global Settings & Rules
        </h2>
        <p className="text-xs text-slate-500">
          Configure organizational performance policies, minimum thresholds, and tentative/approved merit increment slabs
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>Performance settings successfully updated and saved!</span>
        </div>
      )}

      {/* 1. Core Policies & Workflow Form */}
      <form onSubmit={handleSubmit} className="space-y-6 bg-white rounded-xl border border-slate-200 p-6 shadow-2xs">
        {/* Core Policies */}
        <div className="space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2 border-b border-slate-100 pb-2">
            <Shield className="w-4 h-4 text-purple-600" />
            Core Appraisal Policies
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Cycle Cadence
              </label>
              <select
                value={formData.defaultCycleType}
                onChange={(e) => setFormData({ ...formData, defaultCycleType: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              >
                <option value="ANNUAL">Annual Performance Appraisal</option>
                <option value="HALF_YEARLY">Half-Yearly Review (Bi-Annual)</option>
                <option value="QUARTERLY">Quarterly OKR Review</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Minimum Passing Benchmark Score (%)
              </label>
              <input
                type="text"
                value={formData.minPassingScore}
                onChange={(e) => setFormData({ ...formData, minPassingScore: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                placeholder="60.00"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Automated PIP Trigger Score Benchmark (%)
              </label>
              <input
                type="text"
                value={formData.pipTriggerScore}
                onChange={(e) => setFormData({ ...formData, pipTriggerScore: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono text-rose-600 font-bold"
                placeholder="50.00"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                Scores below this trigger mandatory Performance Improvement Plan creation
              </span>
            </div>
          </div>
        </div>

        {/* Workflow Toggles */}
        <div className="space-y-4 pt-4 border-t border-slate-100">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-purple-600" />
            Stage Workflows & Strict Validation
          </h3>

          <div className="space-y-3">
            <label className="flex items-start gap-3 p-3 bg-slate-50/50 rounded-lg border border-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.allowSelfAppraisal}
                onChange={(e) => setFormData({ ...formData, allowSelfAppraisal: e.target.checked })}
                className="mt-0.5 rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  Enable Employee Self-Appraisal Stage
                </span>
                <span className="text-[11px] text-slate-500">
                  Allows employees to rate their own KRAs, goals, and competencies before supervisor review
                </span>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 bg-slate-50/50 rounded-lg border border-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.requireHodReview}
                onChange={(e) => setFormData({ ...formData, requireHodReview: e.target.checked })}
                className="mt-0.5 rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  Require Head of Department (HOD) Signoff
                </span>
                <span className="text-[11px] text-slate-500">
                  Reviews must be countersigned by the Department Head before finalization
                </span>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 bg-slate-50/50 rounded-lg border border-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.enforce100PercentWeight}
                onChange={(e) => setFormData({ ...formData, enforce100PercentWeight: e.target.checked })}
                className="mt-0.5 rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  Strict 100% Weight Enforcement
                </span>
                <span className="text-[11px] text-slate-500">
                  Prohibits saving scorecards unless section weights sum exactly to 100%
                </span>
              </div>
            </label>
          </div>
        </div>

        <div className="flex justify-end pt-4 border-t border-slate-100">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Performance Settings'}</span>
          </button>
        </div>
      </form>

      {/* 2. Merit Increment Policy & Slabs Matrix Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
              <Award className="w-4 h-4 text-purple-600" />
              Merit Increment Policy & Performance Slabs Matrix
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Define tentative or company-approved increment percentages mapped to appraisal score bands. These rules automate Salary Increment & Promotion recommendations upon appraisal completion.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAddSlab}
            className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs self-start sm:self-auto shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Policy Slab</span>
          </button>
        </div>

        {loadingSlabs ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading increment slabs...</div>
        ) : slabs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No increment slabs defined. Click "Add Policy Slab" above to set up policy rules.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-600 font-semibold uppercase text-2xs">
                  <th className="py-2.5 px-3">Score Bracket</th>
                  <th className="py-2.5 px-3">Slab Name & Label</th>
                  <th className="py-2.5 px-3 text-center">Merit Increment %</th>
                  <th className="py-2.5 px-3 text-center">Promotion Eligible</th>
                  <th className="py-2.5 px-3">Policy Note</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {slabs.map((slab) => {
                  const incNum = Number(slab.incrementPercentage);
                  return (
                    <tr key={slab.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-slate-800">
                        {Number(slab.minScore).toFixed(1)}% &ndash; {Number(slab.maxScore).toFixed(1)}%
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{slab.slabName}</div>
                        <span
                          className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            slab.ratingLabel === 'Outstanding'
                              ? 'bg-emerald-100 text-emerald-800'
                              : slab.ratingLabel === 'Exceeds Expectations'
                              ? 'bg-blue-100 text-blue-800'
                              : slab.ratingLabel === 'Meets Expectations'
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {slab.ratingLabel}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-mono">
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                            incNum > 15
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : incNum > 0
                              ? 'bg-purple-50 text-purple-700 border border-purple-200'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {incNum.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        {slab.allowPromotion ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            <TrendingUp className="w-3 h-3 text-emerald-600" />
                            Eligible
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Standard</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-500 max-w-xs truncate">
                        {slab.description || '—'}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditSlab(slab)}
                            className="p-1.5 hover:bg-slate-100 rounded text-slate-600 hover:text-purple-600 transition-colors"
                            title="Edit Slab"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSlab(slab.id)}
                            className="p-1.5 hover:bg-rose-50 rounded text-slate-400 hover:text-rose-600 transition-colors"
                            title="Delete Slab"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Add / Edit Increment Slab */}
      <Modal
        isOpen={isSlabModalOpen}
        onClose={() => setIsSlabModalOpen(false)}
        title={editingSlab ? `Edit Increment Slab: ${editingSlab.slabName}` : 'Add New Merit Increment Slab'}
        maxWidth="md"
      >
        <form onSubmit={handleSaveSlab} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Slab Name / Designation *
            </label>
            <input
              type="text"
              required
              value={slabFormData.slabName}
              onChange={(e) => setSlabFormData({ ...slabFormData, slabName: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              placeholder="e.g. Exceeds Expectations Tier"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Min Score Benchmark (%) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                value={slabFormData.minScore}
                onChange={(e) => setSlabFormData({ ...slabFormData, minScore: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                placeholder="66.00"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Max Score Benchmark (%) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                value={slabFormData.maxScore}
                onChange={(e) => setSlabFormData({ ...slabFormData, maxScore: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                placeholder="75.00"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Recommended Increment (%) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                value={slabFormData.incrementPercentage}
                onChange={(e) => setSlabFormData({ ...slabFormData, incrementPercentage: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono font-bold text-purple-700"
                placeholder="15.00"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Performance Rating Label *
              </label>
              <select
                value={slabFormData.ratingLabel}
                onChange={(e) => setSlabFormData({ ...slabFormData, ratingLabel: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              >
                <option value="Outstanding">Outstanding (Grade A+)</option>
                <option value="Exceeds Expectations">Exceeds Expectations (Grade A)</option>
                <option value="Meets Expectations">Meets Expectations (Grade B)</option>
                <option value="Needs Improvement">Needs Improvement (Grade C)</option>
                <option value="Unsatisfactory">Unsatisfactory (Grade D)</option>
              </select>
            </div>
          </div>

          <div className="p-3 bg-purple-50/60 rounded-lg border border-purple-100">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-purple-900">
              <input
                type="checkbox"
                checked={slabFormData.allowPromotion}
                onChange={(e) => setSlabFormData({ ...slabFormData, allowPromotion: e.target.checked })}
                className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
              />
              <span>Enable Automatic Fast-Track Promotion Eligibility</span>
            </label>
            <p className="text-[10px] text-purple-700/80 mt-1 pl-6">
              Employees achieving scores within this bracket will be proposed for title promotion in the pipeline.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Policy Description / Justification Note
            </label>
            <textarea
              rows={2}
              value={slabFormData.description}
              onChange={(e) => setSlabFormData({ ...slabFormData, description: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="e.g. Score 66% to 75% receives 15% merit increment for strong operational results."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsSlabModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold"
            >
              Save Slab Policy
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
