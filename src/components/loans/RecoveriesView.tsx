import React, { useState, useEffect } from 'react';
import {
  RotateCcw,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Banknote,
  DollarSign,
  Calendar,
  Building2,
  Receipt,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LoanRecovery, EmployeeLoan } from '../../types/loan.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const RecoveriesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [recoveries, setRecoveries] = useState<LoanRecovery[]>([]);
  const [activeLoans, setActiveLoans] = useState<EmployeeLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [formData, setFormData] = useState({
    loanId: '',
    recoveryType: 'MANUAL_CASH',
    recoveredAmount: '',
    recoveryDate: new Date().toISOString().slice(0, 10),
    paymentReference: '',
    remarks: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const [recRes, loanRes] = await Promise.all([
        authFetch(`/api/loans/recoveries?companyId=${selectedCompany.id}`),
        authFetch(`/api/loans/loans?companyId=${selectedCompany.id}`),
      ]);

      if (recRes.ok) setRecoveries(await recRes.json());
      if (loanRes.ok) {
        const all: EmployeeLoan[] = await loanRes.json();
        setActiveLoans(all.filter((l) => l.loanStatus === 'ACTIVE'));
      }
    } catch (err) {
      console.error('Error fetching recoveries:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    setSubmitting(true);
    setErrorMsg('');

    try {
      const res = await authFetch('/api/loans/recoveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          loanId: formData.loanId,
          recoveryType: formData.recoveryType,
          recoveredAmount: parseFloat(formData.recoveredAmount),
          recoveryDate: formData.recoveryDate,
          paymentReference: formData.paymentReference,
          remarks: formData.remarks,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to record manual recovery');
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
      recoveryType: 'MANUAL_CASH',
      recoveredAmount: '',
      recoveryDate: new Date().toISOString().slice(0, 10),
      paymentReference: '',
      remarks: '',
    });
    setErrorMsg('');
  };

  const filtered = recoveries.filter(
    (r) =>
      r.recoveryNumber.toLowerCase().includes(search.toLowerCase()) ||
      (r.loanNumber && r.loanNumber.toLowerCase().includes(search.toLowerCase())) ||
      (r.employeeName && r.employeeName.toLowerCase().includes(search.toLowerCase())) ||
      (r.paymentReference && r.paymentReference.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Loan & Advance Recoveries</h2>
          <p className="text-sm text-slate-500 mt-1">
            Complete audit trail of collected loan repayments via payroll deduction, manual bank deposits, or cash.
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded-xl transition shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Record Direct Recovery
        </button>
      </div>

      {/* Search and Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search receipt #, employee, loan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <span className="text-xs text-slate-500">
            Total Recovered Amount:{' '}
            <strong className="text-emerald-700">
              Rs. {recoveries.reduce((sum, r) => sum + (parseFloat(String(r.totalRecoveredAmount || r.recoveredAmount || '0')) || 0), 0).toLocaleString()}
            </strong>
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading recoveries audit trail...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Receipt className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-700">No recovery records found</p>
            <p className="text-sm text-slate-400 mt-1">Processed payroll installments and direct payments appear here</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Receipt #</th>
                  <th className="px-6 py-4">Loan #</th>
                  <th className="px-6 py-4">Borrower</th>
                  <th className="px-6 py-4 text-right">Recovered (PKR)</th>
                  <th className="px-6 py-4">Recovery Mode</th>
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4">Reference</th>
                  <th className="px-6 py-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4 font-mono font-medium text-slate-900">
                      {r.recoveryNumber}
                    </td>
                    <td className="px-6 py-4 font-mono text-emerald-700">{r.loanNumber}</td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{r.employeeName}</div>
                      <div className="text-xs text-slate-400">{r.employeeCode}</div>
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-emerald-600">
                      Rs. {Number(r.recoveredAmount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-xs font-semibold text-slate-700">
                      <span className="px-2 py-0.5 bg-slate-100 rounded-md">
                        {r.recoveryType.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">
                      {formatDate(r.recoveryDate)}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-slate-500">
                      {r.paymentReference || 'N/A'}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual Recovery Modal */}
      {showModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowModal(false)}
          title="Record Direct / Manual Loan Repayment"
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
                Active Loan <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={formData.loanId}
                onChange={(e) => setFormData({ ...formData, loanId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Select active loan</option>
                {activeLoans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.loanNumber} - {l.employeeName} (Bal: Rs. {Number(l.outstandingBalance).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Payment Mode
                </label>
                <select
                  value={formData.recoveryType}
                  onChange={(e) => setFormData({ ...formData, recoveryType: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="MANUAL_BANK">Direct Bank Transfer / Deposit</option>
                  <option value="MANUAL_CASH">Cash Office Collection</option>
                  <option value="CHEQUE">Cheque / Demand Draft</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Amount Received (PKR) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  placeholder="e.g. 25000"
                  value={formData.recoveredAmount}
                  onChange={(e) => setFormData({ ...formData, recoveredAmount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Recovery Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={formData.recoveryDate}
                  onChange={(e) => setFormData({ ...formData, recoveryDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Bank / Transaction Slip #
                </label>
                <input
                  type="text"
                  placeholder="e.g. SLIP-89102"
                  value={formData.paymentReference}
                  onChange={(e) => setFormData({ ...formData, paymentReference: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Remarks / Narrative
              </label>
              <textarea
                rows={2}
                placeholder="Audit notes..."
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
                disabled={submitting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition shadow-xs disabled:opacity-50"
              >
                {submitting ? 'Recording...' : 'Save Recovery'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
