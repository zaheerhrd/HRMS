import React, { useState, useEffect } from 'react';
import {
  X,
  DollarSign,
  AlertTriangle,
  Loader2,
  Check,
  Building2,
  Calendar,
  FileCheck2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { SeparationCase } from '../../types/separation.ts';

interface CalculateSettlementModalProps {
  caseItem: SeparationCase | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const CalculateSettlementModal: React.FC<CalculateSettlementModalProps> = ({
  caseItem,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { authFetch } = useAuth();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Payables
  const [basicSalary, setBasicSalary] = useState(0);
  const [grossSalary, setGrossSalary] = useState(0);
  const [salaryPayableUpToLwd, setSalaryPayableUpToLwd] = useState(0);
  const [leaveEncashmentDays, setLeaveEncashmentDays] = useState(0);
  const [leaveEncashmentAmount, setLeaveEncashmentAmount] = useState(0);
  const [overtimePayable, setOvertimePayable] = useState(0);
  const [gratuityAmount, setGratuityAmount] = useState(0);
  const [noticePayableByCompany, setNoticePayableByCompany] = useState(0);

  // Deductions
  const [loanOutstandingBalance, setLoanOutstandingBalance] = useState(0);
  const [salaryAdvanceBalance, setSalaryAdvanceBalance] = useState(0);
  const [noticeShortfallRecovery, setNoticeShortfallRecovery] = useState(0);
  const [assetDamageRecovery, setAssetDamageRecovery] = useState(0);
  const [taxDeductions, setTaxDeductions] = useState(0);

  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    if (isOpen && caseItem) {
      loadCalculationDraft();
    }
  }, [isOpen, caseItem]);

  const loadCalculationDraft = async () => {
    if (!caseItem) return;
    try {
      setLoading(true);
      setError(null);
      const res = await authFetch(`/api/separation/cases/${caseItem.id}/calculate-settlement`);
      if (res.ok) {
        const json = await res.json();
        const d = json.draft || {};
        setBasicSalary(d.basicSalary || 0);
        setGrossSalary(d.grossSalary || 0);
        setSalaryPayableUpToLwd(d.salaryPayableUpToLwd || 0);
        setLeaveEncashmentDays(d.leaveEncashmentDays || 0);
        setLeaveEncashmentAmount(d.leaveEncashmentAmount || 0);
        setOvertimePayable(d.overtimePayable || 0);
        setGratuityAmount(d.gratuityAmount || 0);
        setNoticePayableByCompany(d.noticePayableByCompany || 0);

        setLoanOutstandingBalance(d.loanOutstandingBalance || 0);
        setSalaryAdvanceBalance(d.salaryAdvanceBalance || 0);
        setNoticeShortfallRecovery(d.noticeShortfallRecovery || 0);
        setAssetDamageRecovery(d.assetDamageRecovery || 0);
        setTaxDeductions(d.taxDeductions || 0);
        setRemarks(d.remarks || '');
      } else {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.error || 'Failed to load settlement draft');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load settlement draft');
    } finally {
      setLoading(false);
    }
  };

  const totalPayables =
    Number(salaryPayableUpToLwd) +
    Number(leaveEncashmentAmount) +
    Number(overtimePayable) +
    Number(gratuityAmount) +
    Number(noticePayableByCompany);

  const totalDeductions =
    Number(loanOutstandingBalance) +
    Number(salaryAdvanceBalance) +
    Number(noticeShortfallRecovery) +
    Number(assetDamageRecovery) +
    Number(taxDeductions);

  const netPayable = totalPayables - totalDeductions;

  const handleSaveSettlement = async (status: 'DRAFT' | 'VERIFIED_BY_HR') => {
    if (!caseItem) return;
    try {
      setSaving(true);
      setError(null);
      const res = await authFetch('/api/separation/settlements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: caseItem.id,
          employeeId: caseItem.employeeId,
          companyId: caseItem.companyId,
          basicSalary,
          grossSalary,
          salaryPayableUpToLwd,
          leaveEncashmentDays,
          leaveEncashmentAmount,
          overtimePayable,
          gratuityAmount,
          noticePayableByCompany,
          loanOutstandingBalance,
          salaryAdvanceBalance,
          noticeShortfallRecovery,
          assetDamageRecovery,
          taxDeductions,
          totalPayables,
          totalDeductions,
          netPayable,
          status,
          remarks,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to save final settlement');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save final settlement');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen || !caseItem) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-950 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/30">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-white text-base">
                Final Settlement Engine
              </h3>
              <p className="text-xs text-emerald-300">
                Case: {caseItem.caseNumber} • {caseItem.employeeName} ({caseItem.employeeCode})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-emerald-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-slate-500 flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
              <span className="text-xs">Computing live attendance, leave balance, and loan ledgers...</span>
            </div>
          ) : (
            <>
              {/* Payables Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-emerald-100 pb-2">
                  <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    1. Payables to Employee
                  </h4>
                  <span className="text-xs font-bold text-emerald-800">
                    Subtotal: PKR {totalPayables.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Salary Payable to LWD
                    </label>
                    <input
                      type="number"
                      value={salaryPayableUpToLwd}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setSalaryPayableUpToLwd(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Leave Encashment (PKR)
                    </label>
                    <input
                      type="number"
                      value={leaveEncashmentAmount}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setLeaveEncashmentAmount(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Overtime Payable
                    </label>
                    <input
                      type="number"
                      value={overtimePayable}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setOvertimePayable(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Gratuity / Bonus
                    </label>
                    <input
                      type="number"
                      value={gratuityAmount}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setGratuityAmount(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Notice in Lieu (Company Pay)
                    </label>
                    <input
                      type="number"
                      value={noticePayableByCompany}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setNoticePayableByCompany(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Deductions Section */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between border-b border-rose-100 pb-2">
                  <h4 className="text-xs font-bold text-rose-900 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    2. Deductions & Recoveries
                  </h4>
                  <span className="text-xs font-bold text-rose-800">
                    Subtotal: PKR {totalDeductions.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Loan Outstanding (Ledger)
                    </label>
                    <input
                      type="number"
                      value={loanOutstandingBalance}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setLoanOutstandingBalance(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-rose-50/50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Salary Advance Balance
                    </label>
                    <input
                      type="number"
                      value={salaryAdvanceBalance}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setSalaryAdvanceBalance(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Notice Shortfall Recovery
                    </label>
                    <input
                      type="number"
                      value={noticeShortfallRecovery}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setNoticeShortfallRecovery(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Asset Damage / Loss
                    </label>
                    <input
                      type="number"
                      value={assetDamageRecovery}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setAssetDamageRecovery(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-rose-50/50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Tax & Legal Deductions
                    </label>
                    <input
                      type="number"
                      value={taxDeductions}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setTaxDeductions(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Net Payable Hero Card */}
              <div className="p-4 bg-slate-900 text-white rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-slate-400 text-xs uppercase font-bold block">
                    Net Final Settlement Amount
                  </span>
                  <span className={`text-xl font-bold ${netPayable >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    PKR {netPayable.toLocaleString()}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {netPayable >= 0
                      ? 'Net dues to be disbursed to employee via bank transfer or cheque.'
                      : 'Recoverable balance from employee upon exit clearance.'}
                  </p>
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Settlement Verification Remarks
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Verified by Payroll & Finance. Loan ledger verified with no objections."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveSettlement('DRAFT')}
              className="px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Save as Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveSettlement('VERIFIED_BY_HR')}
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck2 className="w-4 h-4" />}
              <span>Verify & Submit for Approval</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
