import React, { useState } from 'react';
import {
  Settings,
  Shield,
  Save,
  CheckCircle2,
  Info,
  SlidersHorizontal,
  FileText,
  AlertTriangle,
} from 'lucide-react';

export const AnalyticsSettingsView: React.FC = () => {
  const [absenteeismTolerance, setAbsenteeismTolerance] = useState('3.50');
  const [turnoverTolerance, setTurnoverTolerance] = useState('5.00');
  const [monthlyOvertimeCap, setMonthlyOvertimeCap] = useState('40');
  const [timeToFillTarget, setTimeToFillTarget] = useState('30');
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Analytics & KPI Governance Settings</h2>
          <p className="text-xs text-slate-500">
            Define corporate tolerance thresholds, calculation policies, and metric governance rules.
          </p>
        </div>

        {saved && (
          <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1.5 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Governance settings saved successfully
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Metric Threshold Configuration Form */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-blue-600" />
            Corporate Performance Thresholds
          </h3>

          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-700 font-medium mb-1">
                Unplanned Absenteeism Tolerance Threshold (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={absenteeismTolerance}
                onChange={(e) => setAbsenteeismTolerance(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Absence rates above this trigger automated executive management alerts.
              </p>
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1">
                Employee Turnover Benchmark (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={turnoverTolerance}
                onChange={(e) => setTurnoverTolerance(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Calculated as Separations / Average Headcount * 100.
              </p>
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1">
                Monthly Overtime Limit / Employee (Hours)
              </label>
              <input
                type="number"
                value={monthlyOvertimeCap}
                onChange={(e) => setMonthlyOvertimeCap(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Workers exceeding this cap are flagged on the overtime audit report.
              </p>
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1">
                Recruitment Target Time to Fill (Days)
              </label>
              <input
                type="number"
                value={timeToFillTarget}
                onChange={(e) => setTimeToFillTarget(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Days elapsed from approved manpower requisition to offer acceptance.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-sm transition-colors flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                Update Thresholds
              </button>
            </div>
          </form>
        </div>

        {/* Data Architecture & Single Source of Truth Rules */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-600" />
            Institutional Data Governance Principles
          </h3>

          <div className="space-y-3 text-xs text-slate-600">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
              <span className="font-semibold text-slate-900 block mb-1">
                1. Single Source of Truth
              </span>
              <p>
                All headcount, attendance, payroll, leave, recruitment, discipline, and benefits figures are strictly queried and aggregated from existing authoritative operational tables in PostgreSQL.
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
              <span className="font-semibold text-slate-900 block mb-1">
                2. Non-Destructive Read-Only Operation
              </span>
              <p>
                The analytics and reporting engine is strictly read-only with respect to operational transaction tables. It never modifies attendance logs, payroll calculations, or employee masters.
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
              <span className="font-semibold text-slate-900 block mb-1">
                3. Directional KPI Logic
              </span>
              <p>
                Metrics where lower is better (such as Unplanned Absenteeism, Employee Turnover, Overtime Exceptions, and Case Resolution Time) are evaluated accordingly: achievements at or below target are marked green (ON_TARGET).
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
              <span className="font-semibold text-slate-900 block mb-1">
                4. Data Confidentiality & Role Boundaries
              </span>
              <p>
                Executive dashboards aggregate information. Individual salaries, sensitive medical details, and confidential disciplinary inquiry minutes remain strictly access-controlled.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
