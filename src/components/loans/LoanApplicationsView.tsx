import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  User,
  Banknote,
  DollarSign,
  Calendar,
  ShieldAlert,
  Send,
  Eye,
  X,
  FileCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { LoanApplication, LoanType, LoanPolicy, EligibilityCheckResult } from '../../types/loan.ts';
import { Modal } from '../common/Modal.tsx';
import { DocumentAttachmentField, DocumentAttachmentViewer } from '../common/DocumentAttachmentField.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatActionLabel } from '../../utils/uiLabels.ts';

export const LoanApplicationsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [applications, setApplications] = useState<LoanApplication[]>([]);
  const [types, setTypes] = useState<LoanType[]>([]);
  const [policies, setPolicies] = useState<LoanPolicy[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [selectedApp, setSelectedApp] = useState<LoanApplication | null>(null);
  const [showScheduleBreakdown, setShowScheduleBreakdown] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    employeeId: '',
    loanTypeId: '',
    policyId: '',
    requestedAmount: '',
    requestedTenureMonths: 12,
    preferredInstallmentAmount: '',
    purpose: '',
    applicationDate: new Date().toISOString().slice(0, 10),
    requiredDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    guarantorEmployeeId: '',
    remarks: '',
    supportingDocuments: [] as any[],
  });

  // Eligibility evaluation state
  const [eligibilityChecking, setEligibilityChecking] = useState(false);
  const [eligibilityResult, setEligibilityResult] = useState<EligibilityCheckResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const [appRes, typeRes, polRes, empRes] = await Promise.all([
        authFetch(`/api/loans/applications?companyId=${selectedCompany.id}`),
        authFetch(`/api/loans/types?companyId=${selectedCompany.id}`),
        authFetch(`/api/loans/policies?companyId=${selectedCompany.id}`),
        authFetch(`/api/employees?companyId=${selectedCompany.id}`),
      ]);

      if (appRes.ok) {
        const d = await appRes.json();
        setApplications(Array.isArray(d) ? d : d.applications || []);
      } else {
        setApplications([]);
      }
      if (typeRes.ok) {
        const d = await typeRes.json();
        setTypes(Array.isArray(d) ? d : d.types || []);
      } else {
        setTypes([]);
      }
      if (polRes.ok) {
        const d = await polRes.json();
        setPolicies(Array.isArray(d) ? d : d.policies || []);
      } else {
        setPolicies([]);
      }
      if (empRes.ok) {
        const d = await empRes.json();
        setEmployeesList(Array.isArray(d) ? d : d.employees || d.data || []);
      } else {
        setEmployeesList([]);
      }
    } catch (err) {
      console.error('Error fetching loan applications data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  // Run eligibility check when employee or loan type changes
  const checkEligibility = async (empId: string, typeId: string, amountStr: string, tenure: number) => {
    if (!selectedCompany || !empId || !typeId) {
      setEligibilityResult(null);
      return;
    }
    const amount = parseFloat(amountStr) || 0;
    try {
      setEligibilityChecking(true);
      const res = await authFetch('/api/loans/eligibility/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          employeeId: empId,
          loanTypeId: typeId,
          requestedAmount: amount,
          requestedTenureMonths: tenure,
        }),
      });
      if (res.ok) {
        const result = await res.json();
        setEligibilityResult(result);
      }
    } catch (err) {
      console.error('Error running eligibility check:', err);
    } finally {
      setEligibilityChecking(false);
    }
  };

  const handleFieldChange = (field: string, value: any) => {
    const updated = { ...formData, [field]: value };
    setFormData(updated);

    if (['employeeId', 'loanTypeId', 'requestedAmount', 'requestedTenureMonths'].includes(field)) {
      checkEligibility(
        field === 'employeeId' ? value : updated.employeeId,
        field === 'loanTypeId' ? value : updated.loanTypeId,
        field === 'requestedAmount' ? value : updated.requestedAmount,
        field === 'requestedTenureMonths' ? Number(value) : updated.requestedTenureMonths
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    setErrorMsg('');
    setSubmitting(true);

    try {
      const res = await authFetch('/api/loans/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          employeeId: formData.employeeId,
          loanTypeId: formData.loanTypeId,
          policyId: formData.policyId || undefined,
          requestedAmount: parseFloat(formData.requestedAmount),
          requestedTenureMonths: Number(formData.requestedTenureMonths),
          requestedInstallments: Number(formData.requestedTenureMonths),
          preferredInstallmentAmount: formData.preferredInstallmentAmount
            ? parseFloat(formData.preferredInstallmentAmount)
            : undefined,
          purpose: formData.purpose,
          applicationDate: formData.applicationDate,
          requiredDate: formData.requiredDate,
          guarantorEmployeeId: formData.guarantorEmployeeId || undefined,
          remarks: formData.remarks,
          supportingDocuments: formData.supportingDocuments.length > 0 ? formData.supportingDocuments : undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to submit application');
      }

      setShowApplyModal(false);
      resetForm();
      fetchData();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      employeeId: '',
      loanTypeId: '',
      policyId: '',
      requestedAmount: '',
      requestedTenureMonths: 12,
      preferredInstallmentAmount: '',
      purpose: '',
      applicationDate: new Date().toISOString().slice(0, 10),
      requiredDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      guarantorEmployeeId: '',
      remarks: '',
      supportingDocuments: [],
    });
    setEligibilityResult(null);
    setErrorMsg('');
  };

  const filtered = (applications || []).filter((app) => {
    if (!app) return false;
    const matchSearch =
      (app.applicationNumber || '').toLowerCase().includes(search.toLowerCase()) ||
      (app.employeeName && app.employeeName.toLowerCase().includes(search.toLowerCase())) ||
      (app.employeeCode && app.employeeCode.toLowerCase().includes(search.toLowerCase())) ||
      (app.typeName && app.typeName.toLowerCase().includes(search.toLowerCase())) ||
      (app.loanTypeName && app.loanTypeName.toLowerCase().includes(search.toLowerCase())) ||
      (app.purpose && app.purpose.toLowerCase().includes(search.toLowerCase()));
    const matchStatus = statusFilter === 'ALL' || app.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">Approved</span>;
      case 'DISBURSED':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-teal-100 text-teal-800">Disbursed</span>;
      case 'REJECTED':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-rose-100 text-rose-800">Rejected</span>;
      case 'UNDER_REVIEW':
      case 'APPROVAL_PENDING':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">Pending Approval</span>;
      default:
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-slate-100 text-slate-800">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Loan Applications</h2>
          <p className="text-sm text-slate-500 mt-1">
            Create, track, and review employee loan and advance requests with automated policy validation.
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowApplyModal(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded-xl transition shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Apply for Loan
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by ID, name, loan type..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {['ALL', 'SUBMITTED', 'APPROVAL_PENDING', 'APPROVED', 'DISBURSED', 'REJECTED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' ? 'All Applications' : st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading loan applications...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-medium text-slate-700">No loan applications found</p>
            <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
              {search
                ? `No loan records found matching "${search}". Newly added employees do not have loan applications yet until submitted.`
                : 'Submit a new application or adjust filter criteria'}
            </p>
            {search && (
              <button
                onClick={() => {
                  resetForm();
                  setShowApplyModal(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-xl transition shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Apply for Loan for this Employee
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Application #</th>
                  <th className="px-6 py-4">Employee</th>
                  <th className="px-6 py-4">Loan Type</th>
                  <th className="px-6 py-4 text-right">Amount (PKR)</th>
                  <th className="px-6 py-4 text-center">Tenure</th>
                  <th className="px-6 py-4">Applied Date</th>
                  <th className="px-6 py-4 text-center">Status</th>
                  <th className="px-6 py-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4 font-mono font-medium text-slate-900">
                      {app.applicationNumber}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900">{app.employeeName}</div>
                      <div className="text-xs text-slate-400">
                        {app.employeeCode} {app.departmentName ? `• ${app.departmentName}` : ''}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-medium text-slate-800">{app.loanTypeName || app.typeName}</span>
                    </td>
                    <td className="px-6 py-4 text-right font-semibold text-slate-900">
                      Rs. {Number(app.requestedAmount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md text-xs font-medium">
                        {app.requestedTenureMonths} mos
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-500 text-xs">
                      {formatDate(app.applicationDate)}
                    </td>
                    <td className="px-6 py-4 text-center">{getStatusBadge(app.status)}</td>
                    <td className="px-6 py-4 text-center">
                      <button
                        onClick={() => setSelectedApp(app)}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedApp && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedApp(null)}
          title={`Application Details - ${selectedApp.applicationNumber}`}
        >
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl">
              <div>
                <span className="text-xs text-slate-400 block">Applicant</span>
                <span className="font-semibold text-slate-900">{selectedApp.employeeName}</span>
                <span className="text-xs text-slate-500 block">({selectedApp.employeeCode})</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Loan Type</span>
                <span className="font-semibold text-slate-900">{selectedApp.loanTypeName || selectedApp.typeName}</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Status</span>
                <div className="mt-1">{getStatusBadge(selectedApp.status)}</div>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Requested Amount</span>
                <span className="font-semibold text-emerald-600 text-base">
                  Rs. {Number(selectedApp.requestedAmount).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Tenure</span>
                <span className="font-semibold text-slate-900">
                  {selectedApp.requestedTenureMonths} Months
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Application Date</span>
                <span className="font-semibold text-slate-900">
                  {formatDate(selectedApp.applicationDate)}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-2">Purpose</h4>
              <p className="text-sm bg-white p-3 rounded-xl border border-slate-200 text-slate-700">
                {selectedApp.purpose}
              </p>
            </div>

            {/* Approvals Trail */}
            {selectedApp.approvals && Array.isArray(selectedApp.approvals) && selectedApp.approvals.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-3">
                  Approval History
                </h4>
                <div className="space-y-2">
                  {selectedApp.approvals.map((ap) => (
                    <div
                      key={ap.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/50"
                    >
                      <div>
                        <div className="font-medium text-slate-900 text-sm">
                          {ap.levelName} ({ap.approverRole})
                        </div>
                        {ap.comments && (
                          <p className="text-xs text-slate-500 italic mt-0.5">"{ap.comments}"</p>
                        )}
                      </div>
                      <div className="text-right">
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            ap.action === 'APPROVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ap.action === 'REJECTED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {formatActionLabel(ap.action)}
                        </span>
                        {ap.actionDate && (
                          <div className="text-[11px] text-slate-400 mt-1">
                            {formatDate(ap.actionDate)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedApp.supportingDocuments && (
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <DocumentAttachmentViewer
                  documents={selectedApp.supportingDocuments}
                  label="Attached Loan Documents"
                />
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedApp(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-xl transition"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Apply Loan Modal with Real-Time Eligibility Engine */}
      {showApplyModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowApplyModal(false)}
          title="Create New Loan Application"
        >
          <form onSubmit={handleSubmit} className="space-y-5">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Employee <span className="text-rose-500">*</span>
                </label>
                <EmployeeSearchSelect
                  employees={employeesList || []}
                  value={formData.employeeId}
                  onChange={(val) => handleFieldChange('employeeId', val)}
                  placeholder="Search employee by ID or name..."
                  emptyLabel="Select Employee"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Loan Type <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={formData.loanTypeId}
                  onChange={(e) => handleFieldChange('loanTypeId', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">Select Loan Type</option>
                  {(types || [])
                    .filter((t) => t && t.status === 'ACTIVE')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.typeName} (Max: Rs. {Number(t.maxAmount).toLocaleString()})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Requested Amount (PKR) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  placeholder="e.g. 200000"
                  value={formData.requestedAmount}
                  onChange={(e) => handleFieldChange('requestedAmount', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Tenure (Months) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max="120"
                  value={formData.requestedTenureMonths}
                  onChange={(e) => handleFieldChange('requestedTenureMonths', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Required Disbursement Date
                </label>
                <input
                  type="date"
                  value={formData.requiredDate}
                  onChange={(e) => handleFieldChange('requiredDate', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Guarantor (Optional)
                </label>
                <EmployeeSearchSelect
                  employees={(employeesList || []).filter((e) => e && e.id !== formData.employeeId)}
                  value={formData.guarantorEmployeeId}
                  onChange={(val) => handleFieldChange('guarantorEmployeeId', val)}
                  placeholder="Search guarantor by ID or name..."
                  emptyLabel="No Guarantor Required"
                  allowClear
                />
              </div>
            </div>

            {/* Installment Recovery Schedule Summary per Excel Model */}
            {parseFloat(formData.requestedAmount || '0') > 0 && Number(formData.requestedTenureMonths) > 0 && (() => {
              const reqAmt = parseFloat(formData.requestedAmount || '0');
              const tenure = Math.max(1, Number(formData.requestedTenureMonths) || 12);
              const regInst = Math.floor(reqAmt / tenure);
              const lastInst = reqAmt - regInst * (tenure - 1);

              return (
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Banknote className="w-4 h-4 text-emerald-700" />
                      <span className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                        Repayment Plan (Equal Installments + Final Balance)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowScheduleBreakdown(!showScheduleBreakdown)}
                      className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                    >
                      {showScheduleBreakdown ? 'Hide Month-by-Month Schedule' : 'View Month-by-Month Schedule'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="bg-white p-2.5 rounded-xl border border-emerald-100 shadow-2xs">
                      <span className="text-slate-500 block text-[11px]">Months 1 to {tenure - 1} Installment</span>
                      <strong className="text-sm font-mono text-emerald-900">
                        PKR {regInst.toLocaleString()} / mo
                      </strong>
                    </div>

                    <div className="bg-white p-2.5 rounded-xl border border-emerald-100 shadow-2xs">
                      <span className="text-slate-500 block text-[11px]">Final Month {tenure} Installment</span>
                      <strong className="text-sm font-mono text-blue-900">
                        PKR {lastInst.toLocaleString()}
                      </strong>
                      <span className="block text-[10px] text-slate-400 mt-0.5">Remaining balance (Total - Recovered)</span>
                    </div>

                    <div className="bg-white p-2.5 rounded-xl border border-emerald-100 shadow-2xs">
                      <span className="text-slate-500 block text-[11px]">Total Deducted Amount</span>
                      <strong className="text-sm font-mono text-slate-900">
                        PKR {reqAmt.toLocaleString()}
                      </strong>
                      <span className="block text-[10px] text-emerald-600 font-medium mt-0.5">✓ 100% principal cleared</span>
                    </div>
                  </div>

                  {showScheduleBreakdown && (
                    <div className="mt-3 pt-3 border-t border-emerald-200/60">
                      <div className="max-h-48 overflow-y-auto rounded-xl border border-emerald-200 bg-white">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-emerald-50 text-emerald-900 font-bold sticky top-0 border-b border-emerald-200">
                            <tr>
                              <th className="px-3 py-1.5 text-center">Installment #</th>
                              <th className="px-3 py-1.5 text-right">Deduction (PKR)</th>
                              <th className="px-3 py-1.5 text-right">Cumulative Recovered</th>
                              <th className="px-3 py-1.5 text-right">Remaining Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                            {Array.from({ length: tenure }).map((_, idx) => {
                              const instNum = idx + 1;
                              const isLast = instNum === tenure;
                              const amount = isLast ? lastInst : regInst;
                              const cumRecovered = isLast ? reqAmt : regInst * instNum;
                              const remBal = Math.max(0, reqAmt - cumRecovered);

                              return (
                                <tr key={instNum} className={isLast ? 'bg-blue-50/60 font-bold' : ''}>
                                  <td className="px-3 py-1 text-center font-sans">
                                    {instNum} {isLast && <span className="text-[10px] text-blue-700 font-semibold">(Final Balance)</span>}
                                  </td>
                                  <td className="px-3 py-1 text-right text-emerald-700">
                                    {amount.toLocaleString()}
                                  </td>
                                  <td className="px-3 py-1 text-right text-slate-600">
                                    {cumRecovered.toLocaleString()}
                                  </td>
                                  <td className="px-3 py-1 text-right text-slate-900">
                                    {remBal.toLocaleString()}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-emerald-800 italic">
                    Note: Deductions will follow this schedule automatically in monthly payroll without requiring manual loan amount adjustments.
                  </p>
                </div>
              );
            })()}

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Purpose of Loan <span className="text-rose-500">*</span>
              </label>
              <textarea
                required
                rows={2}
                placeholder="State the reason / purpose for loan request..."
                value={formData.purpose}
                onChange={(e) => handleFieldChange('purpose', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* REAL-TIME ELIGIBILITY ENGINE CARD */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-emerald-600" />
                  Backend Policy Eligibility Engine
                </span>
                {eligibilityChecking && (
                  <span className="text-xs text-slate-500 animate-pulse">Evaluating rules...</span>
                )}
              </div>

              {eligibilityResult ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-3 py-1 text-xs font-bold rounded-full ${
                        eligibilityResult.eligible
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {eligibilityResult.eligible ? '✓ ELIGIBLE' : '✕ NOT ELIGIBLE'}
                    </span>
                    <span className="text-xs text-slate-600">
                      Calculated Max Allowed: <strong>Rs. {Number(eligibilityResult.calculatedMaxAllowedAmount ?? (eligibilityResult as any).maxEligibleAmount ?? 0).toLocaleString()}</strong>
                    </span>
                    <span className="text-xs text-slate-600">
                      Est. Installment: <strong>Rs. {Number(eligibilityResult.estimatedMonthlyInstallment ?? (eligibilityResult as any).maxAllowedInstallment ?? 0).toLocaleString()}/mo</strong>
                    </span>
                  </div>

                  {/* Conditions List */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {(eligibilityResult.conditions || (eligibilityResult as any).rulesChecked || []).map((cond: any, idx: number) => (
                      <div
                        key={idx}
                        className={`flex items-start gap-2 p-2 rounded-lg border ${
                          cond.passed
                            ? 'bg-emerald-50/50 border-emerald-200/60 text-emerald-900'
                            : 'bg-rose-50/50 border-rose-200/60 text-rose-900'
                        }`}
                      >
                        {cond.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="font-semibold">{cond.ruleName}</div>
                          <div className="text-[11px] opacity-80">{cond.message || cond.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">
                  Select an employee, loan type, and amount to view real-time policy eligibility.
                </p>
              )}
            </div>

            <div>
              <DocumentAttachmentField
                label="Supporting Documents (Guarantor Form, Promissory Note, Proof of Need)"
                helperText="Upload signed agreement, guarantor undertaking, medical bills, or fee challans (PDF, JPG, PNG, DOCX)"
                moduleName="loans"
                multiple={true}
                value={formData.supportingDocuments}
                onChange={(docs) => handleFieldChange('supportingDocuments', docs || [])}
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-xl transition shadow-xs disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting...' : 'Submit Application'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
