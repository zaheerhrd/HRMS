import React, { useState, useEffect } from 'react';
import {
  Search,
  Plus,
  Loader2,
  Pencil,
  Check,
  X,
  Trash2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';

interface EobiComplianceViewProps {
  onOpenAddPayment: () => void;
}

const EOBI_STATUS_OPTIONS = ['Registered', 'Exempt', 'Inactive', 'Pending'] as const;

export const EobiComplianceView: React.FC<EobiComplianceViewProps> = ({ onOpenAddPayment }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'CONTRIBUTIONS' | 'EMPLOYEES' | 'CHALLANS'>('CONTRIBUTIONS');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'REGISTERED'>('ALL');

  // Inline manual EOBI editor state
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [editEobiNumber, setEditEobiNumber] = useState('');
  const [editEobiStatus, setEditEobiStatus] = useState<string>('Registered');
  const [editRegDate, setEditRegDate] = useState('');
  const [savingEmpId, setSavingEmpId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    fetchEobi();
  }, [selectedCompanyId]);

  const fetchEobi = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`/api/compliance/eobi${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ''}`);
      if (res.ok) {
        const json = await res.json();
        setData(json.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const employees: any[] = data?.employees || [];
  const monthlyContributions: any[] = data?.monthlyContributions || [];
  const payments: any[] = data?.payments || [];

  const updateLocalEmployee = (empId: string, patch: { eobiNumber: string | null; eobiStatus: string | null; eobiRegistrationDate: string | null }) => {
    setData((prev: any) => {
      if (!prev) return prev;
      const nextEmployees = (prev.employees || []).map((e: any) =>
        e.id === empId ? { ...e, ...patch } : e
      );
      return {
        ...prev,
        employees: nextEmployees,
        registeredCount: nextEmployees.filter((e: any) => String(e.eobiNumber || '').trim()).length,
        unregisteredCount: nextEmployees.filter((e: any) => !String(e.eobiNumber || '').trim()).length,
      };
    });
  };

  const startEdit = (emp: any) => {
    setEditingEmpId(emp.id);
    setEditEobiNumber(String(emp.eobiNumber || '').trim());
    setEditEobiStatus(
      EOBI_STATUS_OPTIONS.includes(emp.eobiStatus) ? emp.eobiStatus : 'Registered'
    );
    setEditRegDate(emp.eobiRegistrationDate ? String(emp.eobiRegistrationDate).slice(0, 10) : '');
    setFeedback(null);
  };

  const cancelEdit = () => {
    setEditingEmpId(null);
    setEditEobiNumber('');
    setEditEobiStatus('Registered');
    setEditRegDate('');
  };

  const handleSaveEobi = async (emp: any) => {
    const trimmed = editEobiNumber.trim();
    if (!trimmed) {
      setFeedback({ type: 'error', message: `Please enter an EOBI registration number for ${emp.employeeCode}.` });
      return;
    }

    try {
      setSavingEmpId(emp.id);
      setFeedback(null);
      const res = await authFetch(`/api/employees/${encodeURIComponent(emp.id)}/eobi`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eobiRegistrationNumber: trimmed,
          eobiStatus: editEobiStatus,
          registrationDate: editRegDate || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', message: json?.error || 'Failed to save EOBI number.' });
        return;
      }
      updateLocalEmployee(emp.id, {
        eobiNumber: json.eobiRegistrationNumber || trimmed,
        eobiStatus: json.eobiStatus || editEobiStatus,
        eobiRegistrationDate: json.registrationDate || null,
      });
      cancelEdit();
      setFeedback({
        type: 'success',
        message: `Saved EOBI # ${trimmed} for ${emp.employeeCode} (${emp.fullName}).`,
      });
      setTimeout(() => setFeedback((curr) => (curr?.type === 'success' ? null : curr)), 3500);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Error saving EOBI number.' });
    } finally {
      setSavingEmpId(null);
    }
  };

  const handleClearEobi = async (emp: any) => {
    try {
      setSavingEmpId(emp.id);
      setFeedback(null);
      const res = await authFetch(`/api/employees/${encodeURIComponent(emp.id)}/eobi`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', message: json?.error || 'Failed to clear EOBI number.' });
        return;
      }
      updateLocalEmployee(emp.id, {
        eobiNumber: null,
        eobiStatus: null,
        eobiRegistrationDate: null,
      });
      if (editingEmpId === emp.id) cancelEdit();
      setFeedback({
        type: 'success',
        message: `Cleared EOBI number for ${emp.employeeCode} (${emp.fullName}).`,
      });
      setTimeout(() => setFeedback((curr) => (curr?.type === 'success' ? null : curr)), 3500);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Error clearing EOBI number.' });
    } finally {
      setSavingEmpId(null);
    }
  };

  const filteredEmployees = employees.filter((e: any) => {
    const hasEobi = Boolean(String(e.eobiNumber || '').trim());
    if (statusFilter === 'PENDING' && hasEobi) return false;
    if (statusFilter === 'REGISTERED' && !hasEobi) return false;

    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      String(e.fullName || '').toLowerCase().includes(q) ||
      String(e.employeeCode || '').toLowerCase().includes(q) ||
      String(e.eobiNumber || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Overview Stat Badges */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[10px] font-bold uppercase text-slate-500">Total Eligible Employees</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{employees.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Active Workforce</div>
        </div>

        <div className="bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[10px] font-bold uppercase text-emerald-600">Registered with EOBI</div>
          <div className="text-xl font-bold text-emerald-700 mt-1">{data?.registeredCount ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Insurance Cards Issued</div>
        </div>

        <div className="bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[10px] font-bold uppercase text-amber-600">Pending Registration</div>
          <div className="text-xl font-bold text-amber-700 mt-1">{data?.unregisteredCount ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Form PI-02 Enrolment Due</div>
        </div>

        <div className="bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[10px] font-bold uppercase text-indigo-600">Statutory Rate</div>
          <div className="text-xl font-bold text-indigo-700 mt-1">5% + 1%</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Employer (5%) + Employee (1%)</div>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setActiveTab('CONTRIBUTIONS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'CONTRIBUTIONS'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Payroll Contributions
          </button>
          <button
            onClick={() => setActiveTab('CHALLANS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'CHALLANS'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Deposit Challans & CPRs ({payments.length})
          </button>
          <button
            onClick={() => setActiveTab('EMPLOYEES')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'EMPLOYEES'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Employee Insurance Roster ({employees.length})
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'EMPLOYEES' && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search employee or EOBI #..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-lg focus:outline-hidden"
              />
            </div>
          )}

          <button
            onClick={onOpenAddPayment}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record EOBI Challan Deposit</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 hover:opacity-75"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Content based on Tab */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
          <p className="text-xs">Loading EOBI statutory records...</p>
        </div>
      ) : activeTab === 'CONTRIBUTIONS' ? (
        <div className="bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
            Monthly EOBI Contribution Ledgers (Direct Payroll Integration)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Period Month</th>
                  <th className="p-3">Eligible Workers</th>
                  <th className="p-3">Statutory Wage Base</th>
                  <th className="p-3">Employer Contribution (5%)</th>
                  <th className="p-3">Employee Deduction (1%)</th>
                  <th className="p-3">Total Payable</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {monthlyContributions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-400">
                      No monthly EOBI payroll runs recorded yet. Finalize a payroll batch to automatically generate EOBI liability records.
                    </td>
                  </tr>
                ) : (
                  monthlyContributions.map((mc: any) => (
                    <tr key={mc.id} className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-900">{mc.payrollPeriodMonth}</td>
                      <td className="p-3">{mc.coveredEmployeeCount || '—'}</td>
                      <td className="p-3 font-mono">PKR {Number(mc.totalWageBase || 0).toLocaleString()}</td>
                      <td className="p-3 font-mono font-semibold text-slate-900">PKR {Number(mc.totalEmployerAmount || 0).toLocaleString()}</td>
                      <td className="p-3 font-mono">PKR {Number(mc.totalEmployeeAmount || 0).toLocaleString()}</td>
                      <td className="p-3 font-mono font-bold text-indigo-700">PKR {Number(mc.totalPayable || 0).toLocaleString()}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          CALCULATED
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'CHALLANS' ? (
        <div className="bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
            EOBI Bank Deposits & CPR (Computerized Payment Receipts)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Period</th>
                  <th className="p-3">Bank Name</th>
                  <th className="p-3">Challan #</th>
                  <th className="p-3">CPR Reference</th>
                  <th className="p-3">Payment Date</th>
                  <th className="p-3">Calculated Liability</th>
                  <th className="p-3">Amount Deposited</th>
                  <th className="p-3">Reconciliation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-slate-400">
                      No EOBI payment challans recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((p: any) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-900">{p.periodMonth}</td>
                      <td className="p-3">{p.bankName || 'NBP'}</td>
                      <td className="p-3 font-mono font-semibold">{p.challanNumber || '—'}</td>
                      <td className="p-3 font-mono text-indigo-600">{p.cprOrRefNumber || '—'}</td>
                      <td className="p-3">{p.paymentDate || '—'}</td>
                      <td className="p-3 font-mono">PKR {Number(p.calculatedLiability || 0).toLocaleString()}</td>
                      <td className="p-3 font-mono font-bold text-emerald-700">PKR {Number(p.amountPaid || 0).toLocaleString()}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.reconciliationStatus === 'RECONCILED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {p.reconciliationStatus}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-700">
                EOBI Employee Registration & Insurance Cards
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Click Add or Edit on any row to manually enter, update, or clear an employee&apos;s EOBI registration number.
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              {([
                { id: 'ALL', label: `All (${employees.length})` },
                { id: 'PENDING', label: `Pending (${data?.unregisteredCount ?? 0})` },
                { id: 'REGISTERED', label: `Registered (${data?.registeredCount ?? 0})` },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold border transition-colors whitespace-nowrap ${
                    statusFilter === opt.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3 whitespace-nowrap">Emp Code</th>
                  <th className="p-3 whitespace-nowrap">Employee Name</th>
                  <th className="p-3 whitespace-nowrap">Department</th>
                  <th className="p-3 whitespace-nowrap">EOBI Registration #</th>
                  <th className="p-3 whitespace-nowrap">Reg. Date</th>
                  <th className="p-3 whitespace-nowrap">Status</th>
                  <th className="p-3 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      No employees match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((e: any) => {
                    const isEditing = editingEmpId === e.id;
                    const isSaving = savingEmpId === e.id;
                    const hasEobi = Boolean(String(e.eobiNumber || '').trim());

                    return (
                      <tr key={e.id} className={isEditing ? 'bg-indigo-50/40' : 'hover:bg-slate-50'}>
                        <td className="p-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {e.employeeCode}
                        </td>
                        <td className="p-3 font-medium text-slate-800 whitespace-nowrap">
                          {e.fullName}
                        </td>
                        <td className="p-3 whitespace-nowrap">{e.departmentName || '—'}</td>

                        <td className="p-3 font-mono whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              maxLength={60}
                              value={editEobiNumber}
                              onChange={(ev) => setEditEobiNumber(ev.target.value)}
                              onKeyDown={(ev) => {
                                if (ev.key === 'Enter') {
                                  ev.preventDefault();
                                  handleSaveEobi(e);
                                } else if (ev.key === 'Escape') {
                                  cancelEdit();
                                }
                              }}
                              placeholder="e.g. 3500I516341"
                              className="w-40 px-2 py-1 text-xs font-mono bg-white text-slate-900 border border-indigo-400 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            />
                          ) : hasEobi ? (
                            <span className="text-indigo-700 font-bold">{e.eobiNumber}</span>
                          ) : (
                            <span className="text-amber-600 italic">Not Enrolled</span>
                          )}
                        </td>

                        <td className="p-3 whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="date"
                              value={editRegDate}
                              onChange={(ev) => setEditRegDate(ev.target.value)}
                              className="px-2 py-1 text-xs bg-white text-slate-900 border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            />
                          ) : (
                            <span className="text-slate-600 font-mono text-[11px]">
                              {e.eobiRegistrationDate ? String(e.eobiRegistrationDate).slice(0, 10) : '—'}
                            </span>
                          )}
                        </td>

                        <td className="p-3 whitespace-nowrap">
                          {isEditing ? (
                            <select
                              value={editEobiStatus}
                              onChange={(ev) => setEditEobiStatus(ev.target.value)}
                              className="px-2 py-1 text-xs bg-white text-slate-900 border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            >
                              {EOBI_STATUS_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                hasEobi
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {hasEobi ? (e.eobiStatus || 'Registered').toUpperCase() : 'PENDING'}
                            </span>
                          )}
                        </td>

                        <td className="p-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => handleSaveEobi(e)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white rounded text-[11px] font-semibold transition-colors"
                              >
                                {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                Save
                              </button>
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={cancelEdit}
                                className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 rounded text-[11px] font-medium transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => startEdit(e)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 rounded text-[11px] font-semibold transition-colors"
                              >
                                <Pencil className="w-3 h-3" />
                                {hasEobi ? 'Edit' : 'Add'}
                              </button>
                              {hasEobi && (
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => handleClearEobi(e)}
                                  title="Clear EOBI number"
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                                >
                                  {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
