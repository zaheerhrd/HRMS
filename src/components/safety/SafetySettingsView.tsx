import React, { useState } from 'react';
import {
  Settings,
  Save,
  Shield,
  Clock,
  DollarSign,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

export const SafetySettingsView: React.FC = () => {
  const [ehsHead, setEhsHead] = useState('Engr. Imran Farooq');
  const [emergencyPhone, setEmergencyPhone] = useState('+92-300-8451122');
  const [rescue1122Focal, setRescue1122Focal] = useState('Inspector Asif (District Civil Defense)');
  const [faInspectionDays, setFaInspectionDays] = useState(30);
  const [roWaterTestDays, setRoWaterTestDays] = useState(7);
  const [opdLimit, setOpdLimit] = useState(50000);
  const [ipdLimit, setIpdLimit] = useState(500000);
  const [strictDiagnosisPrivacy, setStrictDiagnosisPrivacy] = useState(true);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Settings className="h-6 w-6 text-slate-700" />
            Health, Safety & Welfare Operational Settings
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Plant emergency protocols, medical confidentiality rules, inspection cycles, and healthcare benefits limits.
          </p>
        </div>
      </div>

      {saved && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Settings successfully updated.
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6 text-xs">
        {/* Emergency Contacts */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Shield className="h-4 w-4 text-rose-600" />
            Plant Emergency Coordination Focal Points
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Head of EHS / Safety Lead
              </label>
              <input
                type="text"
                value={ehsHead}
                onChange={(e) => setEhsHead(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                24/7 Plant Emergency Hotline
              </label>
              <input
                type="text"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Emergency Service Liaison (Rescue 1122)
              </label>
              <input
                type="text"
                value={rescue1122Focal}
                onChange={(e) => setRescue1122Focal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Inspection & Maintenance Cadence */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Clock className="h-4 w-4 text-teal-600" />
            Inspection Intervals & Audit Frequencies
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                First Aid Station Inspection Frequency (Days)
              </label>
              <input
                type="number"
                value={faInspectionDays}
                onChange={(e) => setFaInspectionDays(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                RO Drinking Water TDS Testing Cadence (Days)
              </label>
              <input
                type="number"
                value={roWaterTestDays}
                onChange={(e) => setRoWaterTestDays(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Healthcare Reimbursement Limits */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-blue-600" />
            Medical Benefit Financial Policy Limits (PKR)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Annual Outpatient (OPD) Family Ceiling (PKR)
              </label>
              <input
                type="number"
                value={opdLimit}
                onChange={(e) => setOpdLimit(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Inpatient (IPD) Hospitalization Coverage (PKR)
              </label>
              <input
                type="number"
                value={ipdLimit}
                onChange={(e) => setIpdLimit(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Confidentiality Toggle */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Medical Data Privacy & Access Rules</h3>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={strictDiagnosisPrivacy}
              onChange={(e) => setStrictDiagnosisPrivacy(e.target.checked)}
              className="mt-0.5 rounded text-teal-600 focus:ring-teal-500"
            />
            <div>
              <span className="font-semibold text-slate-900">
                Enforce Strict Clinical Diagnosis Redaction for Supervisors
              </span>
              <p className="text-slate-500 text-[11px] mt-0.5">
                Restricts view of diagnostic laboratory values and medical condition titles from production supervisors, while keeping operational physical work restrictions (lifting limitations, noise precautions) visible.
              </p>
            </div>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white shadow hover:bg-teal-700 transition"
          >
            <Save className="h-4 w-4" />
            Save Safety Configuration
          </button>
        </div>
      </form>
    </div>
  );
};
