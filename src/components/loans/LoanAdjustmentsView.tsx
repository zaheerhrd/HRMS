import React, { useState, useEffect } from 'react';
import {
  RotateCcw,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  HelpCircle,
  FileText,
  DollarSign,
  Calendar,
  AlertCircle,
  Building2,
  Printer,
  ChevronRight,
  TrendingDown,
  PauseCircle,
  Wallet,
  CheckSquare,
  Filter,
  ArrowRight,
  UserCheck,
  Shield,
  FileCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LoanAdjustmentRequest, EmployeeLoan, LoanAdjustmentRequestType } from '../../types/loan.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  derivePlanFromMonthlyInstallment,
  derivePlanFromRemainingMonths,
  derivePlanFromLastInstallment,
  validateInstallmentScheduleInputs,
  roundInstallmentCurrency,
} from '../../utils/loanInstallmentPlan.ts';

export const LoanAdjustmentsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [requests, setRequests] = useState<LoanAdjustmentRequest[]>([]);
  const [activeLoans, setActiveLoans] = useState<EmployeeLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalRequests: 0,
    pendingRequests: 0,
    approvedRequests: 0,
    rejectedRequests: 0,
    installmentRevisions: 0,
    temporarySuspensions: 0,
    settlementsAndPrepayments: 0,
    totalRepaidAmount: 0,
  });

  // Filters
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showActionModal, setShowActionModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<LoanAdjustmentRequest | null>(null);
  const [receiptData, setReceiptData] = useState<any | null>(null);
  const [actionType, setActionType] = useState<'APPROVE' | 'REJECT' | 'REQUEST_CLARIFICATION'>('APPROVE');
  const [actionRemarks, setActionRemarks] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  // Form State
  const [formType, setFormType] = useState<LoanAdjustmentRequestType>('INSTALLMENT_REVISION');
  const [selectedLoanId, setSelectedLoanId] = useState('');
  const [initiatedBy, setInitiatedBy] = useState<'HR_FINANCE' | 'EMPLOYEE'>('HR_FINANCE');
  const [reason, setReason] = useState('');
  const [effectiveMonth, setEffectiveMonth] = useState(new Date().toISOString().slice(0, 7));
  const [proposedInstallment, setProposedInstallment] = useState('');
  const [revisedMonths, setRevisedMonths] = useState('');
  const [lastInstallment, setLastInstallment] = useState('');
  const [suspensionStartMonth, setSuspensionStartMonth] = useState(new Date().toISOString().slice(0, 7));
  const [suspensionEndMonth, setSuspensionEndMonth] = useState(
    (() => {
      const d = new Date();
      d.setMonth(d.getMonth() + 1);
      return d.toISOString().slice(0, 7);
    })()
  );
  const [suspensionMonths, setSuspensionMonths] = useState(2);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'BANK_TRANSFER' | 'CASH' | 'ONLINE' | 'CHEQUE'>('BANK_TRANSFER');
  const [paymentReference, setPaymentReference] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const [reqRes, statsRes, loansRes] = await Promise.all([
        authFetch(`/api/loans/adjustment-requests?companyId=${selectedCompany.id}`),
        authFetch(`/api/loans/adjustment-requests/stats?companyId=${selectedCompany.id}`),
        authFetch(`/api/loans/loans?companyId=${selectedCompany.id}`),
      ]);

      if (reqRes.ok) {
        setRequests(await reqRes.json());
      }
      if (statsRes.ok) {
        setStats(await statsRes.json());
      }
      if (loansRes.ok) {
        const all: EmployeeLoan[] = await loansRes.json();
        setActiveLoans(all.filter((l) => l.loanStatus === 'ACTIVE'));
      }
    } catch (err) {
      console.error('Error fetching loan adjustment requests:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const selectedLoan = activeLoans.find((l) => l.id === selectedLoanId);

  // Form Previews
  const currentBalance = selectedLoan ? parseFloat(String(selectedLoan.outstandingBalance || '0')) : 0;
  const currentInst = selectedLoan ? parseFloat(String(selectedLoan.installmentAmount || '0')) : 0;
  const currentTenure = selectedLoan ? selectedLoan.remainingInstallments || 0 : 0;

  let previewNewTenure = currentTenure;
  let previewNewBalance = currentBalance;
  const previewMonthlyVal =
    formType === 'INSTALLMENT_REVISION'
      ? roundInstallmentCurrency(proposedInstallment || currentInst)
      : currentInst;
  let previewLastInstVal = currentInst;

  if (formType === 'INSTALLMENT_REVISION') {
    const pMonths = parseInt(revisedMonths || '0', 10);
    const pInst = roundInstallmentCurrency(proposedInstallment || '0');
    const pLast = roundInstallmentCurrency(lastInstallment || '0');
    if (pMonths > 0) {
      previewNewTenure = pMonths;
      previewLastInstVal =
        pLast > 0
          ? pLast
          : pMonths === 1
          ? roundInstallmentCurrency(currentBalance)
          : Math.max(0, roundInstallmentCurrency(currentBalance - pInst * (pMonths - 1)));
    } else if (pInst > 0 && currentBalance > 0) {
      const derived = derivePlanFromMonthlyInstallment(currentBalance, pInst);
      previewNewTenure = derived.remainingMonths;
      previewLastInstVal = derived.lastInstallment;
    }
  } else if (formType === 'TEMPORARY_SUSPENSION') {
    previewNewTenure = currentTenure + (Number(suspensionMonths) || 0);
  } else if (formType === 'ADDITIONAL_PAYMENT') {
    const pay = parseFloat(paymentAmount || '0');
    if (pay > 0) {
      previewNewBalance = Math.max(0, currentBalance - pay);
      previewNewTenure = Math.max(1, Math.ceil(previewNewBalance / (currentInst || 1)));
    }
  } else if (formType === 'FULL_SETTLEMENT') {
    previewNewBalance = 0;
    previewNewTenure = 0;
  }

  const prefillRevisionFromLoan = (loan?: EmployeeLoan) => {
    if (!loan) {
      setProposedInstallment('');
      setRevisedMonths('');
      setLastInstallment('');
      return;
    }
    const bal = roundInstallmentCurrency(loan.outstandingBalance || '0');
    const inst = roundInstallmentCurrency(loan.installmentAmount || '0');
    if (bal <= 0) {
      setProposedInstallment(inst > 0 ? String(inst) : '');
      setRevisedMonths('0');
      setLastInstallment('0');
      return;
    }
    const rem = Math.max(0, Math.floor(Number(loan.remainingInstallments || 0)));
    const minNeeded = inst > 0 ? Math.max(1, Math.ceil((bal - 0.005) / inst)) : 1;
    const initialMonths =
      rem > 0 && rem <= minNeeded && (rem === 1 || inst * (rem - 1) < bal - 0.005)
        ? rem
        : minNeeded;
    const plan =
      initialMonths > 0 && inst > 0
        ? derivePlanFromRemainingMonths(bal, inst, initialMonths)
        : derivePlanFromMonthlyInstallment(bal, inst || bal);
    setProposedInstallment(plan.monthlyInstallment > 0 ? String(plan.monthlyInstallment) : '');
    setRevisedMonths(String(plan.remainingMonths));
    setLastInstallment(String(plan.lastInstallment));
  };

  const handleSelectRevisionLoan = (loanId: string) => {
    setSelectedLoanId(loanId);
    const loan = activeLoans.find((l) => l.id === loanId);
    prefillRevisionFromLoan(loan);
  };

  const handleProposedMonthlyChange = (val: string) => {
    setProposedInstallment(val);
    setFormError('');
    const num = parseFloat(val);
    if (Number.isFinite(num) && num > 0 && currentBalance > 0) {
      const plan = derivePlanFromMonthlyInstallment(currentBalance, num);
      setRevisedMonths(String(plan.remainingMonths));
      setLastInstallment(String(plan.lastInstallment));
    }
  };

  const handleRevisedMonthsChange = (val: string) => {
    setRevisedMonths(val);
    setFormError('');
    const months = parseInt(val, 10);
    if (Number.isFinite(months) && months >= 1 && currentBalance > 0) {
      const curMonthly = parseFloat(proposedInstallment || '0') || currentInst;
      const plan = derivePlanFromRemainingMonths(currentBalance, curMonthly, months);
      setProposedInstallment(String(plan.monthlyInstallment));
      setLastInstallment(String(plan.lastInstallment));
    }
  };

  const handleLastInstallmentChange = (val: string) => {
    setLastInstallment(val);
    setFormError('');
    const last = parseFloat(val);
    const months = parseInt(revisedMonths || '1', 10) || 1;
    if (Number.isFinite(last) && last > 0 && currentBalance > 0 && months >= 2 && last < currentBalance - 0.005) {
      const res = derivePlanFromLastInstallment(currentBalance, months, last);
      if (res.valid) {
        setProposedInstallment(String(res.monthlyInstallment));
      }
    }
  };

  const handleOpenCreateModal = (type: LoanAdjustmentRequestType = 'INSTALLMENT_REVISION') => {
    setFormType(type);
    setFormError('');
    let targetLoan = selectedLoan;
    if (activeLoans.length > 0 && !selectedLoanId) {
      targetLoan = activeLoans[0];
      setSelectedLoanId(activeLoans[0].id);
    }
    if (targetLoan) {
      prefillRevisionFromLoan(targetLoan);
    }
    setShowCreateModal(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoanId) {
      setFormError('Please select an active employee loan.');
      return;
    }
    if (!reason.trim()) {
      setFormError('Please provide a specific justification/reason for this request.');
      return;
    }

    let validatedRevision: {
      effectiveMonthly: number;
      effectiveMonths: number;
      effectiveLast: number;
    } | null = null;

    if (formType === 'INSTALLMENT_REVISION') {
      const check = validateInstallmentScheduleInputs({
        balance: currentBalance,
        monthlyInstallment: parseFloat(proposedInstallment || '0'),
        remainingMonths: parseInt(revisedMonths || '0', 10),
        lastInstallment,
      });
      if (!check.ok) {
        setFormError(check.error);
        return;
      }
      validatedRevision = check;
    }

    try {
      setFormSubmitting(true);
      setFormError('');

      const payload = {
        loanId: selectedLoanId,
        requestType: formType,
        initiatedBy,
        reason,
        effectiveMonth,
        proposedInstallment:
          formType === 'INSTALLMENT_REVISION'
            ? validatedRevision?.effectiveMonthly ?? proposedInstallment
            : null,
        revisedTenureMonths:
          formType === 'INSTALLMENT_REVISION'
            ? validatedRevision?.effectiveMonths ?? (parseInt(revisedMonths || '0', 10) || null)
            : null,
        lastInstallmentAmount:
          formType === 'INSTALLMENT_REVISION'
            ? validatedRevision?.effectiveLast ?? (lastInstallment || null)
            : null,
        suspensionStartMonth: formType === 'TEMPORARY_SUSPENSION' ? suspensionStartMonth : null,
        suspensionEndMonth: formType === 'TEMPORARY_SUSPENSION' ? suspensionEndMonth : null,
        suspensionMonths: formType === 'TEMPORARY_SUSPENSION' ? suspensionMonths : null,
        paymentAmount:
          formType === 'ADDITIONAL_PAYMENT'
            ? paymentAmount
            : formType === 'FULL_SETTLEMENT'
            ? currentBalance
            : null,
        paymentMethod:
          formType === 'ADDITIONAL_PAYMENT' || formType === 'FULL_SETTLEMENT' ? paymentMethod : null,
        paymentReference:
          formType === 'ADDITIONAL_PAYMENT' || formType === 'FULL_SETTLEMENT' ? paymentReference : null,
      };

      const res = await authFetch('/api/loans/adjustment-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to submit adjustment request');
      }

      setShowCreateModal(false);
      // Reset form
      setReason('');
      setPaymentAmount('');
      setPaymentReference('');
      await fetchData();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleOpenActionModal = (
    req: LoanAdjustmentRequest,
    action: 'APPROVE' | 'REJECT' | 'REQUEST_CLARIFICATION'
  ) => {
    setSelectedRequest(req);
    setActionType(action);
    setActionRemarks(
      action === 'APPROVE'
        ? 'Verified and approved as per company credit policy and payroll schedule.'
        : action === 'REJECT'
        ? 'Insufficient documentation or exceeds loan policy limits.'
        : 'Please attach recent payment receipt or official medical certificate.'
    );
    setShowActionModal(true);
  };

  const handleActionSubmit = async () => {
    if (!selectedRequest) return;
    try {
      setActionSubmitting(true);
      const res = await authFetch(`/api/loans/adjustment-requests/${selectedRequest.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: actionType,
          remarks: actionRemarks,
          rejectionReason: actionType === 'REJECT' ? actionRemarks : undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to process request');
      }

      setShowActionModal(false);
      setSelectedRequest(null);
      await fetchData();
    } catch (err: any) {
      alert(`Action failed: ${err.message}`);
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleOpenReceipt = async (req: LoanAdjustmentRequest) => {
    try {
      const res = await authFetch(`/api/loans/adjustment-requests/${req.id}/receipt`);
      if (res.ok) {
        setReceiptData(await res.json());
        setShowReceiptModal(true);
      }
    } catch (err) {
      console.error('Error fetching receipt:', err);
    }
  };

  // Filtered requests list
  const filteredRequests = requests.filter((r) => {
    const matchSearch =
      search === '' ||
      r.requestNumber?.toLowerCase().includes(search.toLowerCase()) ||
      r.employeeName?.toLowerCase().includes(search.toLowerCase()) ||
      r.employeeCode?.toLowerCase().includes(search.toLowerCase()) ||
      r.loanNumber?.toLowerCase().includes(search.toLowerCase()) ||
      r.reason?.toLowerCase().includes(search.toLowerCase());

    const matchType = typeFilter === 'ALL' || r.requestType === typeFilter;
    const matchStatus = statusFilter === 'ALL' || r.status === statusFilter;

    return matchSearch && matchType && matchStatus;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-emerald-600 text-white rounded-2xl shadow-xs">
              <RotateCcw className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                  Loan Adjustments & Repayment Management
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
                Manage employee installment revisions, temporary payroll deduction suspensions (with automated tenure
                extension), and partial or full repayments with immediate ledger updates and payroll synchronization.
              </p>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleOpenCreateModal('INSTALLMENT_REVISION')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition border border-emerald-200/60"
            >
              <TrendingDown className="w-3.5 h-3.5" />
              Revise Installment
            </button>
            <button
              onClick={() => handleOpenCreateModal('TEMPORARY_SUSPENSION')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-50 text-amber-700 hover:bg-amber-100 transition border border-amber-200/60"
            >
              <PauseCircle className="w-3.5 h-3.5" />
              Suspend Deduction
            </button>
            <button
              onClick={() => handleOpenCreateModal('ADDITIONAL_PAYMENT')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 transition border border-blue-200/60"
            >
              <Wallet className="w-3.5 h-3.5" />
              Partial Repayment
            </button>
            <button
              onClick={() => handleOpenCreateModal('FULL_SETTLEMENT')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition shadow-xs"
            >
              <Plus className="w-4 h-4" />
              New Adjustment Request
            </button>
          </div>
        </div>

        {/* KPI Cards Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6 pt-6 border-t border-slate-100">
          <div className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Total Requests</span>
              <FileText className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-xl font-bold text-slate-900 mt-1">{stats.totalRequests}</p>
            <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
              <span className="text-emerald-600 font-semibold">{stats.approvedRequests} Approved</span>
              <span>•</span>
              <span className="text-slate-400">{stats.rejectedRequests} Rejected</span>
            </div>
          </div>

          <div className="p-3.5 bg-amber-50/50 rounded-xl border border-amber-200/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-amber-700">Pending Approvals</span>
              <Clock className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-xl font-bold text-amber-800 mt-1">{stats.pendingRequests}</p>
            <p className="text-[11px] text-amber-600 mt-1 font-medium">Single-step HR review required</p>
          </div>

          <div className="p-3.5 bg-sky-50/50 rounded-xl border border-sky-200/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-sky-700">Active Suspensions</span>
              <PauseCircle className="w-4 h-4 text-sky-500" />
            </div>
            <p className="text-xl font-bold text-sky-800 mt-1">{stats.temporarySuspensions}</p>
            <p className="text-[11px] text-sky-600 mt-1 font-medium">Tenure extended on resumption</p>
          </div>

          <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-700">Total Recovered / Settled</span>
              <DollarSign className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-xl font-bold text-emerald-800 mt-1">
              Rs. {Number(stats.totalRepaidAmount || 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-emerald-600 mt-1 font-medium">
              {stats.settlementsAndPrepayments} Direct payments posted
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Table Filters & Toolbar */}
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Request #, Employee, Loan #, reason..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Type Filter */}
            <div className="flex items-center gap-1.5 bg-slate-50 px-2 py-1.5 rounded-xl border border-slate-200 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500 font-medium">Type:</span>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="bg-transparent text-slate-700 font-semibold focus:outline-none text-xs"
              >
                <option value="ALL">All Types</option>
                <option value="INSTALLMENT_REVISION">Installment Revision</option>
                <option value="TEMPORARY_SUSPENSION">Deduction Suspension</option>
                <option value="ADDITIONAL_PAYMENT">Partial Prepayment</option>
                <option value="FULL_SETTLEMENT">Full Loan Settlement</option>
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5 bg-slate-50 px-2 py-1.5 rounded-xl border border-slate-200 text-xs">
              <span className="text-slate-500 font-medium">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-transparent text-slate-700 font-semibold focus:outline-none text-xs"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING">Pending Direct Approval</option>
                <option value="APPROVED">Approved & Applied</option>
                <option value="REJECTED">Rejected</option>
                <option value="CLARIFICATION_REQUESTED">Clarification Requested</option>
              </select>
            </div>
          </div>
        </div>

        {/* Requests Table */}
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-12 text-center text-slate-400">
              <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs font-medium">Loading loan adjustments & requests...</p>
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-400">
                <RotateCcw className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">No Adjustment Requests Found</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                No loan adjustment or repayment requests match your filters. Click "New Adjustment Request" to submit a
                new request.
              </p>
              <button
                onClick={() => handleOpenCreateModal()}
                className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                Create New Request
              </button>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Request # & Date</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Loan Reference</th>
                  <th className="py-3 px-4">Request Type</th>
                  <th className="py-3 px-4">Proposed Adjustment & Impact</th>
                  <th className="py-3 px-4">Reason / Notes</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRequests.map((req) => {
                  const isRevision = req.requestType === 'INSTALLMENT_REVISION';
                  const isSuspension = req.requestType === 'TEMPORARY_SUSPENSION';
                  const isPartial = req.requestType === 'ADDITIONAL_PAYMENT';
                  const isSettlement = req.requestType === 'FULL_SETTLEMENT';

                  return (
                    <tr key={req.id} className="hover:bg-slate-50/60 transition">
                      {/* Request # & Date */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{req.requestNumber}</div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3" />
                          {formatDate(req.createdAt)}
                        </div>
                        <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">
                          {req.initiatedBy === 'EMPLOYEE' ? 'Self Service' : 'HR Initiated'}
                        </span>
                      </td>

                      {/* Employee Info */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{req.employeeName}</div>
                        <div className="text-[11px] text-slate-500">{req.employeeCode}</div>
                        <div className="text-[10px] text-slate-400">{req.departmentName || '—'}</div>
                      </td>

                      {/* Loan Reference */}
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900">{req.loanNumber}</div>
                        <div className="text-[11px] text-slate-500">
                          Balance: Rs. {Number(req.currentOutstandingBalance || 0).toLocaleString()}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          EMI: Rs. {Number(req.currentInstallment || 0).toLocaleString()} /mo
                        </div>
                      </td>

                      {/* Request Type */}
                      <td className="py-3.5 px-4">
                        {isRevision && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                            <TrendingDown className="w-3 h-3" />
                            Installment Revision
                          </span>
                        )}
                        {isSuspension && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                            <PauseCircle className="w-3 h-3" />
                            Deduction Suspension
                          </span>
                        )}
                        {isPartial && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-800">
                            <Wallet className="w-3 h-3" />
                            Partial Prepayment
                          </span>
                        )}
                        {isSettlement && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800">
                            <FileCheck className="w-3 h-3" />
                            Full Loan Settlement
                          </span>
                        )}
                      </td>

                      {/* Proposed Adjustment & Impact */}
                      <td className="py-3.5 px-4 max-w-xs">
                        {isRevision && (() => {
                          const reqBal = Number(req.currentOutstandingBalance || 0);
                          const reqMonthly = Number(req.proposedInstallment || 0);
                          const reqMonths = Number(req.revisedTenureMonths || 1);
                          const reqLast =
                            reqMonths <= 1
                              ? reqBal
                              : roundInstallmentCurrency(reqBal - reqMonthly * (reqMonths - 1));
                          const hasCustomLast =
                            reqBal > 0 && reqMonths > 1 && Math.abs(reqLast - reqMonthly) > 0.01;
                          return (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-emerald-700">
                                Proposed: Rs. {reqMonthly.toLocaleString()} /mo
                              </div>
                              {hasCustomLast && (
                                <div className="text-[11px] font-medium text-indigo-700">
                                  Last Installment: Rs. {reqLast.toLocaleString()}
                                </div>
                              )}
                              <div className="text-[11px] text-slate-500">
                                Tenure: {req.currentTenureMonths} mo →{' '}
                                <span className="font-bold text-slate-900">{req.revisedTenureMonths} mo</span>
                              </div>
                              <div className="text-[10px] text-slate-400">Effective: {req.effectiveMonth}</div>
                            </div>
                          );
                        })()}

                        {isSuspension && (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-amber-700">
                              {req.suspensionMonths} Months ({req.suspensionStartMonth} to {req.suspensionEndMonth})
                            </div>
                            <div className="text-[11px] text-slate-600">
                              Resumption Tenure:{' '}
                              <span className="font-bold text-slate-900">{req.revisedTenureMonths} mo</span> (Extended)
                            </div>
                            <div className="text-[10px] text-slate-400">Payroll deduction will be skipped</div>
                          </div>
                        )}

                        {isPartial && (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-blue-700">
                              Payment: Rs. {Number(req.paymentAmount || 0).toLocaleString()} ({req.paymentMethod})
                            </div>
                            <div className="text-[11px] text-slate-600">
                              Balance: Rs. {Number(req.newOutstandingBalance || 0).toLocaleString()}
                            </div>
                            <div className="text-[10px] text-emerald-600 font-medium">
                              Tenure reduced to {req.revisedTenureMonths} mo (EMI kept at Rs.{' '}
                              {Number(req.currentInstallment || 0).toLocaleString()})
                            </div>
                          </div>
                        )}

                        {isSettlement && (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-purple-700">
                              Settlement: Rs. {Number(req.paymentAmount || 0).toLocaleString()} ({req.paymentMethod})
                            </div>
                            <div className="text-[11px] text-emerald-700 font-bold">
                              Account will be Closed (Balance: Rs. 0)
                            </div>
                            {req.paymentReference && (
                              <div className="text-[10px] text-slate-400">Ref: {req.paymentReference}</div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Reason / Notes */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="text-slate-700 truncate" title={req.reason}>
                          {req.reason}
                        </p>
                        {req.approverRemarks && (
                          <p className="text-[11px] text-slate-500 mt-0.5 italic truncate" title={req.approverRemarks}>
                            Approver: {req.approverRemarks}
                          </p>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        {req.status === 'PENDING' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                            <Clock className="w-3 h-3" />
                            Pending Direct Approval
                          </span>
                        )}
                        {req.status === 'APPROVED' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                            <CheckCircle2 className="w-3 h-3" />
                            Approved & Applied
                          </span>
                        )}
                        {req.status === 'REJECTED' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                            <XCircle className="w-3 h-3" />
                            Rejected
                          </span>
                        )}
                        {req.status === 'CLARIFICATION_REQUESTED' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800">
                            <HelpCircle className="w-3 h-3" />
                            Clarification Needed
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {req.status === 'PENDING' || req.status === 'CLARIFICATION_REQUESTED' ? (
                            <>
                              <button
                                onClick={() => handleOpenActionModal(req, 'APPROVE')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition shadow-xs"
                                title="Approve Request Directly"
                              >
                                <CheckSquare className="w-3 h-3" />
                                Approve
                              </button>
                              <button
                                onClick={() => handleOpenActionModal(req, 'REJECT')}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 transition border border-rose-200"
                                title="Reject Request"
                              >
                                <XCircle className="w-3 h-3" />
                                Reject
                              </button>
                              <button
                                onClick={() => handleOpenActionModal(req, 'REQUEST_CLARIFICATION')}
                                className="inline-flex items-center p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition"
                                title="Request Clarification"
                              >
                                <HelpCircle className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : req.status === 'APPROVED' ? (
                            <button
                              onClick={() => handleOpenReceipt(req)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                            >
                              <Printer className="w-3 h-3" />
                              Print Certificate
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Processed</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* CREATE REQUEST MODAL */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Submit Loan Adjustment or Repayment Request"
        maxWidth="3xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-5">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Request Type Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">Select Adjustment Request Type</label>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setFormType('INSTALLMENT_REVISION')}
                className={`p-3 rounded-xl border text-left transition ${
                  formType === 'INSTALLMENT_REVISION'
                    ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <TrendingDown
                  className={`w-4 h-4 mb-1.5 ${
                    formType === 'INSTALLMENT_REVISION' ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <div className="text-xs font-bold text-slate-900">Installment Revision</div>
                <div className="text-[10px] text-slate-500 mt-0.5">Revise monthly amount</div>
              </button>

              <button
                type="button"
                onClick={() => setFormType('TEMPORARY_SUSPENSION')}
                className={`p-3 rounded-xl border text-left transition ${
                  formType === 'TEMPORARY_SUSPENSION'
                    ? 'border-amber-600 bg-amber-50/60 ring-2 ring-amber-500/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <PauseCircle
                  className={`w-4 h-4 mb-1.5 ${
                    formType === 'TEMPORARY_SUSPENSION' ? 'text-amber-600' : 'text-slate-400'
                  }`}
                />
                <div className="text-xs font-bold text-slate-900">Deduction Suspension</div>
                <div className="text-[10px] text-slate-500 mt-0.5">Pause for 1-6 months</div>
              </button>

              <button
                type="button"
                onClick={() => setFormType('ADDITIONAL_PAYMENT')}
                className={`p-3 rounded-xl border text-left transition ${
                  formType === 'ADDITIONAL_PAYMENT'
                    ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <Wallet
                  className={`w-4 h-4 mb-1.5 ${
                    formType === 'ADDITIONAL_PAYMENT' ? 'text-blue-600' : 'text-slate-400'
                  }`}
                />
                <div className="text-xs font-bold text-slate-900">Partial Repayment</div>
                <div className="text-[10px] text-slate-500 mt-0.5">Lump-sum prepayment</div>
              </button>

              <button
                type="button"
                onClick={() => setFormType('FULL_SETTLEMENT')}
                className={`p-3 rounded-xl border text-left transition ${
                  formType === 'FULL_SETTLEMENT'
                    ? 'border-purple-600 bg-purple-50/60 ring-2 ring-purple-500/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <FileCheck
                  className={`w-4 h-4 mb-1.5 ${
                    formType === 'FULL_SETTLEMENT' ? 'text-purple-600' : 'text-slate-400'
                  }`}
                />
                <div className="text-xs font-bold text-slate-900">Full Settlement</div>
                <div className="text-[10px] text-slate-500 mt-0.5">Close loan balance</div>
              </button>
            </div>
          </div>

          {/* Select Active Loan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Select Employee Active Loan *</label>
              <select
                value={selectedLoanId}
                onChange={(e) => handleSelectRevisionLoan(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                required
              >
                <option value="">-- Choose active loan --</option>
                {activeLoans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.loanNumber} — {l.employeeName || l.employeeId} (Bal: Rs.{' '}
                    {Number(l.outstandingBalance || 0).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Initiated By Channel</label>
              <select
                value={initiatedBy}
                onChange={(e) => setInitiatedBy(e.target.value as any)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                <option value="HR_FINANCE">HR / Payroll Admin (On Behalf)</option>
                <option value="EMPLOYEE">Employee Self Service</option>
              </select>
            </div>
          </div>

          {/* Loan Overview Badge */}
          {selectedLoan && (
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-slate-500">Sanctioned:</span>{' '}
                <span className="font-bold text-slate-900">
                  Rs. {Number(selectedLoan.approvedAmount || 0).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Current Balance:</span>{' '}
                <span className="font-bold text-emerald-700">
                  Rs. {Number(selectedLoan.outstandingBalance || 0).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Monthly Installment:</span>{' '}
                <span className="font-bold text-slate-900">
                  Rs. {Number(selectedLoan.installmentAmount || 0).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Remaining Tenure:</span>{' '}
                <span className="font-bold text-slate-900">{selectedLoan.remainingInstallments} Months</span>
              </div>
            </div>
          )}

          {/* Fields Specific to Type */}
          {formType === 'INSTALLMENT_REVISION' && (
            <div className="p-4 bg-emerald-50/40 rounded-xl border border-emerald-100 space-y-3">
              <div className="font-bold text-xs text-emerald-900 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <TrendingDown className="w-4 h-4 text-emerald-600" />
                  Installment Revision Parameters
                </span>
                {selectedLoan && (
                  <span className="text-[11px] font-medium text-emerald-700">
                    Any exact amount allowed • Customize months or final installment
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Proposed New Monthly Installment (Rs.) *
                  </label>
                  <input
                    type="number"
                    value={proposedInstallment}
                    onChange={(e) => handleProposedMonthlyChange(e.target.value)}
                    placeholder="e.g. 16666 or 12546"
                    min="0.01"
                    step="0.01"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Remaining Months *
                  </label>
                  <input
                    type="number"
                    value={revisedMonths}
                    onChange={(e) => handleRevisedMonthsChange(e.target.value)}
                    placeholder="e.g. 2"
                    min="1"
                    max="120"
                    step="1"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Last Installment (Rs.) *
                  </label>
                  <input
                    type="number"
                    value={lastInstallment}
                    onChange={(e) => handleLastInstallmentChange(e.target.value)}
                    placeholder="e.g. 17054"
                    min="0.01"
                    step="0.01"
                    className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-mono font-semibold text-indigo-800 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                  <span className="text-[10px] text-slate-500">
                    Adjust months or final installment to absorb small remainders (e.g. 16,666 + 17,054)
                  </span>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Effective From Payroll Month *
                  </label>
                  <input
                    type="month"
                    value={effectiveMonth}
                    onChange={(e) => setEffectiveMonth(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                </div>
              </div>
              {selectedLoan && previewNewTenure > 0 && currentBalance > 0 && (
                <div className="px-3 py-2 bg-white/80 rounded-lg border border-emerald-200/70 text-[11px] text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">Schedule Breakdown:</span>
                  <span className="font-mono font-bold">
                    {previewNewTenure === 1
                      ? `1 × Rs. ${previewLastInstVal.toLocaleString()} = Rs. ${currentBalance.toLocaleString()}`
                      : `${previewNewTenure - 1} × Rs. ${previewMonthlyVal.toLocaleString()} + Last (#${previewNewTenure}) Rs. ${previewLastInstVal.toLocaleString()} = Rs. ${(
                          roundInstallmentCurrency(previewMonthlyVal * (previewNewTenure - 1) + previewLastInstVal)
                        ).toLocaleString()}`}
                  </span>
                </div>
              )}
            </div>
          )}

          {formType === 'TEMPORARY_SUSPENSION' && (
            <div className="p-4 bg-amber-50/40 rounded-xl border border-amber-100 space-y-3">
              <div className="font-bold text-xs text-amber-900 flex items-center gap-1.5">
                <PauseCircle className="w-4 h-4 text-amber-600" />
                Deduction Suspension Parameters (Tenure Auto-Extension)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Start Month *</label>
                  <input
                    type="month"
                    value={suspensionStartMonth}
                    onChange={(e) => setSuspensionStartMonth(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">End Month *</label>
                  <input
                    type="month"
                    value={suspensionEndMonth}
                    onChange={(e) => setSuspensionEndMonth(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Duration (Months) *</label>
                  <input
                    type="number"
                    value={suspensionMonths}
                    onChange={(e) => setSuspensionMonths(Number(e.target.value))}
                    min="1"
                    max="6"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                </div>
              </div>
              <p className="text-[11px] text-amber-700 font-medium">
                Decision rule applied: Loan tenure will automatically be extended by {suspensionMonths} months, and
                monthly salary deduction will be skipped during this window.
              </p>
            </div>
          )}

          {(formType === 'ADDITIONAL_PAYMENT' || formType === 'FULL_SETTLEMENT') && (
            <div className="p-4 bg-blue-50/40 rounded-xl border border-blue-100 space-y-3">
              <div className="font-bold text-xs text-blue-900 flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-blue-600" />
                {formType === 'ADDITIONAL_PAYMENT' ? 'Partial Prepayment Details' : 'Full Early Settlement Details'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {formType === 'ADDITIONAL_PAYMENT' ? 'Payment Amount (Rs.) *' : 'Settlement Pay Amount (Rs.)'}
                  </label>
                  <input
                    type="number"
                    value={formType === 'FULL_SETTLEMENT' ? currentBalance : paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    disabled={formType === 'FULL_SETTLEMENT'}
                    min="0.01"
                    step="0.01"
                    placeholder="e.g. 50000"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 disabled:bg-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Payment Method *</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer / Online</option>
                    <option value="CASH">Cash Deposit</option>
                    <option value="CHEQUE">Bank Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Payment Reference / Slip # *
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="e.g. FT-2026-98124 or Cash Receipt #"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                </div>
              </div>
              {formType === 'ADDITIONAL_PAYMENT' && (
                <p className="text-[11px] text-blue-700 font-medium">
                  Decision rule applied: Monthly installment maintained at Rs.{' '}
                  {Number(currentInst).toLocaleString()}; remaining tenure reduced from {currentTenure} to{' '}
                  {previewNewTenure} months.
                </p>
              )}
            </div>
          )}

          {/* Live Calculation Preview Banner */}
          {selectedLoan && (
            <div className="p-3.5 bg-slate-900 text-white rounded-xl shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold pb-2 border-b border-slate-800">
                <span>Adjustment Impact Preview</span>
                <span className="text-emerald-400">Verified Against Loan Policy</span>
              </div>
              <div
                className={`grid gap-2 mt-2 text-center text-xs ${
                  formType === 'INSTALLMENT_REVISION' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                }`}
              >
                <div>
                  <div className="text-[10px] text-slate-400">Post-Adj Balance</div>
                  <div className="font-bold text-emerald-400 mt-0.5">
                    Rs. {Number(previewNewBalance).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">
                    {formType === 'INSTALLMENT_REVISION' ? 'Monthly Installment' : 'New Monthly EMI'}
                  </div>
                  <div className="font-bold text-white mt-0.5">
                    Rs. {Number(previewMonthlyVal).toLocaleString()}
                  </div>
                </div>
                {formType === 'INSTALLMENT_REVISION' && (
                  <div>
                    <div className="text-[10px] text-slate-400">Last Installment</div>
                    <div className="font-bold text-sky-300 mt-0.5">
                      Rs. {Number(previewLastInstVal).toLocaleString()}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-[10px] text-slate-400">Remaining Tenure</div>
                  <div className="font-bold text-amber-400 mt-0.5">{previewNewTenure} Months</div>
                </div>
              </div>
            </div>
          )}

          {/* Justification / Reason */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason / Justification *</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              placeholder="State employee medical reasons, family financial hardship, or early bonus settlement grounds..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              required
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formSubmitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs disabled:opacity-50"
            >
              {formSubmitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </Modal>

      {/* SINGLE-STEP DIRECT APPROVAL ACTION MODAL */}
      <Modal
        isOpen={showActionModal}
        onClose={() => setShowActionModal(false)}
        title={
          actionType === 'APPROVE'
            ? 'Direct HR/Finance Approval'
            : actionType === 'REJECT'
            ? 'Reject Adjustment Request'
            : 'Request Further Clarification'
        }
        maxWidth="lg"
      >
        {selectedRequest && (
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Request:</span>
                <span className="font-bold text-slate-900">{selectedRequest.requestNumber}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Employee:</span>
                <span className="font-semibold text-slate-900">{selectedRequest.employeeName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Loan:</span>
                <span className="font-semibold text-slate-900">{selectedRequest.loanNumber}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Type:</span>
                <span className="font-bold text-emerald-700">{selectedRequest.requestType}</span>
              </div>
            </div>

            {actionType === 'APPROVE' && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Single-Step Direct Approval Confirmation
                </div>
                <p className="text-[11px] text-emerald-700">
                  Approving this request will immediately update the loan record, adjust upcoming installment schedules,
                  and record the transaction in the financial ledger and payroll cycle.
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {actionType === 'APPROVE'
                  ? 'Approver Remarks'
                  : actionType === 'REJECT'
                  ? 'Reason for Rejection *'
                  : 'Clarification Required *'}
              </label>
              <textarea
                value={actionRemarks}
                onChange={(e) => setActionRemarks(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowActionModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleActionSubmit}
                disabled={actionSubmitting}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xs ${
                  actionType === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : actionType === 'REJECT'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-purple-600 hover:bg-purple-700'
                }`}
              >
                {actionSubmitting
                  ? 'Processing...'
                  : actionType === 'APPROVE'
                  ? 'Confirm Approval'
                  : actionType === 'REJECT'
                  ? 'Confirm Rejection'
                  : 'Send Clarification Request'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* OFFICIAL ADJUSTMENT RECEIPT & SETTLEMENT CERTIFICATE MODAL */}
      <Modal
        isOpen={showReceiptModal}
        onClose={() => setShowReceiptModal(false)}
        title="Official Loan Adjustment / Settlement Certificate"
        maxWidth="3xl"
      >
        {receiptData && (
          <div className="space-y-4">
            {/* Printable Paper Canvas */}
            <div id="loan-receipt-print" className="p-6 bg-white border border-slate-300 rounded-xl space-y-5 text-xs">
              {/* Header */}
              <div className="flex items-start justify-between pb-4 border-b-2 border-slate-800">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                    {(selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization').toUpperCase()}
                  </h2>
                  <p className="text-[11px] text-slate-500">Corporate HR & Finance Directorate</p>
                  <p className="text-[10px] text-slate-400">{selectedCompany?.address || 'Corporate Headquarters'}</p>
                </div>
                <div className="text-right">
                  <div className="px-2.5 py-1 bg-slate-900 text-white font-mono font-bold text-xs rounded">
                    {receiptData.requestNumber}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    Date: {formatDate(receiptData.createdAt)}
                  </div>
                </div>
              </div>

              {/* Title */}
              <div className="text-center py-1 bg-slate-100 rounded font-bold text-slate-800 text-xs tracking-wider uppercase">
                {receiptData.requestType === 'FULL_SETTLEMENT'
                  ? 'LOAN CLEARANCE & FULL SETTLEMENT CERTIFICATE'
                  : receiptData.requestType === 'ADDITIONAL_PAYMENT'
                  ? 'LOAN PREPAYMENT & TENURE REVISION ACKNOWLEDGEMENT'
                  : receiptData.requestType === 'TEMPORARY_SUSPENSION'
                  ? 'LOAN REPAYMENT TEMPORARY SUSPENSION ORDER'
                  : 'LOAN INSTALLMENT REVISION APPROVAL'}
              </div>

              {/* Employee & Loan Details Table */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">Employee Name:</span>{' '}
                    <span className="font-bold text-slate-900">{receiptData.employeeName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Employee ID:</span>{' '}
                    <span className="font-semibold text-slate-800">{receiptData.employeeCode}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Department:</span>{' '}
                    <span className="text-slate-800">{receiptData.departmentName || '—'}</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">Loan Reference:</span>{' '}
                    <span className="font-bold text-slate-900">{receiptData.loanNumber}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Sanctioned Amount:</span>{' '}
                    <span className="font-semibold text-slate-800">
                      Rs. {Number(receiptData.loanApprovedAmount || 0).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Status:</span>{' '}
                    <span className="font-bold text-emerald-700">APPROVED & POSTED</span>
                  </div>
                </div>
              </div>

              {/* Adjustment Breakdown Table */}
              <table className="w-full text-left border border-slate-200 text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-700">
                    <th className="p-2">Financial Parameter</th>
                    <th className="p-2">Previous Status</th>
                    <th className="p-2">Revised / Executed Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="p-2 font-medium">Outstanding Balance</td>
                    <td className="p-2">Rs. {Number(receiptData.currentOutstandingBalance || 0).toLocaleString()}</td>
                    <td className="p-2 font-bold text-emerald-700">
                      Rs. {Number(receiptData.newOutstandingBalance || 0).toLocaleString()}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 font-medium">Monthly Installment</td>
                    <td className="p-2">Rs. {Number(receiptData.currentInstallment || 0).toLocaleString()}</td>
                    <td className="p-2 font-bold text-slate-900">
                      Rs.{' '}
                      {Number(
                        receiptData.proposedInstallment || receiptData.currentInstallment || 0
                      ).toLocaleString()}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 font-medium">Remaining Tenure</td>
                    <td className="p-2">{receiptData.currentTenureMonths} Months</td>
                    <td className="p-2 font-bold text-amber-700">{receiptData.revisedTenureMonths} Months</td>
                  </tr>
                  {receiptData.paymentAmount && (
                    <tr>
                      <td className="p-2 font-medium">Payment Received</td>
                      <td className="p-2">—</td>
                      <td className="p-2 font-bold text-blue-700">
                        Rs. {Number(receiptData.paymentAmount).toLocaleString()} ({receiptData.paymentMethod} / Ref:{' '}
                        {receiptData.paymentReference || 'N/A'})
                      </td>
                    </tr>
                  )}
                  {receiptData.suspensionMonths && (
                    <tr>
                      <td className="p-2 font-medium">Suspended Window</td>
                      <td className="p-2">—</td>
                      <td className="p-2 font-bold text-amber-700">
                        {receiptData.suspensionMonths} Months ({receiptData.suspensionStartMonth} to{' '}
                        {receiptData.suspensionEndMonth})
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* Justification & Remarks */}
              <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-1">
                <div className="font-bold text-[11px] text-slate-700">Applicant Justification:</div>
                <p className="text-slate-600">{receiptData.reason}</p>
                {receiptData.approverRemarks && (
                  <>
                    <div className="font-bold text-[11px] text-slate-700 mt-2">Authority Remarks:</div>
                    <p className="text-slate-600">{receiptData.approverRemarks}</p>
                  </>
                )}
              </div>

              {/* Official Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-8">
                <div className="text-center border-t border-slate-400 pt-1.5">
                  <div className="font-bold text-slate-800">{receiptData.employeeName}</div>
                  <div className="text-[10px] text-slate-500">Employee Signature & Acknowledgement</div>
                </div>
                <div className="text-center border-t border-slate-400 pt-1.5">
                  <div className="font-bold text-slate-800">{receiptData.approverName || 'Head of HR / Finance'}</div>
                  <div className="text-[10px] text-slate-500">Authorized Signatory & Official Seal</div>
                </div>
              </div>
            </div>

            {/* Print & Close Actions */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Certificate
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
