import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Banknote,
  DollarSign,
  Calendar,
  Building2,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LoanDisbursement, EmployeeLoan } from '../../types/loan.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const LoanDisbursementView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [disbursements, setDisbursements] = useState<LoanDisbursement[]>([]);
  const [pendingLoans, setPendingLoans] = useState<EmployeeLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [formData, setFormData] = useState({
    loanId: '',
    disbursementAmount: '',
    disbursementDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'BANK_TRANSFER',
    bankName: 'HBL - Habib Bank Limited',
    accountNumber: '',
    referenceNumber: '',
    remarks: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const [disbRes, loanRes] = await Promise.all([
        authFetch(`/api/loans/disbursements?companyId=${selectedCompany.id}`),
        authFetch(`/api/loans/loans?companyId=${selectedCompany.id}`),
      ]);

      if (disbRes.ok) setDisbursements(await disbRes.json());
      if (loanRes.ok) {
        const allLoans: EmployeeLoan[] = await loanRes.json();
        // Filter loans eligible for disbursement
        setPendingLoans(
          allLoans.filter((l) => ['APPROVED', 'DISBURSEMENT_PENDING'].includes(l.loanStatus))
        );
      }
    } catch (err) {
      console.error('Error fetching disbursement data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleLoanSelect = (loanId: string) => {
    const loan = pendingLoans.find((l) => l.id === loanId);
    setFormData((prev) => ({
      ...prev,
      loanId,
      disbursementAmount: loan ? String(loan.approvedAmount) : '',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    setSubmitting(true);
    setErrorMsg('');

    try {
      const res = await authFetch('/api/loans/disbursements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          loanId: formData.loanId,
          disbursementAmount: parseFloat(formData.disbursementAmount),
          disbursementDate: formData.disbursementDate,
          paymentMethod: formData.paymentMethod,
          bankName: formData.bankName,
          accountNumber: formData.accountNumber,
          referenceNumber: formData.referenceNumber,
          remarks: formData.remarks,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to record disbursement');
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

  const resetForm = () => {
    setFormData({
      loanId: '',
      disbursementAmount: '',
      disbursementDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'BANK_TRANSFER',
      bankName: 'HBL - Habib Bank Limited',
      accountNumber: '',
      referenceNumber: '',
      remarks: '',
    });
    setErrorMsg('');
  };

  const filtered = disbursements.filter(
    (d) =>
      d.disbursementNumber.toLowerCase().includes(search.toLowerCase()) ||
      d.loanNumber.toLowerCase().includes(search.toLowerCase()) ||
      d.employeeName.toLowerCase().includes(search.toLowerCase()) ||
      (d.referenceNumber && d.referenceNumber.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Loan Disbursement</h2>
          <p className="text-sm text-slate-500 mt-1">
            Execute and record funds payout for approved loans. Automatically activates loan and generates repayment schedule.
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded-xl transition shadow-xs"
        >
          <CreditCard className="w-4 h-4" />
          Disburse Loan Funds
        </button>
      </div>

      {/* Pending Sanctions Alert if any */}
      {pendingLoans.length > 0 && (
        <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-xl text-amber-700">
              <Banknote className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-semibold text-amber-900 text-sm">
                {pendingLoans.length} Approved Loans Ready for Payout
              </h4>
              <p className="text-xs text-amber-700 mt-0.5">
                Total approved amount pending disbursement: Rs.{' '}
                {pendingLoans
                  .reduce((sum, l) => sum + (parseFloat(String(l.approvedAmount || '0')) || 0), 0)
                  .toLocaleString()}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              resetForm();
              if (pendingLoans.length > 0) handleLoanSelect(pendingLoans[0].id);
              setShowModal(true);
            }}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg transition"
          >
            Disburse Now
          </button>
        </div>
      )}

      {/* Disbursements History Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by voucher #, loan #, employee..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <span className="text-xs text-slate-500">
            Total Disbursed: <strong>Rs. {disbursements.reduce((sum, d) => sum + (parseFloat(String(d.disbursementAmount || (d as any).disbursedAmount || '0')) || 0), 0).toLocaleString()}</strong>
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading disbursements...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <CreditCard className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-700">No disbursements recorded yet</p>
            <p className="text-sm text-slate-400 mt-1">Disburse funds for approved loans to see records here</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Voucher #</th>
                  <th className="px-6 py-4">Loan Ref</th>
                  <th className="px-6 py-4">Borrower</th>
                  <th className="px-6 py-4 text-right">Amount (PKR)</th>
                  <th className="px-6 py-4">Payment Method</th>
                  <th className="px-6 py-4">Disbursement Date</th>
                  <th className="px-6 py-4">Ref / Transaction</th>
                  <th className="px-6 py-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4 font-mono font-medium text-slate-900">
                      {d.disbursementNumber}
                    </td>
                    <td className="px-6 py-4 font-mono text-emerald-700">{d.loanNumber}</td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{d.employeeName}</div>
                      <div className="text-xs text-slate-400">{d.employeeCode}</div>
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-slate-900 whitespace-nowrap tabular-nums">
                      {Number(d.disbursementAmount || (d as any).disbursedAmount || 0).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-xs font-medium text-slate-700">
                      {d.paymentMethod.replace('_', ' ')}
                      {d.bankName && <div className="text-[11px] text-slate-400">{d.bankName}</div>}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">
                      {formatDate(d.disbursementDate)}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-slate-500">
                      {d.referenceNumber || (d as any).transactionReference || 'N/A'}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">
                        {formatStatusLabel(d.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Disbursement Modal */}
      {showModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowModal(false)}
          title="Disburse Approved Loan Funds"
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
                Select Approved Loan <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={formData.loanId}
                onChange={(e) => handleLoanSelect(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Select loan ready for disbursement</option>
                {pendingLoans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.loanNumber} - {l.employeeName} ({l.loanTypeName || l.typeName || 'Loan'} • Rs.{' '}
                    {Number(l.approvedAmount).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Disbursement Amount (PKR) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  value={formData.disbursementAmount}
                  onChange={(e) => setFormData({ ...formData, disbursementAmount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Disbursement Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={formData.disbursementDate}
                  onChange={(e) => setFormData({ ...formData, disbursementDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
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
                  <option value="BANK_TRANSFER">Bank Direct Transfer</option>
                  <option value="CHEQUE">Company Cheque</option>
                  <option value="PAYROLL">Credit to Next Payroll</option>
                  <option value="CASH">Petty Cash</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Bank / Cash Name
                </label>
                <input
                  type="text"
                  value={formData.bankName}
                  onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Reference / Cheque #
                </label>
                <input
                  type="text"
                  placeholder="e.g. FT-992014 or CHQ-0029"
                  value={formData.referenceNumber}
                  onChange={(e) => setFormData({ ...formData, referenceNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Account Number
                </label>
                <input
                  type="text"
                  placeholder="Employee bank account #"
                  value={formData.accountNumber}
                  onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Disbursement Remarks
              </label>
              <textarea
                rows={2}
                placeholder="Audit notes or transaction references..."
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
                {submitting ? 'Processing...' : 'Confirm & Disburse'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
