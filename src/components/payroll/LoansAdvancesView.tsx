import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  FileText,
  AlertCircle,
  TrendingDown,
  Layers,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const LoansAdvancesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [loans, setLoans] = useState<any[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    employeeId: '',
    loanReference: `LN-${Date.now().toString().slice(-6)}`,
    deductionType: 'LOAN',
    installmentAmount: '5000',
    deductionMonth: new Date().toISOString().slice(0, 7),
    remainingBalance: '45000',
    remarks: 'Monthly loan installment deduction',
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [loansRes, empRes] = await Promise.all([
        authFetch(`/api/payroll/loans${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
      ]);

      if (loansRes.ok) {
        const d = await loansRes.json();
        setLoans(Array.isArray(d) ? d : []);
      }
      if (empRes.ok) {
        const d = await empRes.json();
        const rawList = Array.isArray(d) ? d : d.employees || [];
        setEmployeesList(rawList.filter((e: any) => !isEmployeeProfileLocked(e)));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const safeLoans = Array.isArray(loans) ? loans : [];
  const safeEmployees = Array.isArray(employeesList) ? employeesList : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return alert('Select a company');
    try {
      const res = await authFetch('/api/payroll/loans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          companyId: selectedCompany.id,
        }),
      });
      if (res.ok) {
        setIsModalOpen(false);
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Loans & Salary Advances Integration</h2>
          <p className="text-sm text-slate-500">
            Payroll deduction schedules, installment tracking, and remaining balance recovery
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Add Deduction Schedule
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Active Loan Deductions</span>
            <Layers className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-800 mt-2">
            {safeLoans.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Scheduled for payroll cycle recovery</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Monthly Recovery Total</span>
            <DollarSign className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-800 mt-2">
            Rs.{' '}
            {safeLoans
              .reduce((acc, l) => acc + Number(l.installmentAmount || 0), 0)
              .toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">Total installment deductions this month</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Outstanding Balance</span>
            <TrendingDown className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-800 mt-2">
            Rs.{' '}
            {safeLoans
              .reduce((acc, l) => acc + Number(l.remainingBalance || 0), 0)
              .toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">Cumulative outstanding principal</div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        <input
          type="text"
          placeholder="Search by loan reference or employee name..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <th className="py-3 px-4">Loan Reference</th>
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Deduction Type</th>
              <th className="py-3 px-4">Deduction Month</th>
              <th className="py-3 px-4">Installment Amount</th>
              <th className="py-3 px-4">Remaining Balance</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {safeLoans
              .filter(
                (l) =>
                  (l.employeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                  (l.employeeCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                  (l.loanReference || '').toLowerCase().includes(searchTerm.toLowerCase())
              )
              .map((loan) => (
                <tr key={loan.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">{loan.loanReference}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{loan.employeeName}</div>
                    <div className="text-xs text-slate-400">
                      {loan.employeeCode} • {loan.departmentName}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-purple-50 text-purple-700">
                      {formatStatusLabel(loan.deductionType)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600 text-xs font-mono">{loan.deductionMonth}</td>
                  <td className="py-3 px-4 font-bold text-rose-700">
                    - Rs. {Number(loan.installmentAmount).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-700">
                    Rs. {Number(loan.remainingBalance).toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      {formatStatusLabel(loan.status)}
                    </span>
                  </td>
                </tr>
              ))}
            {loans.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400 text-sm">
                  No active loan or salary advance deductions scheduled.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Create Loan / Advance Deduction">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Select Employee *</label>
            <EmployeeSearchSelect
              employees={safeEmployees}
              value={formData.employeeId}
              onChange={(val) => setFormData({ ...formData, employeeId: val })}
              placeholder="Search employee by ID or name..."
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Loan / Advance Ref *</label>
              <input
                type="text"
                required
                value={formData.loanReference}
                onChange={(e) => setFormData({ ...formData, loanReference: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Type *</label>
              <select
                value={formData.deductionType}
                onChange={(e) => setFormData({ ...formData, deductionType: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              >
                <option value="LOAN">Company Loan</option>
                <option value="SALARY_ADVANCE">Salary Advance</option>
                <option value="DEVICE_PURCHASE">Device / Laptop Finance</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Installment Amount *</label>
              <input
                type="number"
                required
                value={formData.installmentAmount}
                onChange={(e) => setFormData({ ...formData, installmentAmount: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Deduction Month *</label>
              <input
                type="month"
                required
                value={formData.deductionMonth}
                onChange={(e) => setFormData({ ...formData, deductionMonth: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Remaining Balance *</label>
              <input
                type="number"
                required
                value={formData.remainingBalance}
                onChange={(e) => setFormData({ ...formData, remainingBalance: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Remarks</label>
            <textarea
              rows={2}
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium shadow-xs"
            >
              Save Schedule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
