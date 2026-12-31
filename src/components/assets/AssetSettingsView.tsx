import React, { useState, useEffect } from 'react';
import {
  Settings,
  Save,
  CheckCircle2,
  AlertCircle,
  Tag,
  ShieldCheck,
  Bell,
  UserCheck,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AssetSettings } from '../../types/asset.ts';

export const AssetSettingsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [settings, setSettings] = useState<Partial<AssetSettings>>({
    assetTagPrefix: 'AST-',
    warrantyExpiryAlertDays: 30,
    requireEmployeeAcknowledgement: true,
    requireClearanceForExit: true,
    allowSelfServiceReporting: true,
    autoBlockDisposedAssets: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchSettings = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/assets/settings?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        if (data) {
          setSettings(data);
        }
      }
    } catch (err) {
      console.error('Error fetching asset settings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, [selectedCompany]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    try {
      setSaving(true);
      setMessage(null);
      const res = await authFetch('/api/assets/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          ...settings,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setSettings(updated);
        setMessage({ text: 'Asset settings updated successfully!', type: 'success' });
      } else {
        const err = await res.json();
        setMessage({ text: err.error || 'Failed to save settings', type: 'error' });
      }
    } catch (err: any) {
      setMessage({ text: err.message || 'Error occurred while saving settings', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Asset & Property Control Settings
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure corporate numbering schemes, mandatory handover acknowledgements, and HR exit clearance policies.
            </p>
          </div>
        </div>
      </div>

      {message && (
        <div
          className={`p-4 rounded-xl flex items-center gap-2.5 text-xs font-semibold ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Settings Form */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-6">
          <h3 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-2">
            <Tag className="w-4 h-4 text-indigo-600" />
            Asset Tagging & Sequence Rules
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Asset Tag Prefix
              </label>
              <input
                type="text"
                value={settings.assetTagPrefix || ''}
                onChange={(e) => setSettings({ ...settings, assetTagPrefix: e.target.value })}
                placeholder="e.g. AST-, LAP-, VEH-"
                className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 font-mono uppercase focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                required
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Auto-assigned barcode prefix for newly registered property units.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Warranty Expiry Alert Window (Days)
              </label>
              <input
                type="number"
                min="7"
                max="365"
                value={settings.warrantyExpiryAlertDays || 30}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    warrantyExpiryAlertDays: parseInt(e.target.value, 10) || 30,
                  })
                }
                className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                required
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Days in advance to highlight expiring hardware warranties on dashboard.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-6">
          <h3 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Governance, Compliance & Exit Clearance
          </h3>

          <div className="space-y-4">
            <label className="flex items-start gap-3 p-3.5 bg-slate-50 hover:bg-slate-100/80 rounded-xl cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={!!settings.requireEmployeeAcknowledgement}
                onChange={(e) =>
                  setSettings({ ...settings, requireEmployeeAcknowledgement: e.target.checked })
                }
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="text-xs font-bold text-slate-800">
                  Mandatory Employee Acceptance & Sign-off
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Employees must digitally acknowledge receipt and physical condition of company laptops, vehicles, and SIM cards before custody activates.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 bg-slate-50 hover:bg-slate-100/80 rounded-xl cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={!!settings.requireClearanceForExit}
                onChange={(e) =>
                  setSettings({ ...settings, requireClearanceForExit: e.target.checked })
                }
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="text-xs font-bold text-slate-800">
                  Strict HR Exit Clearance Lock
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Blocks Final Settlement (Gratuity/Leave Encashment) in Payroll until 100% of issued company assets are surrendered or accounted for.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 bg-slate-50 hover:bg-slate-100/80 rounded-xl cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={!!settings.allowSelfServiceReporting}
                onChange={(e) =>
                  setSettings({ ...settings, allowSelfServiceReporting: e.target.checked })
                }
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="text-xs font-bold text-slate-800">
                  Self-Service Damage & Loss Reporting
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Allows employees to report stolen property, cracked screens, or malfunctioning machinery directly through self-service portals.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 bg-slate-50 hover:bg-slate-100/80 rounded-xl cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={!!settings.autoBlockDisposedAssets}
                onChange={(e) =>
                  setSettings({ ...settings, autoBlockDisposedAssets: e.target.checked })
                }
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="text-xs font-bold text-slate-800">
                  Auto-Retire Scrapped & Disposed Units
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Permanently disallow re-assignment or transfer of assets categorized as Scrapped, Sold, or Lost.
                </p>
              </div>
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={fetchSettings}
            className="flex items-center gap-1.5 px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving Changes...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
};
