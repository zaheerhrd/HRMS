import React, { useState, useEffect } from 'react';
import {
  Zap,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Banknote,
  DollarSign,
  Calendar,
  User,
  CreditCard,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { SalaryAdvance } from '../../types/loan.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const SalaryAdvancesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [advances, setAdvances] = useState<SalaryAdvance[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [showDisburseModal, setShowDisburseModal] = useState(false);
  const [selectedAdv, setSelectedAdv] = useState<SalaryAdvance | null>(null);

  const [formData, setFormData] = useState({
    employeeId: '',
    salaryPeriodMonth: new Date().toISOString().slice(0, 7),
    requestedAmount: '',
    reason: '',
    recoveryMethod: 'FULL_NEXT_PAYROLL',
    installmentsCount: 1,
  });

  const [disburseData, setDisburseData] = useState({
    paymentMethod: 'BANK_TRANSFER',
    bankName: 'HBL - Habib Bank Limited',
    referenceNumber: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const [advRes, empRes] = await Promise.all([
        authFetch(`/api/loans/advances?companyId=${selectedCompany.id}`),
        authFetch(`/api/employees?companyId=${selectedCompany.id}`),
      ]);

      if (advRes.ok) setAdvances(await advRes.json());
      if (empRes.ok) {
        const d = await empRes.json();
        setEmployeesList(Array.isArray(d) ? d : d.employees || d.data || []);
      }
    } catch (err) {
      console.error('Error fetching advances data:', err);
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
      const res = await authFetch('/api/loans/advances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          employeeId: formData.employeeId,
          recoveryMonth: formData.salaryPeriodMonth,
          salaryPeriodMonth: formData.salaryPeriodMonth,
          requestedAmount: parseFloat(formData.requestedAmount),
          reason: formData.reason,
          recoveryMethod: formData.recoveryMethod,
          installmentsCount: Number(formData.installmentsCount || 1),
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to submit salary advance');
      }

      setShowApplyModal(false);
      resetForm();
      fetchData();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (id: string) => {
    try {
      const res = await authFetch(`/api/loans/advances/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comments: 'Approved salary advance request' }),
      });
      if (res.ok) fetchData();
    } catch (err) {
      console.error('Error approving advance:', err);
    }
  };

  const handleDisburse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdv) return;
    setSubmitting(true);

    try {
      const res = await authFetch(`/api/loans/advances/${selectedAdv.id}/disburse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMethod: disburseData.paymentMethod,
          bankName: disburseData.bankName,
          referenceNumber: disburseData.referenceNumber,
        }),
      });

      if (res.ok) {
        setShowDisburseModal(false);
        setSelectedAdv(null);
        fetchData();
      }
    } catch (err) {
      console.error('Error disbursing advance:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      employeeId: '',
      salaryPeriodMonth: new Date().toISOString().slice(0, 7),
      requestedAmount: '',
      reason: '',
      recoveryMethod: 'FULL_NEXT_PAYROLL',
      installmentsCount: 1,
    });
    setErrorMsg('');
  };

  const filtered = advances.filter((a) => {
    const matchSearch =
      a.advanceNumber.toLowerCase().includes(search.toLowerCase()) ||
      (a.employeeName && a.employeeName.toLowerCase().includes(search.toLowerCase())) ||
      (a.employeeCode && a.employeeCode.toLowerCase().includes(search.toLowerCase())) ||
      (a.reason && a.reason.toLowerCase().includes(search.toLowerCase()));
    const matchStatus = statusFilter === 'ALL' || a.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Salary Advances</h2>
          <p className="text-sm text-slate-500 mt-1">
            Short-term advances against upcoming monthly salary with automated single or multi-pay-cycle payroll recovery.
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowApplyModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded-xl transition shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Request Salary Advance
        </button>
      </div>

      {/* Filter and Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search advances by employee..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {['ALL', 'PENDING', 'APPROVED', 'DISBURSED', 'RECOVERED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' ? 'All Advances' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading salary advances...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Zap className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-700">No salary advances found</p>
            <p className="text-sm text-slate-400 mt-1">Submit an emergency advance request to track it here</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Advance #</th>
                  <th className="px-6 py-4">Employee</th>
                  <th className="px-6 py-4 text-right">Requested (PKR)</th>
                  <th className="px-6 py-4 text-right">Recovered</th>
                  <th className="px-6 py-4 text-right">Balance</th>
                  <th className="px-6 py-4">Salary Period</th>
                  <th className="px-6 py-4">Recovery Method</th>
                  <th className="px-6 py-4 text-center">Status</th>
                  <th className="px-6 py-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((adv) => (
                  <tr key={adv.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4 font-mono font-medium text-slate-900">
                      {adv.advanceNumber}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{adv.employeeName}</div>
                      <div className="text-xs text-slate-400">{adv.employeeCode}</div>
                    </td>
                    <td className="px-6 py-4 text-right font-medium text-slate-900">
                      Rs. {Number(adv.requestedAmount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-right text-emerald-600 font-medium">
                      Rs. {Number(adv.recoveredAmount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-slate-900">
                      Rs. {Number(adv.balanceAmount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-xs font-medium text-slate-800">
                      {adv.salaryPeriodMonth || adv.recoveryMonth}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">
                      {adv.recoveryMethod === 'NEXT_PAYROLL_FULL' ? 'Single Next Month' : 'Multi-Cycle / Custom'}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span
                        className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                          adv.status === 'RECOVERED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : adv.status === 'DISBURSED'
                            ? 'bg-teal-100 text-teal-800'
                            : adv.status === 'APPROVED'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {formatStatusLabel(adv.status)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        {adv.status === 'PENDING' && (
                          <button
                            onClick={() => handleApprove(adv.id)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition"
                          >
                            Approve
                          </button>
                        )}
                        {adv.status === 'APPROVED' && (
                          <button
                            onClick={() => {
                              setSelectedAdv(adv);
                              setShowDisburseModal(true);
                            }}
                            className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold transition"
                          >
                            Disburse
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Apply Modal */}
      {showApplyModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowApplyModal(false)}
          title="Request Salary Advance"
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Employee <span className="text-rose-500">*</span>
                </label>
                <EmployeeSearchSelect
                  employees={employeesList || []}
                  value={formData.employeeId}
                  onChange={(val) => setFormData({ ...formData, employeeId: val })}
                  placeholder="Search employee by ID or name..."
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Target Salary Month
                </label>
                <input
                  type="month"
                  required
                  value={formData.salaryPeriodMonth}
                  onChange={(e) => setFormData({ ...formData, salaryPeriodMonth: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Requested Amount (PKR) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  placeholder="e.g. 50000"
                  value={formData.requestedAmount}
                  onChange={(e) => setFormData({ ...formData, requestedAmount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Recovery Strategy
                </label>
                <select
                  value={formData.recoveryMethod}
                  onChange={(e) => setFormData({ ...formData, recoveryMethod: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="FULL_NEXT_PAYROLL">Deduct 100% in Next Payroll</option>
                  <option value="SPREAD_ACROSS_MONTHS">Spread Over 2-3 Months</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Reason for Advance <span className="text-rose-500">*</span>
              </label>
              <textarea
                required
                rows={2}
                placeholder="State the emergency reason..."
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition shadow-xs disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Disburse Modal */}
      {showDisburseModal && selectedAdv && (
        <Modal
          isOpen={true}
          onClose={() => setShowDisburseModal(false)}
          title={`Disburse Advance - ${selectedAdv.advanceNumber}`}
        >
          <form onSubmit={handleDisburse} className="space-y-4">
            <div className="bg-slate-50 p-4 rounded-xl text-sm space-y-1">
              <div>
                <span className="text-slate-400">Employee:</span> <strong>{selectedAdv.employeeName}</strong>
              </div>
              <div>
                <span className="text-slate-400">Approved Amount:</span>{' '}
                <strong className="text-emerald-700">Rs. {Number(selectedAdv.requestedAmount).toLocaleString()}</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Payment Mode
                </label>
                <select
                  value={disburseData.paymentMethod}
                  onChange={(e) => setDisburseData({ ...disburseData, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="BANK_TRANSFER">Bank Direct Transfer</option>
                  <option value="CASH">Cash Voucher</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Reference #
                </label>
                <input
                  type="text"
                  placeholder="e.g. TR-202610"
                  value={disburseData.referenceNumber}
                  onChange={(e) => setDisburseData({ ...disburseData, referenceNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDisburseModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition shadow-xs"
              >
                {submitting ? 'Processing...' : 'Confirm Disburse'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
