import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AttendanceOvertimeRecord } from '../../types/attendance.ts';
import { Employee } from '../../types/hrms.ts';
import { Modal } from '../common/Modal.tsx';
import {
  TrendingUp,
  Clock,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Calendar,
  AlertTriangle,
  RefreshCw,
  Check,
  X,
  Building2,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
  Zap,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const OvertimeView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeTab, setActiveTab] = useState<'LEDGER' | 'ENTITLEMENTS'>('LEDGER');

  // Ledger state
  const [overtimes, setOvertimes] = useState<AttendanceOvertimeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Entitlements state
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [entitlementFilter, setEntitlementFilter] = useState<'ALL' | 'ENTITLED' | 'NOT_ENTITLED'>('ALL');
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('');
  const [togglingEmployeeId, setTogglingEmployeeId] = useState<string | null>(null);

  // Action modal
  const [selectedOt, setSelectedOt] = useState<AttendanceOvertimeRecord | null>(null);
  const [actionType, setActionType] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [approvedHours, setApprovedHours] = useState('2.00');
  const [actionRemarks, setActionRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchOvertimes = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `companyId=${selectedCompany.id}&` : '';
      const statusParam = statusFilter !== 'ALL' ? `status=${statusFilter}&` : '';
      const res = await authFetch(`/api/attendance/overtime?${compParam}${statusParam}`);
      if (res.ok) {
        const data = await res.json();
        setOvertimes(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching overtime records:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      setLoadingEmployees(true);
      const compParam = selectedCompany ? `companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/employees?${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setEmployees(Array.isArray(data) ? data : data.employees || data.data || []);
      }
    } catch (err) {
      console.error('Error fetching employees for overtime entitlement:', err);
    } finally {
      setLoadingEmployees(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'LEDGER') {
      fetchOvertimes();
    } else {
      fetchEmployees();
    }
  }, [selectedCompany, statusFilter, activeTab]);

  const handleToggleEntitlement = async (emp: Employee) => {
    const nextVal = !emp.isOvertimeEligible;
    try {
      setTogglingEmployeeId(emp.id);
      const res = await authFetch(`/api/employees/${emp.id}/overtime-eligibility`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isOvertimeEligible: nextVal }),
      });
      if (res.ok) {
        setEmployees((prev) =>
          prev.map((e) => (e.id === emp.id ? { ...e, isOvertimeEligible: nextVal } : e))
        );
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update overtime entitlement');
      }
    } catch (err: any) {
      alert(err.message || 'Error updating overtime entitlement');
    } finally {
      setTogglingEmployeeId(null);
    }
  };

  const openActionModal = (ot: AttendanceOvertimeRecord, type: 'APPROVED' | 'REJECTED') => {
    setSelectedOt(ot);
    setActionType(type);
    setApprovedHours(ot.eligibleHours);
    setActionRemarks('');
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOt) return;

    try {
      setSubmitting(true);
      const res = await authFetch(`/api/attendance/overtime/${selectedOt.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: actionType,
          approvedHours: actionType === 'APPROVED' ? approvedHours : '0.00',
          approvalRemarks: actionRemarks.trim() || undefined,
        }),
      });

      if (res.ok) {
        setSelectedOt(null);
        await fetchOvertimes();
      }
    } catch (err) {
      console.error('Error updating overtime record:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = overtimes.filter(
    (o) =>
      o.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.overtimeType?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getOtBadge = (type: string) => {
    switch (type) {
      case 'NORMAL_DAY':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">NORMAL DAY (1.5x)</span>;
      case 'WEEKLY_OFF':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">REST DAY (2.0x)</span>;
      case 'HOLIDAY':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">HOLIDAY (2.0x)</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-50 text-slate-700">{type}</span>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">APPROVED</span>;
      case 'REJECTED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">REJECTED</span>;
      case 'PROCESSED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">PROCESSED TO PAYROLL</span>;
      case 'REQUESTED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">PENDING APPROVAL</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">CALCULATED</span>;
    }
  };

  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      emp.fullName?.toLowerCase().includes(employeeSearchTerm.toLowerCase()) ||
      emp.employeeId?.toLowerCase().includes(employeeSearchTerm.toLowerCase()) ||
      emp.departmentName?.toLowerCase().includes(employeeSearchTerm.toLowerCase()) ||
      emp.designationName?.toLowerCase().includes(employeeSearchTerm.toLowerCase());

    if (!matchesSearch) return false;
    if (entitlementFilter === 'ENTITLED') return Boolean(emp.isOvertimeEligible);
    if (entitlementFilter === 'NOT_ENTITLED') return !emp.isOvertimeEligible;
    return true;
  });

  const entitledCount = employees.filter((e) => e.isOvertimeEligible).length;

  return (
    <div className="space-y-5">
      {/* Module Navigation Tabs */}
      <div className="flex border-b border-slate-200 gap-2">
        <button
          onClick={() => setActiveTab('LEDGER')}
          className={`flex items-center gap-2 py-3 px-4 border-b-2 font-bold text-xs transition-colors cursor-pointer ${
            activeTab === 'LEDGER'
              ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40 rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Overtime Ledger & Approvals</span>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-mono">
            {overtimes.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('ENTITLEMENTS')}
          className={`flex items-center gap-2 py-3 px-4 border-b-2 font-bold text-xs transition-colors cursor-pointer ${
            activeTab === 'ENTITLEMENTS'
              ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40 rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Employee Overtime Entitlements</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
              entitledCount > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {entitledCount} Entitled
          </span>
        </button>
      </div>

      {/* TAB 1: OVERTIME LEDGER */}
      {activeTab === 'LEDGER' && (
        <div className="space-y-4">
          {/* Top Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <div>
              <h2 className="text-base font-bold text-slate-800">Overtime Ledger & Calculation</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Differentiated overtime pools: Normal Working Day, Weekly Off (Rest Day), and Holiday Duty with rate multipliers.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {['ALL', 'CALCULATED', 'REQUESTED', 'APPROVED', 'REJECTED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === st ? 'bg-indigo-600 text-white shadow-xs' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search employee, ID, overtime type..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
            />
          </div>

          {/* Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-3">Employee</th>
                    <th className="py-3 px-3">Overtime Classification</th>
                    <th className="py-3 px-3">Eligible Hours</th>
                    <th className="py-3 px-3">Approved Hours</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Remarks / Reason</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                          <span>Loading overtime ledger...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <TrendingUp className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <span>No overtime records found matching this filter.</span>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((ot) => (
                      <tr key={ot.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">{ot.overtimeDate}</td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{ot.employeeName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{ot.employeeCode}</div>
                        </td>
                        <td className="py-3 px-3">{getOtBadge(ot.overtimeType)}</td>
                        <td className="py-3 px-3 font-mono font-bold text-slate-900">
                          {ot.eligibleHours} hrs
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-emerald-700">
                          {ot.approvedHours || '0.00'} hrs
                        </td>
                        <td className="py-3 px-3">{getStatusBadge(ot.status)}</td>
                        <td className="py-3 px-3 text-slate-500 text-[11px]">{ot.approvalRemarks || '—'}</td>
                        <td className="py-3 px-3 text-right">
                          {ot.status !== 'APPROVED' && ot.status !== 'PROCESSED' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => openActionModal(ot, 'APPROVED')}
                                className="p-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
                                title="Approve Overtime"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => openActionModal(ot, 'REJECTED')}
                                className="p-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer"
                                title="Reject Overtime"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Locked</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EMPLOYEE OVERTIME ENTITLEMENTS */}
      {activeTab === 'ENTITLEMENTS' && (
        <div className="space-y-4">
          {/* Entitlement Policy Card */}
          <div className="bg-gradient-to-r from-amber-50 to-indigo-50 p-4 rounded-xl border border-amber-200/80 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-300 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Selective Overtime Entitlement Policy
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Overtime is not allowed to all employees. Mark overtime entitlement below for selected eligible staff.
                  Non-entitled employees will have overtime tracking skipped in daily attendance and overtime pay excluded from payroll.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
              <button
                onClick={fetchEmployees}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingEmployees ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by name, ID, department, designation..."
                value={employeeSearchTerm}
                onChange={(e) => setEmployeeSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setEntitlementFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  entitlementFilter === 'ALL'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                All ({employees.length})
              </button>
              <button
                onClick={() => setEntitlementFilter('ENTITLED')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                  entitlementFilter === 'ENTITLED'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Entitled ({entitledCount})</span>
              </button>
              <button
                onClick={() => setEntitlementFilter('NOT_ENTITLED')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                  entitlementFilter === 'NOT_ENTITLED'
                    ? 'bg-slate-700 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <UserX className="w-3.5 h-3.5" />
                <span>Not Entitled ({employees.length - entitledCount})</span>
              </button>
            </div>
          </div>

          {/* Entitlement Roster Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-3">Department</th>
                    <th className="py-3 px-3">Designation</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Overtime Entitlement</th>
                    <th className="py-3 px-4 text-right">Quick Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {loadingEmployees ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                          <span>Loading employee entitlement roster...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <span>No employees match the current filter.</span>
                      </td>
                    </tr>
                  ) : (
                    filteredEmployees.map((emp) => {
                      const isEligible = Boolean(emp.isOvertimeEligible);
                      const isBusy = togglingEmployeeId === emp.id;
                      return (
                        <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{emp.fullName}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{emp.employeeId}</div>
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-700">
                            {emp.departmentName || '—'}
                          </td>
                          <td className="py-3 px-3 text-slate-600">
                            {emp.designationName || '—'}
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-slate-100 text-slate-700">
                              {emp.employmentStatus || 'ACTIVE'}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            {isEligible ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                <span>Entitled</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                                <span>Excluded</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleEntitlement(emp)}
                              disabled={isBusy}
                              className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-all cursor-pointer shadow-xs ${
                                isEligible
                                  ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                              } ${isBusy ? 'opacity-50 cursor-wait' : ''}`}
                            >
                              {isBusy ? (
                                'Updating...'
                              ) : isEligible ? (
                                'Disable Overtime'
                              ) : (
                                '+ Mark Entitled'
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Action Modal */}
      {selectedOt && (
        <Modal
          isOpen={!!selectedOt}
          onClose={() => setSelectedOt(null)}
          title={`${actionType === 'APPROVED' ? 'Approve' : 'Reject'} Overtime: ${selectedOt.employeeName}`}
          maxWidth="md"
        >
          <form onSubmit={handleActionSubmit} className="space-y-4 text-xs text-slate-700">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span className="font-semibold text-slate-900">{selectedOt.overtimeDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Type:</span>
                <span className="font-semibold">{formatStatusLabel(selectedOt.overtimeType)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Eligible Calculated Hours:</span>
                <span className="font-mono font-bold text-slate-900">{selectedOt.eligibleHours} hrs</span>
              </div>
            </div>

            {actionType === 'APPROVED' && (
              <div>
                <label className="block font-semibold mb-1">Approved Payable Hours</label>
                <input
                  type="number"
                  step="0.25"
                  value={approvedHours}
                  onChange={(e) => setApprovedHours(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">Remarks / Audit Justification</label>
              <textarea
                value={actionRemarks}
                onChange={(e) => setActionRemarks(e.target.value)}
                placeholder="Manager / HR review comment..."
                rows={3}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedOt(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`px-4 py-2 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                  actionType === 'APPROVED' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {submitting ? 'Processing...' : `Confirm ${actionType}`}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
