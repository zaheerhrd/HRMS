import React, { useState, useEffect } from 'react';
import {
  HeartHandshake,
  DollarSign,
  CheckCircle2,
  Building2,
  Users,
  Search,
  Plus,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';

interface SocialSecurityComplianceViewProps {
  onOpenAddPayment: () => void;
}

export const SocialSecurityComplianceView: React.FC<SocialSecurityComplianceViewProps> = ({
  onOpenAddPayment,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'CONTRIBUTIONS' | 'EMPLOYEES' | 'CHALLANS'>('CONTRIBUTIONS');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchSS();
  }, [selectedCompanyId]);

  const fetchSS = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`/api/compliance/social-security${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ''}`);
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

  const employees = data?.employees || [];
  const monthlyContributions = data?.monthlyContributions || [];
  const payments = data?.payments || [];

  const filteredEmployees = employees.filter((e: any) => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      e.fullName.toLowerCase().includes(q) ||
      e.employeeCode.toLowerCase().includes(q) ||
      (e.pessiNumber && e.pessiNumber.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Overview Stat Badges */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[10px] font-bold uppercase text-slate-500">Total Covered Employees</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{employees.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Active Workforce</div>
        </div>

        <div className="bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[10px] font-bold uppercase text-emerald-600">PESSI / KPESSI Registered</div>
          <div className="text-xl font-bold text-emerald-700 mt-1">{data?.registeredCount ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Social Security Cards Issued</div>
        </div>

        <div className="bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[10px] font-bold uppercase text-indigo-600">Employer Contribution</div>
          <div className="text-xl font-bold text-indigo-700 mt-1">6.0%</div>
          <div className="text-[11px] text-slate-500 mt-0.5">No Deduction from Employee</div>
        </div>

        <div className="bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[10px] font-bold uppercase text-purple-600">Provincial Institutions</div>
          <div className="text-xl font-bold text-purple-700 mt-1">PESSI & KPESSI</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Punjab & KP Configured</div>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2">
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
            Challans & Bank Deposits ({payments.length})
          </button>
          <button
            onClick={() => setActiveTab('EMPLOYEES')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'EMPLOYEES'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Employee Roster
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'EMPLOYEES' && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search employee or SS #..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-lg focus:outline-hidden"
              />
            </div>
          )}

          <button
            onClick={onOpenAddPayment}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Social Security Challan</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
          <p className="text-xs">Loading Social Security statutory records...</p>
        </div>
      ) : activeTab === 'CONTRIBUTIONS' ? (
        <div className="bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
            Monthly Social Security 6% Employer Contributions
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Period Month</th>
                  <th className="p-3">Covered Workers</th>
                  <th className="p-3">Eligible Wages Base</th>
                  <th className="p-3">Employer Contribution (6%)</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {monthlyContributions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-400">
                      No monthly PESSI payroll contribution batches processed yet.
                    </td>
                  </tr>
                ) : (
                  monthlyContributions.map((mc: any) => (
                    <tr key={mc.id} className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-900">{mc.payrollPeriodMonth}</td>
                      <td className="p-3">{mc.coveredEmployeeCount || '—'}</td>
                      <td className="p-3 font-mono">PKR {Number(mc.totalWageBase || 0).toLocaleString()}</td>
                      <td className="p-3 font-mono font-bold text-indigo-700">PKR {Number(mc.totalEmployerAmount || 0).toLocaleString()}</td>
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
            PESSI / Social Security Bank Payments & Challans
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Period</th>
                  <th className="p-3">Bank</th>
                  <th className="p-3">Challan #</th>
                  <th className="p-3">Payment Date</th>
                  <th className="p-3">Amount Deposited</th>
                  <th className="p-3">Reconciliation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400">
                      No social security payments recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((p: any) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-900">{p.periodMonth}</td>
                      <td className="p-3">{p.bankName || 'BOP'}</td>
                      <td className="p-3 font-mono font-semibold">{p.challanNumber || '—'}</td>
                      <td className="p-3">{p.paymentDate || '—'}</td>
                      <td className="p-3 font-mono font-bold text-emerald-700">PKR {Number(p.amountPaid || 0).toLocaleString()}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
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
          <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
            Employee Social Security Registration Roster
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Emp Code</th>
                  <th className="p-3">Employee Name</th>
                  <th className="p-3">Department</th>
                  <th className="p-3">Designation</th>
                  <th className="p-3">Social Security #</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredEmployees.map((e: any) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-semibold text-slate-900">{e.employeeCode}</td>
                    <td className="p-3 font-medium text-slate-800">{e.fullName}</td>
                    <td className="p-3">{e.departmentName || '—'}</td>
                    <td className="p-3">{e.designation || '—'}</td>
                    <td className="p-3 font-mono">
                      {e.pessiNumber ? (
                        <span className="text-indigo-700 font-bold">{e.pessiNumber}</span>
                      ) : (
                        <span className="text-amber-600 italic">Unregistered</span>
                      )}
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        e.pessiNumber
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {e.pessiNumber ? 'COVERED' : 'PENDING'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
