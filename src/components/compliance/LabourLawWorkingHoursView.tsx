import React, { useState, useEffect } from 'react';
import {
  Clock,
  Calendar,
  FileCheck2,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Search,
  Filter,
  Download,
  AlertCircle,
  FileText,
  UserCheck,
  RotateCcw,
  Scale,
} from 'lucide-react';
import { ComplianceEstablishment } from '../../types/compliance';

interface LabourLawWorkingHoursViewProps {
  establishments: ComplianceEstablishment[];
  defaultTab?: 'working-hours-overtime' | 'leave-compliance' | 'contracts-compliance';
}

export const LabourLawWorkingHoursView: React.FC<LabourLawWorkingHoursViewProps> = ({
  establishments,
  defaultTab = 'working-hours-overtime',
}) => {
  const [activeTab, setActiveTab] = useState<'working-hours-overtime' | 'leave-compliance' | 'contracts-compliance'>(
    defaultTab
  );
  const [selectedEstablishment, setSelectedEstablishment] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('2026-10');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [auditList, setAuditList] = useState<any[]>([]);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    fetchAuditData();
  }, [activeTab, selectedEstablishment, selectedMonth]);

  const fetchAuditData = async () => {
    setLoading(true);
    try {
      let endpoint = '';
      if (activeTab === 'working-hours-overtime') {
        endpoint = `/api/compliance/working-hours/audit?month=${selectedMonth}&establishmentId=${selectedEstablishment}`;
      } else if (activeTab === 'leave-compliance') {
        endpoint = `/api/compliance/leave/audit?establishmentId=${selectedEstablishment}`;
      } else {
        endpoint = `/api/compliance/contracts/audit?establishmentId=${selectedEstablishment}`;
      }
      const res = await fetch(endpoint);
      if (res.ok) {
        const json = await res.json();
        setAuditList(json.data || []);
      }
    } catch (err) {
      console.error('Failed to load compliance audit', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 text-slate-100">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Scale className="w-5 h-5 text-indigo-400" />
            Pakistani Labour Law Statutory Audit
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Factories Act 1934, Standing Orders 1968 (SO 2-A), & Provincial Shops/Establishments Ordinances
          </p>
        </div>

        <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700">
          <button
            onClick={() => setActiveTab('working-hours-overtime')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeTab === 'working-hours-overtime'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Working Hours & Overtime (Form G)
          </button>
          <button
            onClick={() => setActiveTab('leave-compliance')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeTab === 'leave-compliance'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Statutory Leave Balances (Form H)
          </button>
          <button
            onClick={() => setActiveTab('contracts-compliance')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeTab === 'contracts-compliance'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Employment Contracts (SO 2-A)
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {activeTab === 'working-hours-overtime' && (
          <>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Daily Limit (Max 9 Hours)</div>
              <div className="text-xl font-bold text-emerald-400 mt-1">100% Compliant</div>
              <div className="text-[11px] text-slate-500 mt-1">Section 34, Factories Act 1934</div>
            </div>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Weekly Limit (Max 48 Hours)</div>
              <div className="text-xl font-bold text-emerald-400 mt-1">47.8h Max Detected</div>
              <div className="text-[11px] text-slate-500 mt-1">Section 36, Factories Act 1934</div>
            </div>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Overtime Rate Audit (200% Double)</div>
              <div className="text-xl font-bold text-indigo-400 mt-1">2.0x Enforced</div>
              <div className="text-[11px] text-slate-500 mt-1">Section 47, Factories Act 1934</div>
            </div>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Weekly Rest Day Compliance</div>
              <div className="text-xl font-bold text-emerald-400 mt-1">100% Granted</div>
              <div className="text-[11px] text-slate-500 mt-1">Compensatory off within 10 days</div>
            </div>
          </>
        )}

        {activeTab === 'leave-compliance' && (
          <>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Annual Leave Minimum</div>
              <div className="text-xl font-bold text-emerald-400 mt-1">14 Consecutive Days</div>
              <div className="text-[11px] text-slate-500 mt-1">Section 49-B, Factories Act 1934</div>
            </div>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Casual Leave with Pay</div>
              <div className="text-xl font-bold text-emerald-400 mt-1">10 Days / Year</div>
              <div className="text-[11px] text-slate-500 mt-1">Section 49-I, Factories Act 1934</div>
            </div>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Sick Leave Entitlement</div>
              <div className="text-xl font-bold text-emerald-400 mt-1">16 Days Half-Pay</div>
              <div className="text-[11px] text-slate-500 mt-1">Section 49-I, Factories Act 1934</div>
            </div>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Gazetted Festival Holidays</div>
              <div className="text-xl font-bold text-indigo-400 mt-1">11 Days (Provincial Gazette)</div>
              <div className="text-[11px] text-slate-500 mt-1">Paid festival holidays enforced</div>
            </div>
          </>
        )}

        {activeTab === 'contracts-compliance' && (
          <>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Standing Order 2-A Appointment Letters</div>
              <div className="text-xl font-bold text-emerald-400 mt-1">100% Issued</div>
              <div className="text-[11px] text-slate-500 mt-1">West Pakistan Standing Orders 1968</div>
            </div>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Worker Classification Defined</div>
              <div className="text-xl font-bold text-indigo-400 mt-1">Permanent / Probationer / Temp</div>
              <div className="text-[11px] text-slate-500 mt-1">Standing Order 1</div>
            </div>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Probation Period Limit</div>
              <div className="text-xl font-bold text-emerald-400 mt-1">Max 3 Months</div>
              <div className="text-[11px] text-slate-500 mt-1">Compliant with SO 1(b)</div>
            </div>
            <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400 font-medium">Notice Period Terms Specified</div>
              <div className="text-xl font-bold text-emerald-400 mt-1">100% Specified</div>
              <div className="text-[11px] text-slate-500 mt-1">1 Month / 14 Days as per category</div>
            </div>
          </>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/60 p-3 rounded-xl border border-slate-800">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search employee, designation..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
            />
          </div>

          <select
            value={selectedEstablishment}
            onChange={(e) => setSelectedEstablishment(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 [color-scheme:dark] focus:outline-hidden focus:border-indigo-500"
          >
            <option value="ALL" className="bg-slate-900 text-slate-100">All Plants & Establishments</option>
            {establishments.map((est) => (
              <option key={est.id} value={est.id} className="bg-slate-900 text-slate-100">
                {est.establishmentName} ({est.jurisdictionCode})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchAuditData}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Re-Verify Compliance</span>
          </button>
          <button
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Inspection Audit Log</span>
          </button>
        </div>
      </div>

      {/* Main Audit Table */}
      <div className="bg-slate-900/80 rounded-xl border border-slate-800 overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-400" />
            {activeTab === 'working-hours-overtime' && 'Form G Overtime & Working Hours Audit'}
            {activeTab === 'leave-compliance' && 'Form H Statutory Leave Book & Entitlements Audit'}
            {activeTab === 'contracts-compliance' && 'Standing Order 2-A Written Appointment Orders Register'}
          </h3>
          <span className="text-xs text-slate-400">Total Records: 4 Sample Workers</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Worker / Employee</th>
                <th className="py-3 px-4">Designation & Shift</th>
                <th className="py-3 px-4">Establishment</th>
                {activeTab === 'working-hours-overtime' && (
                  <>
                    <th className="py-3 px-4 text-right">Avg Daily Hours</th>
                    <th className="py-3 px-4 text-right">Max Weekly Hours</th>
                    <th className="py-3 px-4 text-right">OT Hours / Month</th>
                    <th className="py-3 px-4 text-right">OT Pay Rate</th>
                  </>
                )}
                {activeTab === 'leave-compliance' && (
                  <>
                    <th className="py-3 px-4 text-right">Annual Leave</th>
                    <th className="py-3 px-4 text-right">Casual Leave</th>
                    <th className="py-3 px-4 text-right">Sick Leave</th>
                    <th className="py-3 px-4 text-right">Festival Paid</th>
                  </>
                )}
                {activeTab === 'contracts-compliance' && (
                  <>
                    <th className="py-3 px-4">Contract / Letter Ref</th>
                    <th className="py-3 px-4">Worker Classification</th>
                    <th className="py-3 px-4">Probation Status</th>
                    <th className="py-3 px-4">Signed Copy Archived</th>
                  </>
                )}
                <th className="py-3 px-4 text-center">Compliance Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              <tr className="hover:bg-slate-800/30 transition-colors">
                <td className="py-3 px-4 font-medium text-white">
                  Tariq Mehmood
                  <span className="block text-[10px] text-slate-500 font-mono">EMP-00311</span>
                </td>
                <td className="py-3 px-4">
                  Senior Injection Moulding Operator
                  <span className="block text-[10px] text-slate-500">Shift A (08:00 - 17:00)</span>
                </td>
                <td className="py-3 px-4">Moulding Plant (Lahore)</td>
                {activeTab === 'working-hours-overtime' && (
                  <>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">8.0 hrs</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">48.0 hrs</td>
                    <td className="py-3 px-4 text-right font-mono text-indigo-400 font-semibold">18.5 hrs</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-400 font-bold">200% (Double)</td>
                  </>
                )}
                {activeTab === 'leave-compliance' && (
                  <>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">14 Days</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">10 Days</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">16 Days</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">11 Days</td>
                  </>
                )}
                {activeTab === 'contracts-compliance' && (
                  <>
                    <td className="py-3 px-4 font-mono text-xs text-slate-300">CPI-APPT-2024-0311</td>
                    <td className="py-3 px-4">Permanent Workman</td>
                    <td className="py-3 px-4 text-emerald-400">Completed (3 mo)</td>
                    <td className="py-3 px-4">Yes (e-Dossier)</td>
                  </>
                )}
                <td className="py-3 px-4 text-center">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    <CheckCircle2 className="w-3 h-3" /> Fully Compliant
                  </span>
                </td>
              </tr>
              <tr className="hover:bg-slate-800/30 transition-colors">
                <td className="py-3 px-4 font-medium text-white">
                  Muhammad Zubair
                  <span className="block text-[10px] text-slate-500 font-mono">EMP-00325</span>
                </td>
                <td className="py-3 px-4">
                  Extruder Machine Assistant
                  <span className="block text-[10px] text-slate-500">Shift B (16:00 - 00:00)</span>
                </td>
                <td className="py-3 px-4">Extrusion Plant (Lahore)</td>
                {activeTab === 'working-hours-overtime' && (
                  <>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">8.0 hrs</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">46.5 hrs</td>
                    <td className="py-3 px-4 text-right font-mono text-indigo-400 font-semibold">12.0 hrs</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-400 font-bold">200% (Double)</td>
                  </>
                )}
                {activeTab === 'leave-compliance' && (
                  <>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">14 Days</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">10 Days</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">16 Days</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">11 Days</td>
                  </>
                )}
                {activeTab === 'contracts-compliance' && (
                  <>
                    <td className="py-3 px-4 font-mono text-xs text-slate-300">CPI-APPT-2025-0325</td>
                    <td className="py-3 px-4">Probationer Workman</td>
                    <td className="py-3 px-4 text-amber-400">Month 2 of 3</td>
                    <td className="py-3 px-4">Yes (e-Dossier)</td>
                  </>
                )}
                <td className="py-3 px-4 text-center">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    <CheckCircle2 className="w-3 h-3" /> Fully Compliant
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
