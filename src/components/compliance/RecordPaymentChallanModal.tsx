import React, { useState, useEffect } from 'react';
import {
  X,
  CreditCard,
  Building2,
  Calendar,
  DollarSign,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';

interface RecordPaymentChallanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const RecordPaymentChallanModal: React.FC<RecordPaymentChallanModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [statutoryCategory, setStatutoryCategory] = useState<'EOBI' | 'SOCIAL_SECURITY' | 'INCOME_TAX' | 'PROFESSIONAL_TAX'>('EOBI');
  const [periodMonth, setPeriodMonth] = useState('October 2026');
  const [fiscalYear, setFiscalYear] = useState('FY 2026-27');
  const [bankName, setBankName] = useState('National Bank of Pakistan (NBP)');
  const [challanNumber, setChallanNumber] = useState('');
  const [cprOrRefNumber, setCprOrRefNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState(new Date().toISOString().split('T')[0]);
  const [calculatedLiability, setCalculatedLiability] = useState(185000);
  const [amountPaid, setAmountPaid] = useState(185000);
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId) {
      setError('Please select an active company first.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      const res = await authFetch('/api/compliance/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompanyId,
          statutoryCategory,
          periodMonth,
          fiscalYear,
          bankName,
          challanNumber,
          cprOrRefNumber,
          paymentDate,
          dueDate,
          calculatedLiability,
          amountPaid,
          notes,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to record payment');
      }

      onSuccess();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white text-slate-900 rounded-2xl shadow-xl max-w-lg w-full p-6 my-8 animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900">Record Statutory Deposit / CPR</h3>
              <p className="text-xs text-slate-500">Challan payment for EOBI, PESSI, Withholding Tax, or Professional Tax</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Statutory Category</label>
              <select
                value={statutoryCategory}
                onChange={(e) => {
                  const cat = e.target.value as any;
                  setStatutoryCategory(cat);
                  if (cat === 'EOBI') setBankName('National Bank of Pakistan (NBP)');
                  else if (cat === 'SOCIAL_SECURITY') setBankName('Bank of Punjab (BOP)');
                  else if (cat === 'INCOME_TAX') setBankName('State Bank of Pakistan (SBP) / NBP');
                  else setBankName('National Bank of Pakistan (NBP)');
                }}
                className="w-full px-3 py-2 text-xs text-slate-900 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="EOBI" className="text-slate-900 bg-white">EOBI (Federal)</option>
                <option value="SOCIAL_SECURITY" className="text-slate-900 bg-white">Social Security (PESSI / KPESSI)</option>
                <option value="INCOME_TAX" className="text-slate-900 bg-white">Income Tax Withholding (FBR CPR)</option>
                <option value="PROFESSIONAL_TAX" className="text-slate-900 bg-white">Professional Tax (Provincial Excise)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payroll Period / Month</label>
              <input
                type="text"
                required
                placeholder="e.g. October 2026"
                value={periodMonth}
                onChange={(e) => setPeriodMonth(e.target.value)}
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Challan / Form #</label>
              <input
                type="text"
                required
                placeholder="e.g. EOBI-CH-2026-9941"
                value={challanNumber}
                onChange={(e) => setChallanNumber(e.target.value)}
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">CPR / Bank Scroll #</label>
              <input
                type="text"
                required
                placeholder="e.g. CPR-EOBI-9982410"
                value={cprOrRefNumber}
                onChange={(e) => setCprOrRefNumber(e.target.value)}
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Deposit Bank & Branch</label>
            <input
              type="text"
              required
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="w-full px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date</label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Statutory Due Date</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Calculated Liability (PKR)</label>
              <input
                type="number"
                step="any"
                required
                value={calculatedLiability}
                onChange={(e) => setCalculatedLiability(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Actual Amount Deposited (PKR)</label>
              <input
                type="number"
                step="any"
                required
                value={amountPaid}
                onChange={(e) => setAmountPaid(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 font-bold text-emerald-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Verification Remarks / Notes</label>
            <textarea
              rows={2}
              placeholder="e.g. Verified with October 2026 payroll contribution ledger. Zero variance."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save & Reconcile Deposit</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
