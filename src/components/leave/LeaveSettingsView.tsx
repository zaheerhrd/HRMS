import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveYear, LeaveCycleType } from '../../types/leave.ts';
import { Modal } from '../common/Modal.tsx';
import { LeaveSharedStandardsBanner } from './LeaveSharedStandardsBanner.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import {
  Calendar,
  Lock,
  Plus,
  CheckCircle,
  CheckCircle2,
  AlertTriangle,
  Save,
  Globe,
} from 'lucide-react';

function getCyclePreset(cycle: LeaveCycleType) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  if (cycle === 'FISCAL_YEAR') {
    const startY = m >= 7 ? y : y - 1;
    const endY = startY + 1;
    return {
      yearCode: `FY-${startY}-${String(endY).slice(-2)}`,
      yearName: `Fiscal Year ${startY}–${endY} (Jul – Jun)`,
      startDate: `${startY}-07-01`,
      endDate: `${endY}-06-30`,
    };
  }
  return {
    yearCode: `LY-${y}`,
    yearName: `Calendar Year ${y} (Jan – Dec)`,
    startDate: `${y}-01-01`,
    endDate: `${y}-12-31`,
  };
}

export const LeaveSettingsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [years, setYears] = useState<LeaveYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [yearToClose, setYearToClose] = useState<LeaveYear | null>(null);

  // Company Leave Cycle Policy State
  const [leaveCycleType, setLeaveCycleType] = useState<LeaveCycleType>('CALENDAR_YEAR');
  const [applyToActiveYear, setApplyToActiveYear] = useState(true);
  const [savingCycle, setSavingCycle] = useState(false);

  // Form states for Add Leave Year
  const [selectedPresetCycle, setSelectedPresetCycle] = useState<LeaveCycleType>('CALENDAR_YEAR');
  const [updateCompanyCycleOnCreate, setUpdateCompanyCycleOnCreate] = useState(false);
  const [applyYearToAllCompanies, setApplyYearToAllCompanies] = useState(false);
  const [yearCode, setYearCode] = useState('LY-2027');
  const [yearName, setYearName] = useState('Calendar Year 2027');
  const [startDate, setStartDate] = useState('2027-01-01');
  const [endDate, setEndDate] = useState('2027-12-31');
  const [isCurrent, setIsCurrent] = useState(false);

  // Closing year states
  const [targetNewYearId, setTargetNewYearId] = useState('');
  const [closingRemarks, setClosingRemarks] = useState('');
  const [closingProgress, setClosingProgress] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchYearsAndSettings = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const [yearsRes, settingsRes] = await Promise.all([
        authFetch(`/api/leave/years${compParam}`),
        authFetch(`/api/leave/settings${compParam}`),
      ]);
      if (yearsRes.ok) {
        const data = await yearsRes.json();
        setYears(data.years || []);
        if (data.leaveCycleType === 'FISCAL_YEAR' || data.leaveCycleType === 'CALENDAR_YEAR') {
          setLeaveCycleType(data.leaveCycleType);
        }
      }
      if (settingsRes.ok) {
        const sData = await settingsRes.json();
        if (sData.leaveCycleType === 'FISCAL_YEAR' || sData.leaveCycleType === 'CALENDAR_YEAR') {
          setLeaveCycleType(sData.leaveCycleType);
        }
      }
    } catch (err) {
      console.error('Error fetching leave years/settings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchYearsAndSettings();
  }, [selectedCompany]);

  const handleSaveCompanyCycle = async (applyToAllCompanies: boolean = false) => {
    if (!selectedCompany && !applyToAllCompanies) return;
    if (
      applyToAllCompanies &&
      !window.confirm(
        `Apply ${leaveCycleType === 'FISCAL_YEAR' ? 'Fiscal Year (Jul – Jun)' : 'Calendar Year (Jan – Dec)'} leave quota basis${applyToActiveYear ? ' and activate its Leave Year' : ''} across ALL active companies?`
      )
    ) {
      return;
    }

    setSavingCycle(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await authFetch('/api/leave/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany?.id || '',
          leaveCycleType,
          applyToActiveYear,
          applyToAllCompanies,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSuccessMsg(data.message || 'Leave quota year basis saved.');
        await fetchYearsAndSettings();
      } else {
        setErrorMsg(data.error || 'Failed to update leave quota year policy');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error updating leave quota year policy');
    } finally {
      setSavingCycle(false);
    }
  };

  const applyPresetToModal = (cycle: LeaveCycleType) => {
    setSelectedPresetCycle(cycle);
    const preset = getCyclePreset(cycle);
    setYearCode(preset.yearCode);
    setYearName(preset.yearName);
    setStartDate(preset.startDate);
    setEndDate(preset.endDate);
  };

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!selectedCompany && !applyYearToAllCompanies) || !yearCode || !yearName || !startDate || !endDate) {
      setErrorMsg('Please fill in required fields');
      return;
    }

    setErrorMsg(null);
    try {
      const res = await authFetch('/api/leave/years', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany?.id || '',
          yearCode,
          yearName,
          startDate,
          endDate,
          isCurrent,
          leaveCycleType: selectedPresetCycle,
          updateCompanySetting: updateCompanyCycleOnCreate,
          applyToAllCompanies: applyYearToAllCompanies,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setIsAddModalOpen(false);
        setSuccessMsg(data.message || `Created leave year ${yearCode} (${startDate} to ${endDate}).`);
        fetchYearsAndSettings();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to create leave year');
      }
    } catch (err: any) {
      console.error('Error creating year:', err);
      setErrorMsg('Error creating year');
    }
  };

  const handleCloseYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!yearToClose) return;

    setClosingProgress(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await authFetch(`/api/leave/years/${yearToClose.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          closingRemarks,
          targetNewYearId: targetNewYearId || null,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setSuccessMsg(data.message || 'Leave year closed successfully');
        setIsCloseModalOpen(false);
        setYearToClose(null);
        fetchYearsAndSettings();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to close leave year');
      }
    } catch (err: any) {
      console.error('Error closing year:', err);
      setErrorMsg('Error executing year closing process');
    } finally {
      setClosingProgress(false);
    }
  };

  return (
    <div className="space-y-6">
      <LeaveSharedStandardsBanner
        onStandardsUpdated={fetchYearsAndSettings}
        entityName="Leave Types, Policies &amp; Cycles"
      />

      {/* Company Leave Quota Cycle Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              Company Leave Quota Year Basis
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose whether <strong>{selectedCompany?.companyName || 'this company'}</strong> grants annual leave quotas per Fiscal Year (July – June) or Calendar Year (January – December).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => handleSaveCompanyCycle(false)}
              disabled={savingCycle || !selectedCompany}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingCycle ? 'Saving...' : 'Save Quota Policy'}
            </button>
            <button
              type="button"
              onClick={() => handleSaveCompanyCycle(true)}
              disabled={savingCycle}
              className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 disabled:bg-slate-100 text-indigo-700 border border-indigo-300 rounded-xl text-xs font-semibold shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Apply this leave quota year basis and active leave year across every active company"
            >
              <Globe className="w-3.5 h-3.5" />
              Apply to All Companies
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <button
            type="button"
            onClick={() => setLeaveCycleType('FISCAL_YEAR')}
            className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
              leaveCycleType === 'FISCAL_YEAR'
                ? 'bg-blue-50 border-blue-600 ring-1 ring-blue-600'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 text-sm">Fiscal Year (July – June)</span>
              {leaveCycleType === 'FISCAL_YEAR' && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
            </div>
            <p className="text-slate-600 mt-1">
              Leave quotas run from <strong>1 July</strong> through <strong>30 June</strong> of the following year. New joiners are prorated across remaining months up to June.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setLeaveCycleType('CALENDAR_YEAR')}
            className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
              leaveCycleType === 'CALENDAR_YEAR'
                ? 'bg-blue-50 border-blue-600 ring-1 ring-blue-600'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 text-sm">Calendar Year (January – December)</span>
              {leaveCycleType === 'CALENDAR_YEAR' && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
            </div>
            <p className="text-slate-600 mt-1">
              Leave quotas run from <strong>1 January</strong> through <strong>31 December</strong>. New joiners are prorated across remaining months up to December.
            </p>
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={applyToActiveYear}
            onChange={(e) => setApplyToActiveYear(e.target.checked)}
            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <span>
            Immediately create or activate the matching <strong>{getCyclePreset(leaveCycleType).yearCode}</strong> ({formatDate(getCyclePreset(leaveCycleType).startDate)} → {formatDate(getCyclePreset(leaveCycleType).endDate)}) leave year
          </span>
        </label>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Leave Years &amp; Closing Engine</h2>
          <p className="text-xs text-slate-500">
            Define corporate leave fiscal or calendar years. Run controlled year-end balance reconciliation, carry-forward rollover, and expiry processing.
          </p>
        </div>

        <button
          onClick={() => {
            applyPresetToModal(leaveCycleType);
            setIsCurrent(true);
            setUpdateCompanyCycleOnCreate(false);
            setIsAddModalOpen(true);
          }}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Leave Year
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs text-slate-600 tabular-nums">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3">Year Code</th>
              <th className="px-4 py-3">Year Name</th>
              <th className="px-4 py-3">Cycle Basis</th>
              <th className="px-4 py-3">Start Date</th>
              <th className="px-4 py-3">End Date</th>
              <th className="px-4 py-3 text-center">Current</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  Loading leave years...
                </td>
              </tr>
            ) : years.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  No leave years configured. Save your Quota Policy above or click &ldquo;Add Leave Year&rdquo;.
                </td>
              </tr>
            ) : (
              years.map((y) => {
                const startMonth = Number(String(y.startDate).split('-')[1]);
                const basisLabel = startMonth === 7 ? 'Fiscal (Jul – Jun)' : 'Calendar (Jan – Dec)';
                return (
                  <tr key={y.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-blue-700">{y.yearCode}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{y.yearName}</td>
                    <td className="px-4 py-3 text-slate-600">{basisLabel}</td>
                    <td className="px-4 py-3 font-mono">{formatDate(y.startDate)}</td>
                    <td className="px-4 py-3 font-mono">{formatDate(y.endDate)}</td>
                    <td className="px-4 py-3 text-center">
                      {y.isCurrent ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800 rounded">
                          Current Active
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {y.status === 'OPEN' ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded">
                          OPEN
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-200 text-slate-700 rounded">
                          CLOSED
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {y.status === 'OPEN' && (
                        <button
                          onClick={() => {
                            setYearToClose(y);
                            const futureYears = years.filter((yr) => yr.id !== y.id);
                            if (futureYears.length > 0) setTargetNewYearId(futureYears[0].id);
                            setIsCloseModalOpen(true);
                          }}
                          className="px-3 py-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 ml-auto cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" /> Execute Year Closing
                        </button>
                      )}
                      {y.status === 'CLOSED' && (
                        <span className="text-[11px] text-slate-400 italic">
                          Closed on {y.closedAt ? formatDate(y.closedAt) : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add Year Modal */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Add Leave Year" maxWidth="md">
        <form onSubmit={handleCreateYear} className="space-y-4 text-xs text-slate-700">
          <div>
            <label className="block font-semibold mb-1.5">Quick Cycle Preset</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => applyPresetToModal('FISCAL_YEAR')}
                className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  selectedPresetCycle === 'FISCAL_YEAR'
                    ? 'bg-blue-50 border-blue-600 text-blue-800 font-semibold'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Fiscal Year (Jul – Jun)
              </button>
              <button
                type="button"
                onClick={() => applyPresetToModal('CALENDAR_YEAR')}
                className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  selectedPresetCycle === 'CALENDAR_YEAR'
                    ? 'bg-blue-50 border-blue-600 text-blue-800 font-semibold'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Calendar Year (Jan – Dec)
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Year Code <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={yearCode}
              onChange={(e) => setYearCode(e.target.value.toUpperCase())}
              placeholder="e.g. FY-2026-27 or LY-2026"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
              required
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Year Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={yearName}
              onChange={(e) => setYearName(e.target.value)}
              placeholder="e.g. Fiscal Year 2026–2027 (Jul – Jun)"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Start Date *</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">End Date *</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                required
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isCurrent}
                onChange={(e) => setIsCurrent(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Set as Current Active Leave Year</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={updateCompanyCycleOnCreate}
                onChange={(e) => setUpdateCompanyCycleOnCreate(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Update company&apos;s default leave quota basis to {selectedPresetCycle === 'FISCAL_YEAR' ? 'Fiscal Year (Jul – Jun)' : 'Calendar Year (Jan – Dec)'}</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer font-medium text-indigo-800">
              <input
                type="checkbox"
                checked={applyYearToAllCompanies}
                onChange={(e) => setApplyYearToAllCompanies(e.target.checked)}
                className="rounded border-indigo-300 text-indigo-600"
              />
              <span>Apply / Create this Leave Year across all active companies</span>
            </label>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="px-4 py-2 border border-slate-300 rounded-lg font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-sm cursor-pointer"
            >
              Save Year
            </button>
          </div>
        </form>
      </Modal>

      {/* Year-End Closing Modal */}
      <Modal
        isOpen={isCloseModalOpen}
        onClose={() => setIsCloseModalOpen(false)}
        title={yearToClose ? `Year-End Closing: ${yearToClose.yearCode}` : 'Close Leave Year'}
        maxWidth="lg"
      >
        <form onSubmit={handleCloseYear} className="space-y-4 text-xs text-slate-700">
          <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Irreversible Closing Operation</span>
            </div>
            <p className="text-[11px]">
              Closing calculates closing balances across all employees, creates <strong>EXPIRY</strong> transactions for uncarried balances, and rolls over allowed carry-forward into the next year.
            </p>
          </div>

          <div>
            <label className="block font-semibold mb-1">Roll Over Balances Into Target Year</label>
            <select
              value={targetNewYearId}
              onChange={(e) => setTargetNewYearId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Do not carry forward into another year</option>
              {years
                .filter((y) => y.id !== yearToClose?.id)
                .map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.yearCode} - {y.yearName} ({formatStatusLabel(y.status)})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Year Closing Remarks</label>
            <textarea
              value={closingRemarks}
              onChange={(e) => setClosingRemarks(e.target.value)}
              rows={2}
              placeholder="e.g. FY Closing completed, audit reconciled."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsCloseModalOpen(false)}
              className="px-4 py-2 border border-slate-300 rounded-lg font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={closingProgress}
              className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              {closingProgress ? 'Processing Closing...' : 'Confirm & Close Year'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
