import React, { useState, useEffect } from 'react';
import {
  Settings,
  Save,
  CheckCircle2,
  Sliders,
  AlertCircle,
  Clock,
  Award,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingSettingRecord } from '../../types/training.ts';

export const TrainingSettingsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [settings, setSettings] = useState<TrainingSettingRecord | null>(null);
  const [formData, setFormData] = useState({
    passingScorePercentage: '75.00',
    annualTrainingHoursTarget: 40,
    certExpiryWarningDays: 45,
    allowSelfNomination: true,
    requireManagerApproval: true,
    defaultEvaluationScale: '5_POINT',
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const res = await authFetch(`/api/training/settings${compParam}`);
      if (res.ok) {
        const data: TrainingSettingRecord = await res.json();
        setSettings(data);
        if (data) {
          setFormData({
            passingScorePercentage: data.passingScorePercentage || '75.00',
            annualTrainingHoursTarget: data.annualTrainingHoursTarget || 40,
            certExpiryWarningDays: data.certExpiryWarningDays || 45,
            allowSelfNomination: data.allowSelfNomination !== undefined ? data.allowSelfNomination : true,
            requireManagerApproval: data.requireManagerApproval !== undefined ? data.requireManagerApproval : true,
            defaultEvaluationScale: data.defaultEvaluationScale || '5_POINT',
          });
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, [currentCompany]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCompany) return;
    setIsSaving(true);
    setSaveSuccess(false);

    try {
      const res = await authFetch('/api/training/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: currentCompany.id,
          ...formData,
        }),
      });

      if (res.ok) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 4000);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save settings');
      }
    } catch (err: any) {
      alert(err.message || 'Error occurred');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Settings className="w-5 h-5 text-indigo-600" />
            Training Policies & Governance Settings
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure global pass thresholds, compliance expiry advance warning windows, and approval workflows.
          </p>
        </div>

        <button
          onClick={handleSubmit}
          disabled={isSaving}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Save className="w-4 h-4" />
          {isSaving ? 'Saving Policies...' : 'Save Settings'}
        </button>
      </div>

      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          Training system policies and thresholds saved successfully!
        </div>
      )}

      {/* Settings Form */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs max-w-2xl space-y-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
              <Award className="w-4 h-4 text-indigo-600" />
              Certification & Assessment Thresholds
            </h3>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Passing Score Threshold (%)
                </label>
                <input
                  type="number"
                  min="50"
                  max="100"
                  value={formData.passingScorePercentage}
                  onChange={(e) => setFormData({ ...formData, passingScorePercentage: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Minimum post-test score required to issue certification
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Annual Training Hours Target
                </label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={formData.annualTrainingHoursTarget}
                  onChange={(e) =>
                    setFormData({ ...formData, annualTrainingHoursTarget: Number(e.target.value) })
                  }
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Mandatory continuous learning target per employee per year
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Certificate Expiry Advance Warning Window (Days)
              </label>
              <input
                type="number"
                min="7"
                max="180"
                value={formData.certExpiryWarningDays}
                onChange={(e) =>
                  setFormData({ ...formData, certExpiryWarningDays: Number(e.target.value) })
                }
                className="w-full max-w-xs px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
              />
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Number of days prior to certificate expiration to trigger dashboard alert badges
              </span>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
              <Shield className="w-4 h-4 text-indigo-600" />
              Enrollment & Workflow Rules
            </h3>

            <div className="space-y-3">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.allowSelfNomination}
                  onChange={(e) => setFormData({ ...formData, allowSelfNomination: e.target.checked })}
                  className="w-4 h-4 text-indigo-600 rounded"
                />
                <div>
                  <span className="text-xs font-bold text-slate-800">Allow Employee Self-Nomination</span>
                  <p className="text-[11px] text-slate-500">
                    Employees can browse scheduled training sessions and submit self-enrollment requests.
                  </p>
                </div>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.requireManagerApproval}
                  onChange={(e) => setFormData({ ...formData, requireManagerApproval: e.target.checked })}
                  className="w-4 h-4 text-indigo-600 rounded"
                />
                <div>
                  <span className="text-xs font-bold text-slate-800">Require Direct Manager Approval</span>
                  <p className="text-[11px] text-slate-500">
                    Self-enrollments and external courses require explicit line supervisor endorsement.
                  </p>
                </div>
              </label>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
