import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  DollarSign,
  Banknote,
  Filter,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LoanRepaymentSchedule } from '../../types/loan.ts';
import { formatDate } from '../../utils/dateUtils.ts';

export const InstallmentSchedulesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [schedules, setSchedules] = useState<LoanRepaymentSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const fetchSchedules = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/loans/schedules?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setSchedules(data);
      }
    } catch (err) {
      console.error('Error fetching schedules:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchedules();
  }, [selectedCompany]);

  const filtered = schedules.filter((s) => {
    const matchSearch =
      (s.loanNumber && s.loanNumber.toLowerCase().includes(search.toLowerCase())) ||
      (s.employeeName && s.employeeName.toLowerCase().includes(search.toLowerCase())) ||
      (s.employeeCode && s.employeeCode.toLowerCase().includes(search.toLowerCase()));
    const matchStatus = statusFilter === 'ALL' || s.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PAID':
        return <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">Paid</span>;
      case 'PARTIALLY_PAID':
        return <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">Partially Paid</span>;
      case 'OVERDUE':
        return <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-rose-100 text-rose-800">Overdue</span>;
      case 'DUE':
        return <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">Due</span>;
      default:
        return <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-700">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Installment Repayment Schedules</h2>
          <p className="text-sm text-slate-500 mt-1">
            Month-by-month breakdown of principal, interest, paid amounts, and upcoming deductions.
          </p>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <div>
            <span className="text-xs text-slate-400 block">Total Due Amount</span>
            <span className="font-bold text-slate-900">
              Rs. {schedules
                .reduce((sum, s) => {
                  const inst = parseFloat(String(s.totalInstallmentAmount || s.totalInstallment || '0')) || 0;
                  const paid = parseFloat(String(s.totalPaidAmount || s.paidAmount || '0')) || 0;
                  const statusUpper = String(s.status || '').toUpperCase();
                  if (['WAIVED', 'CANCELLED', 'REVERSED'].includes(statusUpper)) return sum;
                  return sum + Math.max(0, inst - paid);
                }, 0)
                .toLocaleString()}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-400 block">Total Recovered</span>
            <span className="font-bold text-emerald-600">
              Rs. {schedules
                .reduce((sum, s) => sum + (parseFloat(String(s.totalPaidAmount || s.paidAmount || '0')) || 0), 0)
                .toLocaleString()}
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
          {['ALL', 'SCHEDULED', 'DUE', 'PAID', 'OVERDUE'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' ? 'All Schedules' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Schedules Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading schedules...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Calendar className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-700">No installment schedules found</p>
            <p className="text-sm text-slate-400 mt-1">Disbursed loans generate active repayment schedules automatically</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5">Loan #</th>
                  <th className="px-4 py-3.5">Borrower</th>
                  <th className="px-3 py-3.5 text-center">Inst. #</th>
                  <th className="px-4 py-3.5">Due Date</th>
                  <th className="px-4 py-3.5 text-right">Principal</th>
                  <th className="px-3 py-3.5 text-right">Interest</th>
                  <th className="px-4 py-3.5 text-right">Total Installment</th>
                  <th className="px-4 py-3.5 text-right">Paid Amount</th>
                  <th className="px-4 py-3.5 text-right">Balance</th>
                  <th className="px-4 py-3.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-4 py-3.5 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {s.loanNumber}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900">{s.employeeName}</div>
                      <div className="text-xs text-slate-400">{s.employeeCode}</div>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md font-mono text-xs font-semibold">
                        #{s.installmentNumber}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-800 whitespace-nowrap">
                      {formatDate(s.dueDate)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs whitespace-nowrap">
                      Rs. {Number(s.principalAmount).toLocaleString()}
                    </td>
                    <td className="px-3 py-3.5 text-right text-xs text-slate-500 whitespace-nowrap">
                      Rs. {Number(s.interestAmount).toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                      Rs. {Number(s.totalInstallmentAmount || s.totalInstallment || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-right font-medium text-emerald-600 whitespace-nowrap">
                      Rs. {Number(s.totalPaidAmount || s.paidAmount || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-right font-medium text-slate-700 whitespace-nowrap">
                      Rs. {Number(s.outstandingAmount).toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-center whitespace-nowrap">{getStatusBadge(s.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
