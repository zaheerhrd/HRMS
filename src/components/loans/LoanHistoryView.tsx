import React, { useState, useEffect } from 'react';
import {
  History,
  Search,
  User,
  Calendar,
  Banknote,
  DollarSign,
  CheckCircle2,
  Clock,
  RotateCcw,
  FileText,
  Building2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const LoanHistoryView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [historyData, setHistoryData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchEmps = async () => {
      if (!selectedCompany) return;
      try {
        const res = await authFetch(`/api/employees?companyId=${selectedCompany.id}`);
        if (res.ok) {
          const d = await res.json();
          const list = Array.isArray(d) ? d : d.employees || d.data || [];
          setEmployeesList(list);
          setSelectedEmployeeId((prev) => {
            const next = prev && list.some((e: any) => e.id === prev) ? prev : list[0]?.id || '';
            if (!next) setHistoryData(null);
            return next;
          });
        }
      } catch (err) {
        console.error('Error fetching employees:', err);
      }
    };
    fetchEmps();
  }, [selectedCompany]);

  const fetchHistory = async (empId: string) => {
    if (!empId) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/loans/history/${empId}`);
      if (res.ok) {
        const data = await res.json();
        setHistoryData(data);
      }
    } catch (err) {
      console.error('Error fetching loan history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedEmployeeId) {
      fetchHistory(selectedEmployeeId);
    }
  }, [selectedEmployeeId]);

  const selectedEmp = historyData?.employee || employeesList.find((e) => e.id === selectedEmployeeId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Employee Loan History & Statement</h2>
          <p className="text-sm text-slate-500 mt-1">
            Complete career timeline of all historic and active loans, advances, payouts, and recoveries for an employee.
          </p>
        </div>
        <div className="w-full sm:w-72">
          <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
            Select Employee
          </label>
          <EmployeeSearchSelect
            employees={employeesList}
            value={selectedEmployeeId}
            onChange={(val) => setSelectedEmployeeId(val)}
            placeholder={employeesList.length === 0 ? 'No employees found' : 'Search employee by ID or name...'}
            includeInactive
          />
        </div>
      </div>

      {loading ? (
        <div className="bg-white p-12 text-center text-slate-500 rounded-2xl border">
          Loading loan statement and history...
        </div>
      ) : !historyData ? (
        <div className="bg-white p-12 text-center text-slate-500 rounded-2xl border">
          Select an employee to view loan statement
        </div>
      ) : (
        <div className="space-y-6">
          {/* Employee Summary Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {selectedEmp?.fullName || `${selectedEmp?.firstName || ''} ${selectedEmp?.lastName || ''}`.trim() || 'Employee'}
                </h3>
                <p className="text-xs text-slate-500">
                  ID: <span className="font-mono text-slate-700">{selectedEmp?.employeeId || '—'}</span>
                  {selectedEmp?.joiningDate ? ` • Joining Date: ${formatDate(selectedEmp.joiningDate)}` : ''}
                  {selectedEmp?.departmentName ? ` • Department: ${selectedEmp.departmentName}` : ''}
                  {selectedEmp?.designationName ? ` • Designation: ${selectedEmp.designationName}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-right">
                  <span className="text-xs text-slate-400 block">Total Lifetime Loans</span>
                  <span className="font-bold text-slate-900 text-lg">
                    {historyData.loans?.length || 0}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400 block">Current Outstanding</span>
                  <span className="font-bold text-emerald-600 text-lg">
                    Rs.{' '}
                    {(historyData.loans || [])
                      .reduce((sum: number, l: any) => sum + (parseFloat(l.outstandingBalance) || 0), 0)
                      .toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Lifetime Loans List */}
            <div className="mt-5">
              <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-3">
                All Loans Record
              </h4>
              {(historyData.loans || []).length === 0 ? (
                <p className="text-sm text-slate-500 italic">No loans recorded for this employee.</p>
              ) : (
                <div className="space-y-3">
                  {historyData.loans.map((loan: any) => (
                    <div
                      key={loan.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 text-sm">
                            {loan.loanNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              loan.loanStatus === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : loan.loanStatus === 'SETTLED'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {loan.loanStatus}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          Tenure: {loan.tenureMonths} Months • Sanctioned:{' '}
                          <strong>Rs. {Number(loan.approvedAmount).toLocaleString()}</strong>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-6 text-right">
                        <div>
                          <span className="text-[11px] text-slate-400 block">Recovered</span>
                          <span className="text-xs font-semibold text-emerald-600">
                            Rs. {Number(loan.totalRecovered).toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-400 block">Outstanding</span>
                          <span className="text-xs font-bold text-slate-900">
                            Rs. {Number(loan.outstandingBalance).toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-400 block">Installments</span>
                          <span className="text-xs font-medium text-slate-700">
                            {loan.paidInstallments} / {loan.totalInstallments}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Salary Advances History */}
            <div className="mt-6 pt-5 border-t border-slate-100">
              <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-3">
                Salary Advances Timeline
              </h4>
              {(historyData.advances || []).length === 0 ? (
                <p className="text-sm text-slate-500 italic">No salary advances requested.</p>
              ) : (
                <div className="space-y-2">
                  {(historyData.advances || []).map((adv: any) => (
                    <div
                      key={adv.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-white text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-medium text-slate-900">{adv.advanceNumber}</span>
                        <span className="text-slate-500">{adv.salaryPeriodMonth}</span>
                        <span className="text-slate-600 italic">"{adv.reason}"</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-semibold text-slate-900">
                          Rs. {Number(adv.requestedAmount).toLocaleString()}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-800">
                          {formatStatusLabel(adv.status)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Opening Balances (if any) */}
            {(historyData.openingBalances || []).length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-100">
                <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-3">
                  Fiscal Year Opening Balances
                </h4>
                <div className="space-y-2">
                  {historyData.openingBalances.map((ob: any) => (
                    <div
                      key={ob.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/40 text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-800">{ob.fiscalYearCode || ob.fiscalYearName}</span>
                        <span className="text-slate-500 ml-2">Original: Rs. {Number(ob.originalLoanAmount || 0).toLocaleString()}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-500">Opening: <strong className="text-slate-800">Rs. {Number(ob.openingOutstandingBalance || 0).toLocaleString()}</strong></span>
                        <span className="text-emerald-600">Closing: <strong className="text-emerald-700">Rs. {Number(ob.closingOutstandingBalance || 0).toLocaleString()}</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Recoveries (if any) */}
            {(historyData.recoveries || []).length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-100">
                <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-3">
                  Loan Deductions & Recoveries Log
                </h4>
                <div className="space-y-2">
                  {historyData.recoveries.slice(0, 10).map((rec: any) => (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-white text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-slate-700 font-semibold">{rec.recoveryNumber}</span>
                        <span className="text-slate-500">{rec.payrollPeriodCode || rec.recoveryDate}</span>
                        <span className="text-slate-600">{formatStatusLabel(rec.recoveryType)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-emerald-600">
                          Rs. {Number(rec.totalRecoveredAmount).toLocaleString()}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {formatStatusLabel(rec.status)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
