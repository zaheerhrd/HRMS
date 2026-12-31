import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import {
  Play,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Building2,
  Clock,
  Layers,
  Users,
} from 'lucide-react';

export const AttendanceProcessingView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [dateFrom, setDateFrom] = useState(
    new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0]
  );
  const [dateTo, setDateTo] = useState(new Date().toISOString().split('T')[0]);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [lastResult, setLastResult] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `companyId=${selectedCompany.id}` : '';
      const [batchRes, deptRes] = await Promise.all([
        authFetch(`/api/attendance/batches?${compParam}`),
        authFetch(`/api/departments${selectedCompany ? `?companyId=${selectedCompany.id}` : ''}`),
      ]);

      if (batchRes.ok) setBatches(await batchRes.json());
      if (deptRes.ok) setDepartmentsList(await deptRes.json());
    } catch (err) {
      console.error('Error fetching batch processing data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleRunProcessing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !dateFrom || !dateTo) {
      setErrorMsg('Please select company and date range');
      return;
    }

    try {
      setProcessing(true);
      setErrorMsg(null);
      setLastResult(null);

      const res = await authFetch('/api/attendance/batch-process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          dateFrom,
          dateTo,
          departmentId: selectedDeptId || undefined,
        }),
      });

      if (res.ok) {
        const result = await res.json();
        setLastResult(result);
        await fetchData();
      } else {
        const err = await res.json();
        setErrorMsg(err.message || err.error || 'Batch calculation failed');
      }
    } catch (err) {
      setErrorMsg('An unexpected error occurred during processing');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <h2 className="text-base font-bold text-slate-800">Attendance Calculation & Batch Engine</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Execute authoritative daily attendance evaluation across raw punches, assigned shifts, rosters, holidays, weekly offs, and regularizations.
        </p>
      </div>

      {/* Processing Form */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Play className="w-4 h-4 text-indigo-600" />
          <h3 className="font-bold text-slate-800 text-sm">Execute Calculation Run</h3>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleRunProcessing} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1 text-slate-700">Date From <span className="text-rose-500">*</span></label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                required
              />
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700">Date To <span className="text-rose-500">*</span></label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                required
              />
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700">Department Scope</label>
              <select
                value={selectedDeptId}
                onChange={(e) => setSelectedDeptId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">All Departments (Entire Company)</option>
                {departmentsList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.departmentName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={processing}
              className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer text-xs"
            >
              {processing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Processing Attendance Engine...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>Execute Calculation Batch</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Last Result Summary Card */}
      {lastResult && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-emerald-900 shadow-xs space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
            <CheckCircle2 className="w-4 h-4" />
            <span>Calculation Completed Successfully!</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center text-xs">
            <div className="bg-white/80 p-2.5 rounded-lg border border-emerald-200">
              <span className="text-[10px] text-slate-500 block uppercase font-bold">Processed</span>
              <span className="text-base font-bold text-slate-800">{lastResult.employeesProcessed || 0} emps</span>
            </div>
            <div className="bg-white/80 p-2.5 rounded-lg border border-emerald-200">
              <span className="text-[10px] text-slate-500 block uppercase font-bold">Present</span>
              <span className="text-base font-bold text-emerald-700">{lastResult.totalPresent || 0}</span>
            </div>
            <div className="bg-white/80 p-2.5 rounded-lg border border-emerald-200">
              <span className="text-[10px] text-slate-500 block uppercase font-bold">Late</span>
              <span className="text-base font-bold text-amber-700">{lastResult.totalLate || 0}</span>
            </div>
            <div className="bg-white/80 p-2.5 rounded-lg border border-emerald-200">
              <span className="text-[10px] text-slate-500 block uppercase font-bold">Absent</span>
              <span className="text-base font-bold text-rose-700">{lastResult.totalAbsent || 0}</span>
            </div>
            <div className="bg-white/80 p-2.5 rounded-lg border border-emerald-200">
              <span className="text-[10px] text-slate-500 block uppercase font-bold">Batch ID</span>
              <span className="text-[11px] font-mono font-bold text-indigo-700 block truncate">{lastResult.batchNumber}</span>
            </div>
          </div>
        </div>
      )}

      {/* Batch History Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-3 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-700 flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-slate-500" />
          <span>Historical Calculation Batches</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-2.5 px-4">Batch Number</th>
                <th className="py-2.5 px-3">Date Range</th>
                <th className="py-2.5 px-3">Processed Emps</th>
                <th className="py-2.5 px-3">Present</th>
                <th className="py-2.5 px-3">Late</th>
                <th className="py-2.5 px-3">Absent</th>
                <th className="py-2.5 px-3">Execution Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin mx-auto text-indigo-500" />
                  </td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No historical batch runs recorded yet.
                  </td>
                </tr>
              ) : (
                batches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4 font-mono font-semibold text-indigo-700">{b.batchNumber}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-800">
                      {b.dateFrom} → {b.dateTo}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{b.employeesProcessed}</td>
                    <td className="py-2.5 px-3 font-semibold text-emerald-700">{b.totalPresent}</td>
                    <td className="py-2.5 px-3 font-semibold text-amber-700">{b.totalLate}</td>
                    <td className="py-2.5 px-3 font-semibold text-rose-700">{b.totalAbsent}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-500 text-[10px]">
                      {new Date(b.processedAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
