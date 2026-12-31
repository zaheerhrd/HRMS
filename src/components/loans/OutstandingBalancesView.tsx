import React, { useState, useEffect } from 'react';
import {
  PieChart,
  Search,
  AlertTriangle,
  CheckCircle2,
  Banknote,
  DollarSign,
  TrendingDown,
  Building2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OutstandingBalanceItem } from '../../types/loan.ts';

export const OutstandingBalancesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [balances, setBalances] = useState<OutstandingBalanceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchBalances = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/loans/balances?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setBalances(data);
      }
    } catch (err) {
      console.error('Error fetching balances:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBalances();
  }, [selectedCompany]);

  const filtered = balances.filter(
    (b) =>
      (b.employeeName && b.employeeName.toLowerCase().includes(search.toLowerCase())) ||
      (b.employeeCode && b.employeeCode.toLowerCase().includes(search.toLowerCase())) ||
      (b.loanNumber && b.loanNumber.toLowerCase().includes(search.toLowerCase())) ||
      ((b.typeName || (b as any).loanTypeName || '').toLowerCase().includes(search.toLowerCase()))
  );

  const totalOutstanding = balances.reduce(
    (sum, b) => sum + (parseFloat(String(b.outstandingBalance || b.remainingPrincipal || '0')) || 0),
    0
  );
  const totalPrincipal = balances.reduce(
    (sum, b) =>
      sum +
      (parseFloat(
        String(b.totalPrincipal || (b as any).disbursedAmount || (b as any).approvedAmount || b.outstandingBalance || '0')
      ) || 0),
    0
  );
  const totalOverdue = balances.reduce(
    (sum, b) => sum + (parseFloat(String(b.overdueAmount || '0')) || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Outstanding Balances Ledger</h2>
          <p className="text-sm text-slate-500 mt-1">
            Real-time exposure analysis across principal, interest, overdue accounts, and installment progress.
          </p>
        </div>
        <div className="flex items-center gap-6">
          <div className="text-right">
            <span className="text-xs text-slate-400 block font-medium">Total Exposure</span>
            <span className="text-xl font-bold text-slate-900">
              Rs. {totalOutstanding.toLocaleString()}
            </span>
          </div>
          {totalOverdue > 0 && (
            <div className="text-right">
              <span className="text-xs text-rose-500 block font-medium">Overdue Amount</span>
              <span className="text-xl font-bold text-rose-600">
                Rs. {totalOverdue.toLocaleString()}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Total Disbursed Principal</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            Rs. {totalPrincipal.toLocaleString()}
          </div>
          <span className="text-xs text-slate-400 mt-1 block">Sanctioned company funds</span>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Total Remaining Outstanding</span>
          <div className="text-2xl font-bold text-emerald-600 mt-1">
            Rs. {totalOutstanding.toLocaleString()}
          </div>
          <span className="text-xs text-slate-400 mt-1 block">
            {balances.length} active borrower accounts
          </span>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Delinquency Status</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {totalOverdue > 0 ? (
              <span className="text-rose-600 flex items-center gap-1.5">
                <AlertTriangle className="w-5 h-5" />
                Overdue Detected
              </span>
            ) : (
              <span className="text-emerald-600 flex items-center gap-1.5">
                <CheckCircle2 className="w-5 h-5" />
                100% On-Track
              </span>
            )}
          </div>
          <span className="text-xs text-slate-400 mt-1 block">Zero grace default rate</span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <div className="relative w-full max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter by borrower or loan number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading outstanding balances...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-500">No active balances found</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Borrower</th>
                  <th className="px-6 py-4">Loan #</th>
                  <th className="px-6 py-4">Loan Type</th>
                  <th className="px-6 py-4 text-right">Disbursed Principal</th>
                  <th className="px-6 py-4 text-right">Remaining Principal</th>
                  <th className="px-6 py-4 text-right">Outstanding Total</th>
                  <th className="px-6 py-4 text-center">Remaining Months</th>
                  <th className="px-6 py-4 text-right">Next Installment</th>
                  <th className="px-6 py-4 text-center">Overdue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((b) => (
                  <tr key={b.loanId} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{b.employeeName}</div>
                      <div className="text-xs text-slate-400">
                        {b.employeeCode} {b.departmentName ? `• ${b.departmentName}` : ''}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono font-medium text-slate-900">
                      {b.loanNumber}
                    </td>
                    <td className="px-6 py-4 font-medium text-slate-800">
                      {b.typeName || (b as any).loanTypeName || 'Loan'}
                    </td>
                    <td className="px-6 py-4 text-right text-xs">
                      Rs.{' '}
                      {Number(
                        b.totalPrincipal ||
                          (b as any).disbursedAmount ||
                          (b as any).approvedAmount ||
                          b.outstandingBalance ||
                          0
                      ).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-right text-xs">
                      Rs.{' '}
                      {Number(
                        b.remainingPrincipal || b.outstandingBalance || 0
                      ).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-slate-900">
                      Rs. {Number(b.outstandingBalance || 0).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="px-2 py-0.5 bg-slate-100 rounded-md text-xs font-medium">
                        {b.remainingInstallments || 0} / {b.totalInstallments || b.remainingInstallments || 1}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right font-medium text-emerald-600">
                      Rs.{' '}
                      {Number(
                        b.nextInstallmentAmount ||
                          (b as any).installmentAmount ||
                          (Number(b.outstandingBalance || 0) > 0 && Number(b.remainingInstallments || 1) > 0
                            ? Math.round((Number(b.outstandingBalance) / Number(b.remainingInstallments || 1)) * 100) / 100
                            : 0)
                      ).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-center">
                      {parseFloat(String(b.overdueAmount || '0')) > 0 ? (
                        <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-rose-100 text-rose-800">
                          Rs. {Number(b.overdueAmount).toLocaleString()}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">
                          None
                        </span>
                      )}
                    </td>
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
