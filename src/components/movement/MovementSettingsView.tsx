import React, { useState, useEffect } from 'react';
import {
  Settings,
  Save,
  CheckCircle2,
  Sliders,
  AlertCircle,
  Clock,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { MovementSettingsConfig } from '../../types/movement.ts';

export const MovementSettingsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [settings, setSettings] = useState<MovementSettingsConfig>({
    companyId: '',
    requireHodApproval: true,
    requireHrApproval: true,
    requireManagementApprovalForPromotions: true,
    allowSelfRequest: false,
    maxTemporaryAssignmentMonths: 6,
    autoExpireTemporaryAssignments: true,
    defaultHandoverDays: 14,
    notificationEmails: '',
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (!selectedCompanyId) return;
    const fetchSettings = async () => {
      try {
        setLoading(true);
        const res = await authFetch(`/api/movement/settings?companyId=${selectedCompanyId}`);
        if (res.ok) {
          const data = await res.json();
          setSettings(data);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, [selectedCompanyId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId) return;
    try {
      setSaving(true);
      const res = await authFetch('/api/movement/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...settings,
          companyId: selectedCompanyId,
        }),
      });
      if (res.ok) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    } catch (err) {
      console.error(err);
      alert('Error updating movement settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Movement & Career Policy Settings</h2>
        <p className="text-xs text-slate-500">
          Configure approval tiers, governance controls, temporary duty durations, and notification routing
        </p>
      </div>

      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span className="font-bold">Settings successfully updated and applied.</span>
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6 text-xs">
        {/* Approval Workflow Rules */}
        <div>
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigo-600" />
            <span>Multi-Tier Approval Mandates</span>
          </h3>

          <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200/80">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-bold text-slate-800 block">Department Head (HOD) Sign-Off</span>
                <span className="text-[11px] text-slate-500">
                  Require departing and receiving department head approvals for cross-department movements
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.requireHodApproval}
                onChange={(e) => setSettings({ ...settings, requireHodApproval: e.target.checked })}
                className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <div>
                <span className="font-bold text-slate-800 block">Human Resources Verification</span>
                <span className="text-[11px] text-slate-500">
                  Mandatory HR policy, grade band compatibility, and compensation validation
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.requireHrApproval}
                onChange={(e) => setSettings({ ...settings, requireHrApproval: e.target.checked })}
                className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <div>
                <span className="font-bold text-slate-800 block">Executive Management Approval for Promotions</span>
                <span className="text-[11px] text-slate-500">
                  Require executive committee sign-off on promotions and salary revisions above standard increments
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.requireManagementApprovalForPromotions}
                onChange={(e) =>
                  setSettings({ ...settings, requireManagementApprovalForPromotions: e.target.checked })
                }
                className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Temporary Duty Controls */}
        <div>
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" />
            <span>Temporary Duty & Acting Position Limits</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200/80">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Max Temporary Assignment Tenure (Months)
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={settings.maxTemporaryAssignmentMonths}
                onChange={(e) =>
                  setSettings({ ...settings, maxTemporaryAssignmentMonths: Number(e.target.value) })
                }
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                Standard corporate cap before permanent reassignment review is triggered
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Default Handover Period (Days)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={settings.defaultHandoverDays}
                onChange={(e) => setSettings({ ...settings, defaultHandoverDays: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                Allowed transitional buffer between origin and destination postings
              </span>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-4 border-t border-slate-100">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-md transition-colors cursor-pointer flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
