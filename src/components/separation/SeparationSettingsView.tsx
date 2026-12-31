import React, { useState, useEffect } from 'react';
import {
  Settings,
  Shield,
  Layers,
  Save,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Clock,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';

export const SeparationSettingsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [defaultNoticeProbation, setDefaultNoticeProbation] = useState(15);
  const [defaultNoticeConfirmed, setDefaultNoticeConfirmed] = useState(30);
  const [defaultNoticeExecutive, setDefaultNoticeExecutive] = useState(60);
  const [superannuationAge, setSuperannuationAge] = useState(60);
  const [allowEarlyReleaseWaiver, setAllowEarlyReleaseWaiver] = useState(true);
  const [requireAllClearancesBeforeSettlement, setRequireAllClearancesBeforeSettlement] = useState(true);
  const [leaveEncashmentFormula, setLeaveEncashmentFormula] = useState('BASIC_DIV_30');

  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, [selectedCompanyId]);

  const fetchSettings = async () => {
    try {
      const res = await authFetch(`/api/separation/settings${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ''}`);
      if (res.ok) {
        const json = await res.json();
        const s = json.data;
        if (s) {
          setDefaultNoticeProbation(s.defaultNoticeProbationDays || 15);
          setDefaultNoticeConfirmed(s.defaultNoticeConfirmedDays || 30);
          setDefaultNoticeExecutive(s.defaultNoticeExecutiveDays || 60);
          setSuperannuationAge(s.defaultRetirementAge || 60);
          setAllowEarlyReleaseWaiver(s.allowNoticeWaiver ?? true);
          setRequireAllClearancesBeforeSettlement(s.requireClearanceBeforeSettlement ?? true);
          setLeaveEncashmentFormula(s.leaveEncashmentBasis || 'BASIC_DIV_30');
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setSavedSuccess(false);
      await authFetch('/api/separation/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompanyId || null,
          defaultNoticeProbationDays: defaultNoticeProbation,
          defaultNoticeConfirmedDays: defaultNoticeConfirmed,
          defaultNoticeExecutiveDays: defaultNoticeExecutive,
          defaultRetirementAge: superannuationAge,
          allowNoticeWaiver: allowEarlyReleaseWaiver,
          requireClearanceBeforeSettlement: requireAllClearancesBeforeSettlement,
          leaveEncashmentBasis: leaveEncashmentFormula,
        }),
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl animate-in fade-in duration-150">
      <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <h3 className="font-bold text-slate-800 text-sm">Separation Policies & Governance Settings</h3>
          <p className="text-xs text-slate-500">
            Define contractual notice standards, superannuation age limits, leave encashment formulas, and clearance prerequisites
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {savedSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Separation settings saved and updated across organizational master!</span>
          </div>
        )}

        {/* 1. Notice Periods Policy */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            1. Contractual Notice Period Policies (Days)
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-700 font-medium mb-1">
                Probationary Employees
              </label>
              <input
                type="number"
                min={0}
                max={90}
                value={defaultNoticeProbation}
                onChange={(e) => setDefaultNoticeProbation(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Standard: 15 Days</span>
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1">
                Confirmed Staff / Permanent
              </label>
              <input
                type="number"
                min={0}
                max={180}
                value={defaultNoticeConfirmed}
                onChange={(e) => setDefaultNoticeConfirmed(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Standard: 30 Days (1 Month)</span>
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1">
                Executive / Senior Management
              </label>
              <input
                type="number"
                min={0}
                max={180}
                value={defaultNoticeExecutive}
                onChange={(e) => setDefaultNoticeExecutive(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Standard: 60 - 90 Days</span>
            </div>
          </div>
        </div>

        {/* 2. Superannuation & Clearance Prerequisites */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            2. Retirement & Settlement Rules
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-slate-700 font-medium mb-1">
                Superannuation / Retirement Age (Years)
              </label>
              <input
                type="number"
                min={50}
                max={75}
                value={superannuationAge}
                onChange={(e) => setSuperannuationAge(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Institutional standard: 60 Years</span>
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1">
                Leave Encashment Formula Basis
              </label>
              <select
                value={leaveEncashmentFormula}
                onChange={(e) => setLeaveEncashmentFormula(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
              >
                <option value="BASIC_DIV_30">Basic Salary / 30 Days</option>
                <option value="GROSS_DIV_30">Gross Salary / 30 Days</option>
                <option value="BASIC_DIV_26">Basic Salary / 26 Working Days</option>
                <option value="GROSS_DIV_26">Gross Salary / 26 Working Days</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 pt-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={requireAllClearancesBeforeSettlement}
                onChange={(e) => setRequireAllClearancesBeforeSettlement(e.target.checked)}
                className="rounded text-amber-600 focus:ring-amber-500"
              />
              <span className="font-medium">
                Mandatory Clearance: Require all 8 departmental clearances before final settlement disbursement approval
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={allowEarlyReleaseWaiver}
                onChange={(e) => setAllowEarlyReleaseWaiver(e.target.checked)}
                className="rounded text-amber-600 focus:ring-amber-500"
              />
              <span className="font-medium">
                Allow Notice Shortfall Waiver without financial recovery when approved by Managing Director / Board
              </span>
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer shadow-xs"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save Separation Policies</span>
          </button>
        </div>
      </form>
    </div>
  );
};
