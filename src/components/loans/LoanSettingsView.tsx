import React, { useState, useEffect } from 'react';
import {
  Settings,
  Save,
  CheckCircle2,
  AlertCircle,
  Tag,
  ShieldCheck,
  Percent,
  Calendar,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LoanSettings } from '../../types/loan.ts';

export const LoanSettingsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [settings, setSettings] = useState<LoanSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fetchSettings = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/loans/settings?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setSettings(data);
      }
    } catch (err) {
      console.error('Error fetching loan settings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, [selectedCompany]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !settings) return;
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      const res = await authFetch('/api/loans/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          loanNumberPrefix: settings.loanNumberPrefix,
          advanceNumberPrefix: settings.advanceNumberPrefix,
          autoDeductInPayroll: settings.autoDeductInPayroll,
          allowEarlySettlement: settings.allowEarlySettlement,
          notifyOnInstallmentDue: settings.notifyOnInstallmentDue,
          notifyDaysBeforeDue: settings.notifyDaysBeforeDue,
          blockSalaryProcessingIfDispute: settings.blockSalaryProcessingIfDispute,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update loan settings');
      }

      setSuccessMsg('Loan configuration & policies saved successfully');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) {
    return (
      <div className="bg-white p-12 text-center text-slate-500 rounded-2xl border">
        Loading loan configuration settings...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Loan & Advance Settings</h2>
          <p className="text-sm text-slate-500 mt-1">
            Configure system-wide identifiers, payroll deduction synchronization, and notification rules.
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Identifier Prefixes */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Tag className="w-4 h-4 text-emerald-600" />
            Numbering Prefixes
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Loan Code Prefix
              </label>
              <input
                type="text"
                value={settings.loanNumberPrefix || 'LON-'}
                onChange={(e) => setSettings({ ...settings, loanNumberPrefix: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Salary Advance Prefix
              </label>
              <input
                type="text"
                value={settings.advanceNumberPrefix || 'ADV-'}
                onChange={(e) => setSettings({ ...settings, advanceNumberPrefix: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Toggles & Compliance Rules */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-600" />
            Payroll & Settlement Integration Rules
          </h3>
          <div className="space-y-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoDeductInPayroll}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    autoDeductInPayroll: e.target.checked,
                  })
                }
                className="w-4 h-4 text-emerald-600 rounded-md focus:ring-emerald-500"
              />
              <span className="text-sm font-medium text-slate-800">
                Automatically sync loan installment deductions to authoritative Payroll module
              </span>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allowEarlySettlement}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    allowEarlySettlement: e.target.checked,
                  })
                }
                className="w-4 h-4 text-emerald-600 rounded-md focus:ring-emerald-500"
              />
              <span className="text-sm font-medium text-slate-800">
                Allow early foreclosure & lump-sum pre-settlement of active loans
              </span>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.blockSalaryProcessingIfDispute}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    blockSalaryProcessingIfDispute: e.target.checked,
                  })
                }
                className="w-4 h-4 text-emerald-600 rounded-md focus:ring-emerald-500"
              />
              <span className="text-sm font-medium text-slate-800">
                Hold installment deduction if loan is under audit dispute
              </span>
            </label>
          </div>
        </div>

        {/* Reminders */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-600" />
            Installment Due Alerts
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Notify Days Before Due Date
              </label>
              <input
                type="number"
                min="1"
                max="30"
                value={settings.notifyDaysBeforeDue || 5}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    notifyDaysBeforeDue: parseInt(e.target.value) || 5,
                  })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded-xl transition shadow-xs disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
};
