import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  FileText,
  DollarSign,
  AlertCircle,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { SalaryRevision, IncrementRecord, PayrollArrear } from '../../types/payroll.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface SalaryRevisionsViewProps {
  initialTab?: 'revisions' | 'increments' | 'arrears';
}

export const SalaryRevisionsView: React.FC<SalaryRevisionsViewProps> = ({
  initialTab = 'revisions',
}) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeTab, setActiveTab] = useState<'revisions' | 'increments' | 'arrears'>(initialTab);
  const [revisions, setRevisions] = useState<SalaryRevision[]>([]);
  const [increments, setIncrements] = useState<IncrementRecord[]>([]);
  const [arrears, setArrears] = useState<PayrollArrear[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [isRevisionModalOpen, setIsRevisionModalOpen] = useState(false);
  const [isIncrementModalOpen, setIsIncrementModalOpen] = useState(false);
  const [isArrearModalOpen, setIsArrearModalOpen] = useState(false);

  // Forms
  const [revisionForm, setRevisionForm] = useState({
    employeeId: '',
    previousBasic: '0',
    newBasic: '',
    previousGross: '0',
    newGross: '',
    effectiveDate: new Date().toISOString().split('T')[0],
    revisionType: 'ANNUAL',
    reason: '',
    remarks: '',
  });

  const [incrementForm, setIncrementForm] = useState({
    employeeId: '',
    currentSalary: '0',
    incrementPercentage: '10',
    incrementAmount: '0',
    revisedSalary: '0',
    effectiveDate: new Date().toISOString().split('T')[0],
    reason: 'Annual Performance Appraisal',
  });

  const [arrearForm, setArrearForm] = useState({
    employeeId: '',
    arrearType: 'BACKDATED_INCREMENT',
    fromDate: new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString().split('T')[0],
    toDate: new Date().toISOString().split('T')[0],
    previousAmount: '50000',
    revisedAmount: '60000',
    reason: 'Backdated revision effective from prior quarter',
    remarks: '',
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [revRes, incRes, arrRes, empRes] = await Promise.all([
        authFetch(`/api/payroll/revisions${compParam}`),
        authFetch(`/api/payroll/increments${compParam}`),
        authFetch(`/api/payroll/arrears${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
      ]);

      if (revRes.ok) {
        const d = await revRes.json();
        setRevisions(Array.isArray(d) ? d : []);
      }
      if (incRes.ok) {
        const d = await incRes.json();
        setIncrements(Array.isArray(d) ? d : []);
      }
      if (arrRes.ok) {
        const d = await arrRes.json();
        setArrears(Array.isArray(d) ? d : []);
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

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const safeRevisions = Array.isArray(revisions) ? revisions : [];
  const safeIncrements = Array.isArray(increments) ? increments : [];
  const safeArrears = Array.isArray(arrears) ? arrears : [];
  const safeEmployees = Array.isArray(employeesList) ? employeesList : [];

  // Handle employee select for revision
  const handleEmployeeSelectForRevision = async (empId: string) => {
    setRevisionForm((prev) => ({
      ...prev,
      employeeId: empId,
    }));
    const emp = safeEmployees.find((e) => e.id === empId);
    if (!emp || !empId) return;
    try {
      const res = await authFetch(`/api/payroll/compensation?employeeId=${empId}`);
      if (res.ok) {
        const records = await res.json();
        const current = records[0];
        const roundAmount = (val: number) => String(Math.round(val * 100) / 100);
        setRevisionForm((prev) => ({
          ...prev,
          employeeId: empId,
          previousBasic: current?.basicSalary ? roundAmount(Number(current.basicSalary)) : '',
          previousGross: current?.grossSalary ? roundAmount(Number(current.grossSalary)) : '',
          newBasic: current?.basicSalary ? roundAmount(Number(current.basicSalary) * 1.1) : '',
          newGross: current?.grossSalary ? roundAmount(Number(current.grossSalary) * 1.1) : '',
        }));
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Handle employee select for increment
  const handleEmployeeSelectForIncrement = async (empId: string) => {
    setIncrementForm((prev) => ({
      ...prev,
      employeeId: empId,
    }));
    const emp = safeEmployees.find((e) => e.id === empId);
    if (!emp || !empId) return;
    try {
      const res = await authFetch(`/api/payroll/compensation?employeeId=${empId}`);
      if (res.ok) {
        const records = await res.json();
        const current = records[0];
        const currSalary = Number(current?.grossSalary || 50000);
        const pct = 10;
        const incAmt = Math.round(currSalary * (pct / 100));
        setIncrementForm((prev) => ({
          ...prev,
          employeeId: empId,
          currentSalary: currSalary.toString(),
          incrementPercentage: pct.toString(),
          incrementAmount: incAmt.toString(),
          revisedSalary: (currSalary + incAmt).toString(),
        }));
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Handle submit Revision
  const handleSubmitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return alert('Select a company');
    try {
      const res = await authFetch('/api/payroll/revisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...revisionForm,
          companyId: selectedCompany.id,
        }),
      });
      if (res.ok) {
        setIsRevisionModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit revision');
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Handle Approve Revision
  const handleApproveRevision = async (id: string) => {
    if (!confirm('Approve and apply this salary revision to the employee master compensation?')) return;
    try {
      const res = await authFetch(`/api/payroll/revisions/${id}/approve`, { method: 'POST' });
      if (res.ok) fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  // Handle submit Increment
  const handleSubmitIncrement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return alert('Select a company');
    try {
      const res = await authFetch('/api/payroll/increments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              ...incrementForm,
              companyId: selectedCompany.id,
            },
          ],
        }),
      });
      if (res.ok) {
        setIsIncrementModalOpen(false);
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Handle Approve Increment
  const handleApproveIncrement = async (id: string) => {
    if (!confirm('Approve and execute this salary increment?')) return;
    try {
      const res = await authFetch(`/api/payroll/increments/${id}/approve`, { method: 'POST' });
      if (res.ok) fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  // Handle submit Arrear
  const handleSubmitArrear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return alert('Select a company');
    try {
      const res = await authFetch('/api/payroll/arrears', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...arrearForm,
          companyId: selectedCompany.id,
        }),
      });
      if (res.ok) {
        setIsArrearModalOpen(false);
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Sub Tabs */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Compensation Revisions & Adjustments</h2>
          <p className="text-sm text-slate-500">
            Audit-tracked salary changes, percentage/bulk increments, and backdated arrears
          </p>
        </div>

        {/* Sub-tabs */}
        <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('revisions')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'revisions' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Salary Revisions ({revisions.length})
          </button>
          <button
            onClick={() => setActiveTab('increments')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'increments' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Increments ({increments.length})
          </button>
          <button
            onClick={() => setActiveTab('arrears')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'arrears' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Arrears Calculation ({arrears.length})
          </button>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by employee name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div>
          {activeTab === 'revisions' && (
            <button
              onClick={() => setIsRevisionModalOpen(true)}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium shadow-xs"
            >
              <Plus className="w-4 h-4" />
              New Salary Revision
            </button>
          )}
          {activeTab === 'increments' && (
            <button
              onClick={() => setIsIncrementModalOpen(true)}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium shadow-xs"
            >
              <TrendingUp className="w-4 h-4" />
              Add Increment Proposal
            </button>
          )}
          {activeTab === 'arrears' && (
            <button
              onClick={() => setIsArrearModalOpen(true)}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Create Arrear Entry
            </button>
          )}
        </div>
      </div>

      {/* CONTENT: TAB 1 - REVISIONS */}
      {activeTab === 'revisions' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Revision #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Previous Gross</th>
                <th className="py-3 px-4">New Gross</th>
                <th className="py-3 px-4">Effective Date</th>
                <th className="py-3 px-4">Type / Reason</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {safeRevisions
                .filter(
                  (r) =>
                    (r.employeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                    (r.employeeCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                    (r.revisionNumber || '').toLowerCase().includes(searchTerm.toLowerCase())
                )
                .map((rev) => {
                  const diff = Number(rev.newGross) - Number(rev.previousGross);
                  const isApproved = rev.status === 'APPROVED';

                  return (
                    <tr key={rev.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">{rev.revisionNumber}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{rev.employeeName}</div>
                        <div className="text-xs text-slate-400">
                          {rev.employeeCode} • {rev.departmentName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">Rs. {Number(rev.previousGross).toLocaleString()}</td>
                      <td className="py-3 px-4 font-semibold text-emerald-700">
                        Rs. {Number(rev.newGross).toLocaleString()}
                        <span className="block text-[11px] font-normal text-emerald-600">
                          +{diff >= 0 ? `Rs. ${diff.toLocaleString()}` : diff}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{formatDate(rev.effectiveDate)}</td>
                      <td className="py-3 px-4">
                        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 mr-1">
                          {formatStatusLabel(rev.revisionType)}
                        </span>
                        <div className="text-xs text-slate-500 truncate max-w-[180px]">{rev.reason}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {formatStatusLabel(rev.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!isApproved && (
                          <button
                            onClick={() => handleApproveRevision(rev.id)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded text-xs font-medium"
                          >
                            Approve
                          </button>
                        )}
                        {isApproved && (
                          <span className="text-xs text-slate-400 flex items-center justify-end gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Applied
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              {revisions.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-sm">
                    No salary revision records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* CONTENT: TAB 2 - INCREMENTS */}
      {activeTab === 'increments' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Increment #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Current Salary</th>
                <th className="py-3 px-4">Increment (+%)</th>
                <th className="py-3 px-4">Revised Salary</th>
                <th className="py-3 px-4">Effective Date</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {safeIncrements.map((inc) => {
                const isApproved = inc.status === 'APPROVED';
                return (
                  <tr key={inc.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">{inc.incrementNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{inc.employeeName}</div>
                      <div className="text-xs text-slate-400">
                        {inc.employeeCode} • {inc.departmentName}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">Rs. {Number(inc.currentSalary).toLocaleString()}</td>
                    <td className="py-3 px-4 font-semibold text-emerald-600">
                      +{inc.incrementPercentage}%
                      <span className="block text-[11px] text-slate-500 font-normal">
                        Rs. {Number(inc.incrementAmount).toLocaleString()}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">
                      Rs. {Number(inc.revisedSalary).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{formatDate(inc.effectiveDate)}</td>
                    <td className="py-3 px-4 text-slate-500 text-xs">{inc.reason}</td>
                    <td className="py-3 px-4 text-right">
                      {!isApproved ? (
                        <button
                          onClick={() => handleApproveIncrement(inc.id)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded text-xs font-medium"
                        >
                          Approve
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400 flex items-center justify-end gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Executed
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {increments.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-sm">
                    No increment records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* CONTENT: TAB 3 - ARREARS */}
      {activeTab === 'arrears' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Arrear #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Period Duration</th>
                <th className="py-3 px-4">Previous vs Revised</th>
                <th className="py-3 px-4">Net Arrear Payable</th>
                <th className="py-3 px-4">Reason / Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {safeArrears.map((arr) => (
                <tr key={arr.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">{arr.arrearNumber}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{arr.employeeName}</div>
                    <div className="text-xs text-slate-400">{arr.employeeCode}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-700">
                      {formatStatusLabel(arr.arrearType)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {arr.fromDate} to {arr.toDate}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    Rs. {Number(arr.previousAmount).toLocaleString()} ➔ Rs. {Number(arr.revisedAmount).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-bold text-emerald-700">
                    Rs. {Number(arr.arrearAmount).toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-xs text-slate-600">{arr.reason}</div>
                    <span className="text-[11px] font-semibold text-emerald-600">
                      {formatStatusLabel(arr.status)} (Included in Payroll)
                    </span>
                  </td>
                </tr>
              ))}
              {arrears.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 text-sm">
                    No arrear records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL: SALARY REVISION */}
      <Modal isOpen={isRevisionModalOpen} onClose={() => setIsRevisionModalOpen(false)} title="Create Salary Revision">
        <form onSubmit={handleSubmitRevision} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Select Employee *</label>
            <EmployeeSearchSelect
              employees={safeEmployees}
              value={revisionForm.employeeId}
              onChange={(val) => handleEmployeeSelectForRevision(val)}
              placeholder="Search employee by ID or name..."
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Previous Gross</label>
              <input
                type="text"
                disabled
                value={revisionForm.previousGross}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">New Gross Salary *</label>
              <input
                type="number"
                required
                value={revisionForm.newGross}
                onChange={(e) =>
                  setRevisionForm({
                    ...revisionForm,
                    newGross: e.target.value,
                    newBasic: (Number(e.target.value) * 0.6).toFixed(0),
                  })
                }
                placeholder="e.g. 100000"
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Revision Type *</label>
              <select
                value={revisionForm.revisionType}
                onChange={(e) => setRevisionForm({ ...revisionForm, revisionType: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              >
                <option value="ANNUAL">Annual Revision</option>
                <option value="EMPLOYMENT_CONFIRMATION">Employment Confirmation</option>
                <option value="PROMOTION">Promotion</option>
                <option value="MARKET_ADJUSTMENT">Market Adjustment</option>
                <option value="CORRECTION">Correction</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Effective Date *</label>
              <input
                type="date"
                required
                value={revisionForm.effectiveDate}
                onChange={(e) => setRevisionForm({ ...revisionForm, effectiveDate: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Reason / Justification *</label>
            <textarea
              required
              rows={2}
              value={revisionForm.reason}
              onChange={(e) => setRevisionForm({ ...revisionForm, reason: e.target.value })}
              placeholder="e.g. Annual performance review rating Exceeds Expectations"
              className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsRevisionModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium shadow-xs"
            >
              Submit for Approval
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: INCREMENT */}
      <Modal isOpen={isIncrementModalOpen} onClose={() => setIsIncrementModalOpen(false)} title="Propose Salary Increment">
        <form onSubmit={handleSubmitIncrement} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Employee *</label>
            <EmployeeSearchSelect
              employees={safeEmployees}
              value={incrementForm.employeeId}
              onChange={(val) => handleEmployeeSelectForIncrement(val)}
              placeholder="Search employee by ID or name..."
              required
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Current Gross</label>
              <input
                type="text"
                disabled
                value={incrementForm.currentSalary}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Increment % *</label>
              <input
                type="number"
                step="0.5"
                required
                value={incrementForm.incrementPercentage}
                onChange={(e) => {
                  const pct = Number(e.target.value);
                  const curr = Number(incrementForm.currentSalary);
                  const amt = Math.round(curr * (pct / 100));
                  setIncrementForm({
                    ...incrementForm,
                    incrementPercentage: e.target.value,
                    incrementAmount: amt.toString(),
                    revisedSalary: (curr + amt).toString(),
                  });
                }}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white font-semibold text-emerald-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Revised Salary</label>
              <input
                type="text"
                disabled
                value={`Rs. ${Number(incrementForm.revisedSalary).toLocaleString()}`}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-slate-50 font-bold text-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Effective Date *</label>
              <input
                type="date"
                required
                value={incrementForm.effectiveDate}
                onChange={(e) => setIncrementForm({ ...incrementForm, effectiveDate: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Reason *</label>
              <input
                type="text"
                required
                value={incrementForm.reason}
                onChange={(e) => setIncrementForm({ ...incrementForm, reason: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsIncrementModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium shadow-xs"
            >
              Save Proposal
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ARREAR */}
      <Modal isOpen={isArrearModalOpen} onClose={() => setIsArrearModalOpen(false)} title="Create Salary Arrear">
        <form onSubmit={handleSubmitArrear} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Employee *</label>
            <EmployeeSearchSelect
              employees={safeEmployees}
              value={arrearForm.employeeId}
              onChange={(val) => setArrearForm({ ...arrearForm, employeeId: val })}
              placeholder="Search employee by ID or name..."
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">From Date *</label>
              <input
                type="date"
                required
                value={arrearForm.fromDate}
                onChange={(e) => setArrearForm({ ...arrearForm, fromDate: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">To Date *</label>
              <input
                type="date"
                required
                value={arrearForm.toDate}
                onChange={(e) => setArrearForm({ ...arrearForm, toDate: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Previous Amount</label>
              <input
                type="number"
                required
                value={arrearForm.previousAmount}
                onChange={(e) => setArrearForm({ ...arrearForm, previousAmount: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Revised Amount</label>
              <input
                type="number"
                required
                value={arrearForm.revisedAmount}
                onChange={(e) => setArrearForm({ ...arrearForm, revisedAmount: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Calculated Arrear</label>
              <div className="p-2.5 bg-emerald-50 text-emerald-800 font-bold rounded-lg border border-emerald-200 text-sm">
                Rs. {(Number(arrearForm.revisedAmount) - Number(arrearForm.previousAmount)).toLocaleString()}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Reason *</label>
            <input
              type="text"
              required
              value={arrearForm.reason}
              onChange={(e) => setArrearForm({ ...arrearForm, reason: e.target.value })}
              className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsArrearModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium shadow-xs"
            >
              Save Arrear
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
