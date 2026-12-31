import React, { useState } from 'react';
import { Settings, Save, Shield, Clock, CheckCircle2 } from 'lucide-react';

export const DisciplineSettingsView: React.FC = () => {
  const [responseDays, setResponseDays] = useState(7);
  const [investigationDays, setInvestigationDays] = useState(14);
  const [appealDays, setAppealDays] = useState(15);
  const [warningMonths, setWarningMonths] = useState(6);
  const [finalWarningMonths, setFinalWarningMonths] = useState(12);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl shadow-xs">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Settings className="w-4 h-4 text-indigo-400" />
          <span>Discipline Policy & SLA Parameters</span>
        </h3>
        <p className="text-xs text-slate-400">Configure global procedural time limits, warning expirations, and appeal timelines</p>
      </div>

      <form onSubmit={handleSave} className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6 shadow-xs">
        <div className="space-y-4">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Procedural Time Limits</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Show Cause Response Window (Days)
              </label>
              <input
                type="number"
                min={3}
                max={30}
                value={responseDays}
                onChange={(e) => setResponseDays(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Default deadline for employee reply</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Investigation Period (Days)
              </label>
              <input
                type="number"
                min={7}
                max={60}
                value={investigationDays}
                onChange={(e) => setInvestigationDays(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Target duration for formal inquiry</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Appeal Window (Days)
              </label>
              <input
                type="number"
                min={5}
                max={45}
                value={appealDays}
                onChange={(e) => setAppealDays(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Statutory right of appeal timeframe</span>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800 space-y-4">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Sanction Validity Periods</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Written Warning Validity (Months)
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={warningMonths}
                onChange={(e) => setWarningMonths(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">After which the warning automatically lapses</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Final Written Warning Validity (Months)
              </label>
              <input
                type="number"
                min={1}
                max={36}
                value={finalWarningMonths}
                onChange={(e) => setFinalWarningMonths(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Strict observation duration</span>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
          {saved ? (
            <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Settings updated successfully!
            </span>
          ) : <span />}
          <button
            type="submit"
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Save className="w-4 h-4" />
            <span>Save Configuration</span>
          </button>
        </div>
      </form>
    </div>
  );
};
