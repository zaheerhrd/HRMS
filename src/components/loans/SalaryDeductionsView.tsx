import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  Calendar,
  Search,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Send,
  Building2,
  Users,
  Banknote,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { PayrollDeductionItem } from '../../types/loan.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const SalaryDeductionsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [deductions, setDeductions] = useState<PayrollDeductionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');

  const fetchDeductions = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const url =
        selectedMonth && selectedMonth !== 'ALL'
          ? `/api/loans/deductions/upcoming?companyId=${selectedCompany.id}&month=${selectedMonth}`
          : `/api/loans/deductions/upcoming?companyId=${selectedCompany.id}&month=ALL`;
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data.deductions)
          ? data.deductions
          : Array.isArray(data.loanDeductions)
          ? [...data.loanDeductions, ...(data.advanceDeductions || [])]
          : [];
        setDeductions(list);
      }
    } catch (err) {
      console.error('Error fetching payroll deductions:', err);
      setDeductions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeductions();
  }, [selectedCompany, selectedMonth]);

  const safeDeductions = Array.isArray(deductions) ? deductions : [];

  const filtered = safeDeductions.filter((d) => {
    const loanNum = d.loanNumber ? String(d.loanNumber).toLowerCase() : '';
    const empName = d.employeeName ? String(d.employeeName).toLowerCase() : '';
    const empCode = d.employeeCode ? String(d.employeeCode).toLowerCase() : '';
    const s = search.toLowerCase();

    const matchSearch = loanNum.includes(s) || empName.includes(s) || empCode.includes(s);
    const dStatus = d.deductionStatus || (d as any).status || 'PENDING';
    const matchStatus = statusFilter === 'ALL' || dStatus === statusFilter;
    return matchSearch && matchStatus;
  });

  const totalDeductionsAmount = safeDeductions.reduce(
    (sum, d) => sum + (parseFloat(String(d.totalDeduction || (d as any).installmentAmount || (d as any).balanceAmount || '0')) || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Salary Deductions Integration</h2>
          <p className="text-sm text-slate-500 mt-1">
            Authoritative feed of loan installments queued for automatic salary recovery in Payroll module.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <span className="text-xs text-slate-400 block font-medium">Total Queued for Payroll</span>
            <span className="text-lg font-bold text-emerald-600">
              Rs. {totalDeductionsAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </div>

      {/* Info Banner */}
      <div className="bg-emerald-50/70 border border-emerald-200/60 rounded-2xl p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
          <p className="text-xs text-emerald-900 leading-relaxed">
            <strong>Authoritative Payroll Link:</strong> Loan installments with status <code>PENDING</code>,{' '}
            <code>SCHEDULED</code> or <code>SENT_TO_PAYROLL</code> are mapped to the salary processing component. Once payroll is calculated and finalized, recoveries are marked as <code>PROCESSED</code>.
          </p>
        </div>
      </div>

      {/* Search and Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search employee, loan ref..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">All Queued Months</option>
              <option value="2026-04">April 2026</option>
              <option value="2026-05">May 2026</option>
              <option value="2026-06">June 2026</option>
              <option value="2026-07">July 2026</option>
              <option value="2026-08">August 2026</option>
              <option value="2026-09">September 2026</option>
              <option value="2026-10">October 2026</option>
              <option value="2026-11">November 2026</option>
              <option value="2026-12">December 2026</option>
              <option value="2027-01">January 2027</option>
              <option value="2027-02">February 2027</option>
              <option value="2027-03">March 2027</option>
              <option value="2027-04">April 2027</option>
              <option value="2027-05">May 2027</option>
              <option value="2027-06">June 2027</option>
            </select>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
            {['ALL', 'PENDING', 'SCHEDULED', 'SENT_TO_PAYROLL', 'PROCESSED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st === 'ALL' ? 'All Queued' : st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Deductions Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading payroll deductions...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <DollarSign className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-700">No deductions queued</p>
            <p className="text-sm text-slate-400 mt-1">There are no installments due for the upcoming payroll run</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Employee</th>
                  <th className="px-6 py-4">Reference</th>
                  <th className="px-6 py-4 text-center">Inst #</th>
                  <th className="px-6 py-4">Due Date</th>
                  <th className="px-6 py-4 text-right">Principal</th>
                  <th className="px-6 py-4 text-right">Interest</th>
                  <th className="px-6 py-4 text-right">Total Deduction</th>
                  <th className="px-6 py-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((d, idx) => {
                  const statusLabel = d.deductionStatus || (d as any).status || 'SCHEDULED';
                  const dueDateFormatted = d.dueDate
                    ? formatDate(d.dueDate)
                    : (d as any).dueMonth || 'Scheduled';
                  const principalVal = Number(d.principalDeduction || (d as any).balanceAmount || 0);
                  const interestVal = Number(d.interestDeduction || 0);
                  const totalVal = Number(d.totalDeduction || (d as any).installmentAmount || (d as any).balanceAmount || 0);

                  return (
                    <tr key={d.scheduleId || (d as any).advanceId || idx} className="hover:bg-slate-50/60 transition">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-slate-900">{d.employeeName || 'Staff Member'}</div>
                        <div className="text-xs text-slate-400">
                          {d.employeeCode || ''} {d.departmentName ? `• ${d.departmentName}` : ''}
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono font-medium text-slate-900">
                        {d.loanNumber || (d as any).advanceNumber || 'N/A'}
                        {(d as any).isAdvance && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-700">
                            Advance
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="px-2 py-0.5 bg-slate-100 rounded-md font-mono text-xs font-semibold">
                          #{d.installmentNumber ?? 1}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs font-medium text-slate-800">
                        {dueDateFormatted}
                      </td>
                      <td className="px-6 py-4 text-right text-xs">
                        Rs. {principalVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-6 py-4 text-right text-xs text-slate-500">
                        Rs. {interestVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-6 py-4 text-right font-bold text-slate-900">
                        Rs. {totalVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span
                          className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                            statusLabel === 'PROCESSED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : statusLabel === 'DISBURSED' || statusLabel === 'SCHEDULED'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {formatStatusLabel(statusLabel)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
