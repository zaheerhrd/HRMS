import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveYear, LeaveCycleType } from '../../types/leave.ts';
import {
  RefreshCw,
  Play,
  CheckCircle,
  Clock,
  AlertTriangle,
  History,
  Users,
  Calendar,
  Sparkles,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const LeaveAccrualView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeYear, setActiveYear] = useState<LeaveYear | null>(null);
  const [leaveCycleType, setLeaveCycleType] = useState<LeaveCycleType>('CALENDAR_YEAR');
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Runner form state
  const currentDate = new Date();
  const [periodMonth, setPeriodMonth] = useState(currentDate.getMonth() + 1);
  const [periodYear, setPeriodYear] = useState(currentDate.getFullYear());
  const [runType, setRunType] = useState('MONTHLY');
  const [running, setRunning] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchAccrualData = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const [yearRes, histRes] = await Promise.all([
        authFetch(`/api/leave/years${compParam}`),
        authFetch(`/api/leave/accruals/history${compParam}`),
      ]);

      if (yearRes.ok) {
        const data = await yearRes.json();
        const cur = (data.years || []).find((y: LeaveYear) => y.status === 'OPEN' && y.isCurrent) || data.years?.[0];
        setActiveYear(cur || null);
        if (data.leaveCycleType === 'FISCAL_YEAR' || data.leaveCycleType === 'CALENDAR_YEAR') {
          setLeaveCycleType(data.leaveCycleType);
        } else if (cur && Number(String(cur.startDate).split('-')[1]) === 7) {
          setLeaveCycleType('FISCAL_YEAR');
        }
      }
      if (histRes.ok) {
        const data = await histRes.json();
        setHistory(data.history || []);
      }
    } catch (err) {
      console.error('Error fetching accrual data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccrualData();
  }, [selectedCompany]);

  const handleExecuteAccrual = async () => {
    if (!selectedCompany || !activeYear) {
      setErrorMsg('No active company or leave year configured');
      return;
    }

    setRunning(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await authFetch('/api/leave/accruals/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          leaveYearId: activeYear.id,
          periodMonth,
          periodYear,
          runType,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setSuccessMsg(data.message || 'Batch accrual successfully executed!');
        await fetchAccrualData();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to execute accrual batch');
      }
    } catch (err: any) {
      console.error('Accrual execution error:', err);
      setErrorMsg('Network error executing accrual');
    } finally {
      setRunning(false);
    }
  };

  const months = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Leave Accrual Engine</h2>
        <p className="text-xs text-slate-500">
          Run automated or scheduled monthly and annual leave quota allocations. Generates immutable ledger records without overwriting historical balances.
        </p>
      </div>

      {/* Runner Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Sparkles className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-bold text-sm text-slate-800">Execute Leave Accrual Batch</h3>
              <p className="text-xs text-slate-400">
                Calculates proportional entitlement (e.g. 14 / 12 = 1.17 days) for all active eligible employees.
              </p>
            </div>
          </div>

          {activeYear && (
            <div className="text-right tabular-nums">
              <span className="text-[11px] text-slate-400 block">
                Target Year · {leaveCycleType === 'FISCAL_YEAR' ? 'Fiscal Year (Jul – Jun)' : 'Calendar Year (Jan – Dec)'}
              </span>
              <span className="font-mono font-bold text-blue-700 text-xs">
                {activeYear.yearCode} ({formatDate(activeYear.startDate)} → {formatDate(activeYear.endDate)})
              </span>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Period Month</label>
            <select
              value={periodMonth}
              onChange={(e) => setPeriodMonth(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-blue-500"
            >
              {months.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label} ({String(m.value).padStart(2, '0')})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Period Year</label>
            <input
              type="number"
              value={periodYear}
              onChange={(e) => setPeriodYear(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Accrual Type</label>
            <select
              value={runType}
              onChange={(e) => setRunType(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-blue-500"
            >
              <option value="MONTHLY">Monthly Pro-Rata (Equal 1/12th)</option>
              <option value="ANNUAL">
                Annual Full Quota Front-Load ({leaveCycleType === 'FISCAL_YEAR' ? 'July' : 'January'} Start)
              </option>
              <option value="PRORATED">
                Joining Date Service Proration ({leaveCycleType === 'FISCAL_YEAR' ? 'Jul – Jun' : 'Jan – Dec'})
              </option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              onClick={handleExecuteAccrual}
              disabled={running || !activeYear}
              className="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-semibold rounded-xl shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4" />
              {running ? 'Processing Batch...' : 'Run Accrual Batch'}
            </button>
          </div>
        </div>
      </div>

      {/* Accrual History */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-blue-600" />
            <h3 className="font-bold text-slate-800 text-sm">Accrual Batch Execution History</h3>
          </div>
          <span className="text-xs text-slate-400">{history.length} batches logged</span>
        </div>

        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3">Batch Number</th>
              <th className="px-4 py-3">Period</th>
              <th className="px-4 py-3 text-center">Employees</th>
              <th className="px-4 py-3 text-center">Total Accrued Days</th>
              <th className="px-4 py-3">Run Type</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-right">Executed At</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  Loading history...
                </td>
              </tr>
            ) : history.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No accrual batches executed yet.
                </td>
              </tr>
            ) : (
              history.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 font-mono font-bold text-blue-700">{b.batchNumber}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {months.find((m) => m.value === b.periodMonth)?.label} {b.periodYear}
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-slate-800">{b.totalEmployees}</td>
                  <td className="px-4 py-3 text-center font-bold text-emerald-700">+{b.totalAccruedDays} d</td>
                  <td className="px-4 py-3 text-slate-600">{formatStatusLabel(b.runType)}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 rounded-full">
                      {formatStatusLabel(b.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-400">
                    {new Date(b.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
