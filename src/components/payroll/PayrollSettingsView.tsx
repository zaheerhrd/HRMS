import React, { useState, useEffect } from 'react';
import {
  Settings,
  Save,
  CheckCircle2,
  Clock,
  Calendar,
  DollarSign,
  ShieldCheck,
  Percent,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { PayrollSettingsData } from '../../types/payroll.ts';

export const PayrollSettingsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [settings, setSettings] = useState<PayrollSettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const fetchSettings = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/payroll/settings?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setSettings({
          ...data,
          exemptCashSalaryFromIncomeTax: data.exemptCashSalaryFromIncomeTax !== false,
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, [selectedCompany]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const companyIdToUse = selectedCompany?.id || settings?.companyId;
    if (!companyIdToUse || !settings) {
      setSaveError('No company selected. Please select a company before saving settings.');
      return;
    }
    try {
      setIsSaving(true);
      setSaveError(null);
      const res = await authFetch('/api/payroll/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, companyId: companyIdToUse }),
      });
      if (res.ok) {
        const updated = await res.json();
        setSettings(updated);
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3500);
      } else {
        const errData = await res.json().catch(() => ({}));
        setSaveError(errData.error || `Failed to save payroll settings (status ${res.status})`);
      }
    } catch (err: any) {
      console.error(err);
      setSaveError(err.message || 'An error occurred while saving payroll settings.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!settings) {
    return <div className="p-8 text-center text-slate-400">Loading payroll configuration settings...</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex justify-between items-center border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Payroll Calculation & Policy Settings</h2>
          <p className="text-sm text-slate-500">
            Configure statutory policies, overtime multipliers, attendance deduction rules, and currency parameters
          </p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 shadow-xs animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Configuration saved successfully
          </div>
        )}
        {saveError && (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-200 shadow-xs animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /> {saveError}
          </div>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* SECTION 1: LWP & ATTENDANCE DEDUCTION RULES */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-600" /> Leave Without Pay (LWP) & Absence Calculation
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                LWP Deduction Formula *
              </label>
              <select
                value={settings.lwpDeductionFormula}
                onChange={(e) => setSettings({ ...settings, lwpDeductionFormula: e.target.value as any })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              >
                <option value="CALENDAR_DAYS">Actual Calendar Days in Month (28 - 31 days)</option>
                <option value="FIXED_30_DAYS">Fixed 30 Days Standard (Gross Salary / 30)</option>
                <option value="WORKING_DAYS">Working Days Only (Excluding weekly offs / holidays)</option>
              </select>
              <span className="text-[11px] text-slate-400 block mt-1">
                Per-day salary deduction basis applied to approved LWP leaves.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Late Arrival Grace Count
              </label>
              <input
                type="number"
                min="0"
                value={settings.lateDeductionGraceCount}
                onChange={(e) => setSettings({ ...settings, lateDeductionGraceCount: Number(e.target.value) })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
              <span className="text-[11px] text-slate-400 block mt-1">
                Number of late arrivals permitted per month before deduction is triggered.
              </span>
            </div>

            <div className="md:col-span-2 pt-2 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Missing Attendance Logs Policy *
              </label>
              <select
                value={settings.missingAttendancePolicy || 'ASSUME_PRESENT_WITH_WARNING'}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    missingAttendancePolicy: e.target.value as any,
                  })
                }
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              >
                <option value="ASSUME_PRESENT_WITH_WARNING">
                  Option B: Assume 100% Present with Warning (Attach audit flag & alert HR in review)
                </option>
                <option value="ZERO_PAY_ON_MISSING_ATTENDANCE">
                  Option A: Zero Pay on Missing Attendance (Halt pay, mark 0 worked days, require log import)
                </option>
              </select>
              <span className="text-[11px] text-slate-400 block mt-1">
                Determines how the payroll calculation engine handles employees who have zero daily attendance logs in the period.
              </span>
            </div>
          </div>
        </div>

        {/* SECTION 2: OVERTIME CALCULATION RULES */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-600" /> Overtime Payment Rates & Base
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">OT Base Salary</label>
              <select
                value={settings.overtimeBaseComponent}
                onChange={(e) => setSettings({ ...settings, overtimeBaseComponent: e.target.value as any })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              >
                <option value="GROSS_SALARY">Gross Salary Base</option>
                <option value="BASIC_ONLY">Basic Salary Only</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Normal Working Day (x)</label>
              <input
                type="number"
                step="0.1"
                value={settings.overtimeNormalMultiplier}
                onChange={(e) => setSettings({ ...settings, overtimeNormalMultiplier: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Weekly Off / Rest Day (x)</label>
              <input
                type="number"
                step="0.1"
                value={settings.overtimeRestDayMultiplier}
                onChange={(e) => setSettings({ ...settings, overtimeRestDayMultiplier: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Public Holiday (x)</label>
              <input
                type="number"
                step="0.1"
                value={settings.overtimeHolidayMultiplier}
                onChange={(e) => setSettings({ ...settings, overtimeHolidayMultiplier: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
          </div>
        </div>

        {/* SECTION 3: STATUTORY FUNDS TOGGLES */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Statutory Deductions Activation
          </h3>

          <div className="space-y-3">
            <label className="flex items-center gap-3 p-3 rounded-lg border border-slate-100 hover:bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enableIncomeTax}
                onChange={(e) => setSettings({ ...settings, enableIncomeTax: e.target.checked })}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <span className="text-sm font-semibold text-slate-800 block">Automatic Pakistan Income Tax Calculation</span>
                <span className="text-xs text-slate-500">
                  Calculates progressive monthly tax deduction using active tax slabs on taxable earnings.
                </span>
              </div>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-lg border border-slate-100 hover:bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enableEobi}
                onChange={(e) => setSettings({ ...settings, enableEobi: e.target.checked })}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <span className="text-sm font-semibold text-slate-800 block">EOBI Pension Contribution</span>
                <span className="text-xs text-slate-500">
                  Deducts 1% employee contribution and computes 5% matching employer contribution based on minimum wage.
                </span>
              </div>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-lg border border-slate-100 hover:bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enablePessi}
                onChange={(e) => setSettings({ ...settings, enablePessi: e.target.checked })}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <span className="text-sm font-semibold text-slate-800 block">PESSI Social Security Contribution</span>
                <span className="text-xs text-slate-500">
                  Computes 6% employer social security health fund for employees earning up to statutory ceiling.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50/70 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={settings.exemptCashSalaryFromIncomeTax !== false}
                onChange={(e) =>
                  setSettings({ ...settings, exemptCashSalaryFromIncomeTax: e.target.checked })
                }
                className="w-4 h-4 mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <span className="text-sm font-semibold text-slate-800 block">
                  Exempt &quot;Cash&quot; Salary Payment Method from Income Tax
                </span>
                <span className="text-xs text-slate-600 block mt-0.5">
                  If Salary Disbursement / Payment Method is &quot;Cash&quot;, Income Tax will not be calculated or deducted in salary (Rs. 0).
                </span>
                {!settings.enableIncomeTax && (
                  <span className="text-[11px] text-amber-700 font-medium block mt-1">
                    Note: Master Automatic Pakistan Income Tax Calculation above is currently disabled.
                  </span>
                )}
              </div>
            </label>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex flex-col sm:flex-row justify-end items-center gap-3 pt-4">
          {savedSuccess && (
            <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4" /> Settings updated successfully!
            </span>
          )}
          {saveError && (
            <span className="flex items-center gap-1 text-xs font-semibold text-rose-600 animate-in fade-in">
              <AlertCircle className="w-4 h-4" /> {saveError}
            </span>
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-6 py-2.5 rounded-lg text-sm font-bold shadow-xs cursor-pointer transition-colors"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isSaving ? 'Saving Settings...' : 'Save Payroll Settings'}
          </button>
        </div>
      </form>
    </div>
  );
};
