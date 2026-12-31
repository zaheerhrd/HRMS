import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  FileCheck,
  User,
  DollarSign,
  AlertTriangle,
  Building2,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LoanSettlement, EmployeeLoan } from '../../types/loan.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const LoanSettlementView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [settlements, setSettlements] = useState<LoanSettlement[]>([]);
  const [activeLoans, setActiveLoans] = useState<EmployeeLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);

  // Separation check state
  const [checkEmployeeId, setCheckEmployeeId] = useState('');
  const [separationCheckResult, setSeparationCheckResult] = useState<any | null>(null);
  const [checkingSeparation, setCheckingSeparation] = useState(false);

  const [formData, setFormData] = useState({
    loanId: '',
    settlementType: 'EARLY_FULL_PAYMENT',
    settlementDate: new Date().toISOString().slice(0, 10),
    outstandingPrincipal: '0',
    outstandingInterest: '0',
    outstandingCharges: '0',
    totalOutstanding: '0',
    rebateAmount: '0',
    waiverAmount: '0',
    settlementAmount: '0',
    paymentMethod: 'BANK_TRANSFER',
    referenceNumber: '',
    remarks: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const [setRes, loanRes] = await Promise.all([
        authFetch(`/api/loans/settlements?companyId=${selectedCompany.id}`),
        authFetch(`/api/loans/loans?companyId=${selectedCompany.id}`),
      ]);

      if (setRes.ok) setSettlements(await setRes.json());
      if (loanRes.ok) {
        const all: EmployeeLoan[] = await loanRes.json();
        setActiveLoans(all.filter((l) => l.loanStatus === 'ACTIVE'));
      }
    } catch (err) {
      console.error('Error fetching settlements:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleLoanSelect = (loanId: string) => {
    const loan = activeLoans.find((l) => l.id === loanId);
    if (!loan) return;
    const princ = parseFloat(String(loan.remainingPrincipal || '0')) || 0;
    const intr = parseFloat(String(loan.remainingInterest || '0')) || 0;
    const chrg = parseFloat(String(loan.remainingCharges || '0')) || 0;
    const tot = princ + intr + chrg;

    setFormData((prev) => ({
      ...prev,
      loanId,
      outstandingPrincipal: String(princ),
      outstandingInterest: String(intr),
      outstandingCharges: String(chrg),
      totalOutstanding: String(tot),
      settlementAmount: String(tot),
      rebateAmount: '0',
      waiverAmount: '0',
    }));
  };

  const handleCalculateSettlement = (rebateStr: string, waiverStr: string) => {
    const rebate = parseFloat(rebateStr) || 0;
    const waiver = parseFloat(waiverStr) || 0;
    const total = parseFloat(formData.totalOutstanding) || 0;
    const net = Math.max(0, total - rebate - waiver);
    setFormData((prev) => ({
      ...prev,
      rebateAmount: rebateStr,
      waiverAmount: waiverStr,
      settlementAmount: String(net),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    setSubmitting(true);
    setErrorMsg('');

    try {
      const res = await authFetch('/api/loans/settlements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          loanId: formData.loanId,
          settlementType: formData.settlementType,
          settlementDate: formData.settlementDate,
          outstandingPrincipal: parseFloat(formData.outstandingPrincipal),
          outstandingInterest: parseFloat(formData.outstandingInterest),
          outstandingCharges: parseFloat(formData.outstandingCharges),
          totalOutstanding: parseFloat(formData.totalOutstanding),
          rebateAmount: parseFloat(formData.rebateAmount),
          waiverAmount: parseFloat(formData.waiverAmount),
          settlementAmount: parseFloat(formData.settlementAmount),
          paymentMethod: formData.paymentMethod,
          referenceNumber: formData.referenceNumber,
          remarks: formData.remarks,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to execute settlement');
      }

      setShowModal(false);
      resetForm();
      fetchData();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckSeparation = async () => {
    if (!checkEmployeeId) return;
    try {
      setCheckingSeparation(true);
      const res = await authFetch(`/api/loans/separation/check/${checkEmployeeId}`);
      if (res.ok) {
        const result = await res.json();
        setSeparationCheckResult(result);
      }
    } catch (err) {
      console.error('Error running separation check:', err);
    } finally {
      setCheckingSeparation(false);
    }
  };

  const resetForm = () => {
    setFormData({
      loanId: '',
      settlementType: 'EARLY_FULL_PAYMENT',
      settlementDate: new Date().toISOString().slice(0, 10),
      outstandingPrincipal: '0',
      outstandingInterest: '0',
      outstandingCharges: '0',
      totalOutstanding: '0',
      rebateAmount: '0',
      waiverAmount: '0',
      settlementAmount: '0',
      paymentMethod: 'BANK_TRANSFER',
      referenceNumber: '',
      remarks: '',
    });
    setErrorMsg('');
  };

  const filtered = settlements.filter(
    (s) =>
      s.settlementNumber.toLowerCase().includes(search.toLowerCase()) ||
      (s.loanNumber && s.loanNumber.toLowerCase().includes(search.toLowerCase())) ||
      (s.employeeName && s.employeeName.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Loan Settlement & Early Foreclosure</h2>
          <p className="text-sm text-slate-500 mt-1">
            Execute early loan repayments, interest rebates, exceptional waivers, and employee separation clearance.
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded-xl transition shadow-xs"
        >
          <ShieldCheck className="w-4 h-4" />
          Process Loan Settlement
        </button>
      </div>

      {/* Employee Separation / Exit Clearance Helper Card */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-emerald-600" />
            <h3 className="font-semibold text-slate-900 text-sm">
              Employee Separation & Exit Clearance Check
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Mandatory check prior to Final Settlement (F&F) processing
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <EmployeeSearchSelect
            employees={activeLoans}
            value={checkEmployeeId}
            getValue={(l) => l.employeeId}
            includeInactive
            onChange={(val) => {
              setCheckEmployeeId(val);
              setSeparationCheckResult(null);
            }}
            placeholder="Search employee by ID or name..."
            allowClear
            className="flex-1"
          />
          <button
            type="button"
            onClick={handleCheckSeparation}
            disabled={checkingSeparation || !checkEmployeeId}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-xl transition disabled:opacity-50"
          >
            {checkingSeparation ? 'Auditing...' : 'Check Clearance Status'}
          </button>
        </div>

        {separationCheckResult && (
          <div className="mt-4 p-4 rounded-xl border bg-white">
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-sm text-slate-900">
                Clearance Result: {separationCheckResult.employeeName}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  separationCheckResult.clearedForExit
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {separationCheckResult.clearedForExit ? '✓ CLEARED FOR EXIT' : '✕ CLEARANCE BLOCKED'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Total Outstanding Loan / Advance Liability:{' '}
              <strong className="text-rose-600">
                Rs. {Number(separationCheckResult.totalLiabilityAmount).toLocaleString()}
              </strong>
            </p>
            {separationCheckResult.activeLoans && separationCheckResult.activeLoans.length > 0 && (
              <div className="mt-2 text-xs text-slate-500">
                Must settle {separationCheckResult.activeLoans.length} active loan(s) before Final Settlement voucher release.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Settlements Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search settlement #, employee..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <span className="text-xs text-slate-500">
            Total Settled Accounts: <strong>{settlements.length}</strong>
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading settlements...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <FileCheck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-700">No settled loans yet</p>
            <p className="text-sm text-slate-400 mt-1">Settled and closed loans will be listed here with audit receipts</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Settlement #</th>
                  <th className="px-6 py-4">Loan Ref</th>
                  <th className="px-6 py-4">Borrower</th>
                  <th className="px-6 py-4">Type</th>
                  <th className="px-6 py-4 text-right">Settled Amount (PKR)</th>
                  <th className="px-6 py-4 text-right">Rebate / Waiver</th>
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4 font-mono font-medium text-slate-900">
                      {s.settlementNumber}
                    </td>
                    <td className="px-6 py-4 font-mono text-emerald-700">{s.loanNumber}</td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{s.employeeName}</div>
                      <div className="text-xs text-slate-400">{s.employeeCode}</div>
                    </td>
                    <td className="px-6 py-4 text-xs font-medium text-slate-700">
                      {s.settlementType.replace('_', ' ')}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-slate-900">
                      Rs. {Number(s.settlementAmount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-right text-xs text-emerald-600">
                      Rs. {(parseFloat(String(s.rebateAmount || '0')) + parseFloat(String(s.waiverAmount || '0'))).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">
                      {formatDate(s.settlementDate)}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">
                        {formatStatusLabel(s.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Settlement Processing Modal */}
      {showModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowModal(false)}
          title="Process Loan Early Foreclosure & Settlement"
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Select Active Loan <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={formData.loanId}
                onChange={(e) => handleLoanSelect(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Select loan to settle</option>
                {activeLoans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.loanNumber} - {l.employeeName} (Outstanding: Rs.{' '}
                    {Number(l.outstandingBalance).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Settlement Type
                </label>
                <select
                  value={formData.settlementType}
                  onChange={(e) => setFormData({ ...formData, settlementType: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="EARLY_FULL_PAYMENT">Early Full Foreclosure</option>
                  <option value="FINAL_SETTLEMENT_DEDUCTION">Final Settlement (Exit Deduction)</option>
                  <option value="COMPANY_WAIVER">Exceptional Company Waiver</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Settlement Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={formData.settlementDate}
                  onChange={(e) => setFormData({ ...formData, settlementDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 col-span-2">
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>Gross Outstanding Liability:</span>
                  <span className="font-bold text-slate-900">
                    Rs. {Number(formData.totalOutstanding).toLocaleString()}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Early Rebate / Concession (PKR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.rebateAmount}
                  onChange={(e) => handleCalculateSettlement(e.target.value, formData.waiverAmount)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Exceptional Waiver (PKR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.waiverAmount}
                  onChange={(e) => handleCalculateSettlement(formData.rebateAmount, e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Final Net Settlement Due (PKR) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={formData.settlementAmount}
                  onChange={(e) => setFormData({ ...formData, settlementAmount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-bold text-emerald-700 bg-emerald-50/30"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Payment Mode
                </label>
                <select
                  value={formData.paymentMethod}
                  onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="BANK_TRANSFER">Bank Deposit</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="PAYROLL_ADJUSTMENT">Final Salary Adjustment</option>
                  <option value="CASH">Petty Cash</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Reference #
                </label>
                <input
                  type="text"
                  placeholder="Receipt / Voucher #"
                  value={formData.referenceNumber}
                  onChange={(e) => setFormData({ ...formData, referenceNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Settlement Reason & Remarks
              </label>
              <textarea
                rows={2}
                placeholder="Reason for early settlement or waiver approval..."
                value={formData.remarks}
                onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !formData.loanId}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition shadow-xs disabled:opacity-50"
              >
                {submitting ? 'Processing...' : 'Confirm Settlement & Close Loan'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
