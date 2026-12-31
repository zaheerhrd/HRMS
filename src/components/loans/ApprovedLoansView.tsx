import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Search,
  Banknote,
  DollarSign,
  Calendar,
  User,
  ArrowRight,
  TrendingDown,
  Layers,
  FileText,
  Clock,
  Eye,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { EmployeeLoan } from '../../types/loan.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface ApprovedLoansViewProps {
  onNavigateSubView?: (view: any) => void;
}

export const ApprovedLoansView: React.FC<ApprovedLoansViewProps> = ({ onNavigateSubView }) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [loans, setLoans] = useState<EmployeeLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedLoan, setSelectedLoan] = useState<EmployeeLoan | null>(null);

  const fetchLoans = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/loans/loans?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setLoans(data);
      }
    } catch (err) {
      console.error('Error fetching approved loans:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLoans();
  }, [selectedCompany]);

  const filtered = loans.filter((loan) => {
    const matchSearch =
      loan.loanNumber.toLowerCase().includes(search.toLowerCase()) ||
      (loan.employeeName && loan.employeeName.toLowerCase().includes(search.toLowerCase())) ||
      (loan.employeeCode && loan.employeeCode.toLowerCase().includes(search.toLowerCase())) ||
      (loan.typeName && loan.typeName.toLowerCase().includes(search.toLowerCase()));
    const matchStatus = statusFilter === 'ALL' || loan.loanStatus === statusFilter;
    return matchSearch && matchStatus;
  });

  const getLoanStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">Active</span>;
      case 'DISBURSEMENT_PENDING':
      case 'APPROVED':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">Awaiting Disbursement</span>;
      case 'SETTLED':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">Settled</span>;
      case 'CLOSED':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-slate-100 text-slate-800">Closed</span>;
      default:
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-slate-100 text-slate-700">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Approved & Active Loans Master</h2>
          <p className="text-sm text-slate-500 mt-1">
            Track sanctioned loans, remaining balances, repayments, and settlement progression.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="text-xs text-slate-400 block font-medium">Total Sanctioned</span>
            <span className="text-lg font-bold text-slate-900">
              Rs. {loans.reduce((sum, l) => sum + (parseFloat(String(l.approvedAmount || '0')) || 0), 0).toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search loan #, employee name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {['ALL', 'ACTIVE', 'DISBURSEMENT_PENDING', 'SETTLED', 'CLOSED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' ? 'All Loans' : st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Loans Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading approved loans...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Banknote className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-700">No loans found</p>
            <p className="text-sm text-slate-400 mt-1">No sanctioned loans meet current filter criteria</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Loan #</th>
                  <th className="px-4 py-3 whitespace-nowrap">Employee</th>
                  <th className="px-4 py-3 whitespace-nowrap">Loan Type</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Sanctioned (PKR)</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Recovered</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Outstanding</th>
                  <th className="px-4 py-3 text-center whitespace-nowrap">Installments</th>
                  <th className="px-4 py-3 text-center whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-center whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((loan) => (
                  <tr key={loan.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-4 py-3 font-mono font-medium text-slate-900 whitespace-nowrap">
                      <div>{loan.loanNumber}</div>
                      {loan.disbursementDate && (
                        <div className="text-[11px] font-sans text-slate-400 whitespace-nowrap mt-0.5">
                          Disb: {formatDate(loan.disbursementDate)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 whitespace-nowrap">{loan.employeeName}</div>
                      <div className="text-xs text-slate-400 whitespace-nowrap">{loan.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{loan.typeName}</td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900 whitespace-nowrap tabular-nums">
                      Rs. {Number(loan.approvedAmount).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-600 font-medium whitespace-nowrap tabular-nums">
                      Rs. {Number(loan.totalRecovered).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 whitespace-nowrap tabular-nums">
                      Rs. {Number(loan.outstandingBalance).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span className="text-xs font-medium text-slate-700">
                        {loan.paidInstallments} / {loan.totalInstallments}
                      </span>
                      <div className="w-16 bg-slate-200 rounded-full h-1.5 mx-auto mt-1">
                        <div
                          className="bg-emerald-500 h-1.5 rounded-full"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round((loan.paidInstallments / (loan.totalInstallments || 1)) * 100)
                            )}%`,
                          }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">{getLoanStatusBadge(loan.loanStatus)}</td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <button
                        onClick={() => setSelectedLoan(loan)}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Loan Detail Modal */}
      {selectedLoan && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedLoan(null)}
          title={`Loan Overview - ${selectedLoan.loanNumber}`}
        >
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl">
              <div>
                <span className="text-xs text-slate-400 block">Borrower</span>
                <span className="font-semibold text-slate-900">{selectedLoan.employeeName}</span>
                <span className="text-xs text-slate-400 block">({selectedLoan.employeeCode})</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Loan Scheme</span>
                <span className="font-semibold text-slate-900">{selectedLoan.typeName}</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Status</span>
                <div className="mt-1">{getLoanStatusBadge(selectedLoan.loanStatus)}</div>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Sanctioned Principal</span>
                <span className="font-bold text-slate-900 text-base">
                  Rs. {Number(selectedLoan.approvedAmount).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Outstanding Balance</span>
                <span className="font-bold text-rose-600 text-base">
                  Rs. {Number(selectedLoan.outstandingBalance).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Monthly Installment</span>
                <span className="font-bold text-emerald-600 text-base">
                  Rs. {Number(selectedLoan.installmentAmount).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Total Recovered</span>
                <span className="font-semibold text-slate-900">
                  Rs. {Number(selectedLoan.totalRecovered).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Tenure Progress</span>
                <span className="font-semibold text-slate-900">
                  {selectedLoan.paidInstallments} of {selectedLoan.totalInstallments} months paid
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Interest Method</span>
                <span className="font-semibold text-slate-900">{selectedLoan.interestMethod}</span>
              </div>
            </div>

            {selectedLoan.schedules && selectedLoan.schedules.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-2">
                  Repayment Schedule Summary
                </h4>
                <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-700 uppercase font-semibold sticky top-0">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Due Date</th>
                        <th className="px-3 py-2 text-right">Installment</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                        <th className="px-3 py-2 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedLoan.schedules.map((sch) => (
                        <tr key={sch.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono">{sch.installmentNumber}</td>
                          <td className="px-3 py-2">{formatDate(sch.dueDate)}</td>
                          <td className="px-3 py-2 text-right font-medium">
                            Rs. {Number(sch.totalInstallment).toLocaleString()}
                          </td>
                          <td className="px-3 py-2 text-right text-emerald-600">
                            Rs. {Number(sch.paidAmount).toLocaleString()}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                sch.status === 'PAID'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : sch.status === 'OVERDUE'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {formatStatusLabel(sch.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setSelectedLoan(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-xl transition"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
