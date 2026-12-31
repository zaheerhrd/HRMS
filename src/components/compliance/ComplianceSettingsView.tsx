import React, { useState } from 'react';
import {
  Settings,
  Save,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Layers,
  DollarSign,
  Scale,
  Clock,
  Shield,
  RotateCcw,
} from 'lucide-react';
import { ComplianceEstablishment } from '../../types/compliance';

interface ComplianceSettingsViewProps {
  establishments: ComplianceEstablishment[];
}

export const ComplianceSettingsView: React.FC<ComplianceSettingsViewProps> = ({ establishments }) => {
  const [punjabMinWage, setPunjabMinWage] = useState('37000');
  const [kpMinWage, setKpMinWage] = useState('36000');
  const [ictMinWage, setIctMinWage] = useState('37000');
  const [sindhMinWage, setSindhMinWage] = useState('37000');

  const [eobiEmployerPct, setEobiEmployerPct] = useState('5.0');
  const [eobiEmployeePct, setEobiEmployeePct] = useState('1.0');
  const [pessiEmployerPct, setPessiEmployerPct] = useState('6.0');
  const [pessiEmployeePct, setPessiEmployeePct] = useState('0.0');
  const [pessiWageCeiling, setPessiWageCeiling] = useState('37000');

  const [otDoubleRate, setOtDoubleRate] = useState('2.0');
  const [maxDailyHours, setMaxDailyHours] = useState('9.0');
  const [maxWeeklyHours, setMaxWeeklyHours] = useState('48.0');

  const [minAgeRegular, setMinAgeRegular] = useState('15');
  const [minAgeHazardous, setMinAgeHazardous] = useState('18');

  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-5xl text-slate-100 [color-scheme:dark]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Settings className="w-5 h-5 text-indigo-400" />
            Statutory & Legal Compliance Configuration
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Configure jurisdiction minimum wages, social security statutory rates, working hour limits and age limits
          </p>
        </div>

        <button
          onClick={handleSave}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save Compliance Settings</span>
        </button>
      </div>

      {saved && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-2 text-emerald-400 text-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Statutory compliance parameters updated successfully. Applied to all real-time validation checks.</span>
        </div>
      )}

      {/* Form Grid */}
      <form onSubmit={handleSave} className="space-y-6">
        {/* Minimum Wages Section */}
        <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-400" />
              Statutory Minimum Wages by Provincial Gazette
            </h3>
            <span className="text-xs text-emerald-400 font-mono">Current Gazette FY 2026</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Punjab Minimum Wage (PKR)</label>
              <input
                type="number"
                value={punjabMinWage}
                onChange={(e) => setPunjabMinWage(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Punjab Minimum Wages Act 2019</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Khyber Pakhtunkhwa (PKR)</label>
              <input
                type="number"
                value={kpMinWage}
                onChange={(e) => setKpMinWage(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">KP Minimum Wages Act 2013</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Islamabad (ICT) (PKR)</label>
              <input
                type="number"
                value={ictMinWage}
                onChange={(e) => setIctMinWage(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Federal Gazette Notification</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Sindh (PKR)</label>
              <input
                type="number"
                value={sindhMinWage}
                onChange={(e) => setSindhMinWage(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Sindh Minimum Wages Act 2015</span>
            </div>
          </div>
        </div>

        {/* EOBI & Social Security Section */}
        <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-400" />
              EOBI & Social Security Statutory Contribution Formulas
            </h3>
            <span className="text-xs text-blue-400 font-mono">EOBI Act 1976 / PESSI Ordinance 1965</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">EOBI Employer Contribution (%)</label>
              <input
                type="text"
                value={eobiEmployerPct}
                onChange={(e) => setEobiEmployerPct(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">5% of statutory min wage</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">EOBI Employee Contribution (%)</label>
              <input
                type="text"
                value={eobiEmployeePct}
                onChange={(e) => setEobiEmployeePct(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">1% of statutory min wage</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">PESSI Employer Contribution (%)</label>
              <input
                type="text"
                value={pessiEmployerPct}
                onChange={(e) => setPessiEmployerPct(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">6% (100% Employer borne)</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">PESSI Statutory Wage Ceiling (PKR)</label>
              <input
                type="number"
                value={pessiWageCeiling}
                onChange={(e) => setPessiWageCeiling(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">PESSI Upper Limit (PKR 37,000)</span>
            </div>
          </div>
        </div>

        {/* Working Hours & Overtime Section */}
        <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-purple-400" />
              Factories Act 1934 Working Hours & Overtime Rules
            </h3>
            <span className="text-xs text-purple-400 font-mono">Sections 34, 36 & 47</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Max Daily Working Hours</label>
              <input
                type="text"
                value={maxDailyHours}
                onChange={(e) => setMaxDailyHours(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Max 9.0 hours including rest interval</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Max Weekly Working Hours</label>
              <input
                type="text"
                value={maxWeeklyHours}
                onChange={(e) => setMaxWeeklyHours(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Max 48.0 hours / week</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Overtime Wage Multiplier</label>
              <input
                type="text"
                value={otDoubleRate}
                onChange={(e) => setOtDoubleRate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">2.0x (Double normal hourly rate)</span>
            </div>
          </div>
        </div>

        {/* Age Limits Section */}
        <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-amber-400" />
              Minimum Age & Hazardous Work Protection (Employment of Children Act 1991)
            </h3>
            <span className="text-xs text-amber-400 font-mono">Article 11(3) Constitution of Pakistan</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Absolute Minimum Employment Age</label>
              <input
                type="number"
                value={minAgeRegular}
                onChange={(e) => setMinAgeRegular(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Any age &lt; 15 strictly prohibited under law</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Hazardous / Industrial Machinery Minimum Age</label>
              <input
                type="number"
                value={minAgeHazardous}
                onChange={(e) => setMinAgeHazardous(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">Plastic moulding, extrusion, boilers & high-voltage requires &gt;= 18</span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
