import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Search,
  Filter,
  Plus,
  ArrowRightCircle,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  History,
  RotateCcw,
  Building2,
  Users,
  Eye,
  FileCheck,
  ShieldCheck,
  Download,
  Info,
  DollarSign,
  TrendingDown,
  ChevronRight,
  X,
  FileText,
  BadgeAlert,
  Pencil,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import {
  LoanFiscalYearOpeningBalance,
  LoanLedgerSummary,
  LoanType,
} from '../../types/loan.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import {
  derivePlanFromMonthlyInstallment,
  derivePlanFromRemainingMonths,
  derivePlanFromLastInstallment,
  validateInstallmentScheduleInputs,
  roundInstallmentCurrency,
} from '../../utils/loanInstallmentPlan.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface FiscalYearOption {
  id: string;
  fiscalYearCode: string;
  fiscalYearName: string;
  startDate: string;
  endDate: string;
  status: string;
  isCurrent: boolean;
}

interface EmployeeOption {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string | null;
  departmentName?: string;
}

interface ActiveLoanOption {
  id: string;
  loanNumber: string;
  employeeId: string;
  loanTypeName: string;
  approvedAmount: string;
  totalRecovered: string;
  outstandingBalance: string;
  installmentAmount: string;
  disbursementDate: string;
}

export const LoanOpeningBalancesView: React.FC = () => {
  const { authFetch, dbUser } = useAuth();
  const { selectedCompany } = useCompany();

  // Data states
  const [records, setRecords] = useState<LoanFiscalYearOpeningBalance[]>([]);
  const [fiscalYears, setFiscalYears] = useState<FiscalYearOption[]>([]);
  const [loanTypes, setLoanTypes] = useState<LoanType[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [activeLoans, setActiveLoans] = useState<ActiveLoanOption[]>([]);

  // Filtering states
  const [selectedFiscalYearId, setSelectedFiscalYearId] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [showCarryForwardModal, setShowCarryForwardModal] = useState<boolean>(false);
  const [showLedgerModal, setShowLedgerModal] = useState<boolean>(false);
  const [selectedLedgerLoanId, setSelectedLedgerLoanId] = useState<string | null>(null);
  const [ledgerData, setLedgerData] = useState<LoanLedgerSummary | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState<boolean>(false);

  // Notification Toast
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 6000);
  };

  // Create Form State
  const [isHistoricalLoan, setIsHistoricalLoan] = useState<boolean>(false);
  const [formEmployeeId, setFormEmployeeId] = useState<string>('');
  const [formExistingLoanId, setFormExistingLoanId] = useState<string>('');
  const [formLoanTypeId, setFormLoanTypeId] = useState<string>('');
  const [formOriginalAmount, setFormOriginalAmount] = useState<string>('300000');
  const [formOriginalDate, setFormOriginalDate] = useState<string>('2025-01-15');
  const [formOriginalRef, setFormOriginalRef] = useState<string>('CHQ-981244');
  const [formPrevFiscalYearId, setFormPrevFiscalYearId] = useState<string>('');
  const [formPrevRecoveries, setFormPrevRecoveries] = useState<string>('240000');
  const [formOpeningBalance, setFormOpeningBalance] = useState<string>('60000');
  const [formTargetFiscalYearId, setFormTargetFiscalYearId] = useState<string>('');
  const [formOpeningDate, setFormOpeningDate] = useState<string>('2026-07-01');
  const [formMonthlyInstallment, setFormMonthlyInstallment] = useState<string>('10000');
  const [formRemainingInstallments, setFormRemainingInstallments] = useState<string>('6');
  const [formLastInstallment, setFormLastInstallment] = useState<string>('10000');
  const [formRemarks, setFormRemarks] = useState<string>('Verified opening balance carried forward into new fiscal year');
  const [formSupportingDoc, setFormSupportingDoc] = useState<string>('');
  const [formIsVerified, setFormIsVerified] = useState<boolean>(false);
  const [formDiscrepancyNote, setFormDiscrepancyNote] = useState<string>('');
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [editingLoanNumber, setEditingLoanNumber] = useState<string>('');
  const [isRemainingManual, setIsRemainingManual] = useState<boolean>(false);
  const [submittingForm, setSubmittingForm] = useState<boolean>(false);

  // Carry Forward Modal State
  const [cfSourceFYId, setCfSourceFYId] = useState<string>('');
  const [cfTargetFYId, setCfTargetFYId] = useState<string>('');
  const [cfOpeningDate, setCfOpeningDate] = useState<string>('2026-07-01');
  const [submittingCarryForward, setSubmittingCarryForward] = useState<boolean>(false);

  // Load Fiscal Years
  const fetchFiscalYears = async () => {
    if (!selectedCompany) return;
    try {
      const res = await authFetch(`/api/loans/fiscal-years?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data: FiscalYearOption[] = await res.json();
        setFiscalYears(data);
        const currentFY = data.find((f) => f.isCurrent) || data[0];
        if (currentFY) {
          setFormTargetFiscalYearId((prev) => (prev && data.some((f) => f.id === prev) ? prev : currentFY.id));
          setCfTargetFYId((prev) => (prev && data.some((f) => f.id === prev) ? prev : currentFY.id));
        }
      }
    } catch (e) {
      console.error('Error fetching fiscal years:', e);
    }
  };

  // Load Loan Types
  const fetchLoanTypes = async () => {
    if (!selectedCompany) return;
    try {
      const res = await authFetch(`/api/loans/types?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setLoanTypes(data);
        if (data.length > 0) {
          setFormLoanTypeId((prev) => (prev && data.some((lt: any) => lt.id === prev) ? prev : data[0].id));
        }
      }
    } catch (e) {
      console.error('Error fetching loan types:', e);
    }
  };

  // Load Employees
  const fetchEmployees = async () => {
    if (!selectedCompany) return;
    try {
      const res = await authFetch(`/api/employees?companyId=${selectedCompany.id}&activeOnly=true`);
      if (res.ok) {
        const data = await res.json();
        const rawList = Array.isArray(data) ? data : data.employees || data.data || [];
        const list = rawList.filter((e: any) => !isEmployeeProfileLocked(e));
        setEmployees(list);
        if (list.length > 0) {
          setFormEmployeeId((prev) => (prev && list.some((e: any) => e.id === prev) ? prev : list[0].id));
        }
      }
    } catch (e) {
      console.error('Error fetching employees:', e);
    }
  };

  // Load Active Loans for dropdown
  const fetchActiveLoans = async () => {
    if (!selectedCompany) return;
    try {
      const res = await authFetch(`/api/loans/active-running?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setActiveLoans(data);
      }
    } catch (e) {
      console.error('Error fetching active loans:', e);
    }
  };

  // Load Opening Balance Records
  const fetchOpeningBalances = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      let url = `/api/loans/opening-balances?companyId=${selectedCompany.id}`;
      if (selectedFiscalYearId !== 'ALL') {
        url += `&fiscalYearId=${selectedFiscalYearId}`;
      }
      if (selectedStatus !== 'ALL') {
        url += `&status=${selectedStatus}`;
      }
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setRecords(data);
      }
    } catch (e) {
      console.error('Error fetching loan opening balances:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedCompany) {
      fetchFiscalYears();
      fetchLoanTypes();
      fetchEmployees();
      fetchActiveLoans();
      fetchOpeningBalances();
    }
  }, [selectedCompany, selectedFiscalYearId, selectedStatus]);

  // Auto-calculate remaining months & last installment whenever Opening Balance or Monthly Installment changes cleanly
  const syncAutoRemainingMonths = (balanceStr: string, monthlyStr: string, force = false) => {
    const bal = parseFloat(balanceStr || '0') || 0;
    const mo = parseFloat(monthlyStr || '0') || 0;
    if (bal <= 0) {
      if (!isRemainingManual || force) setFormRemainingInstallments('0');
      setFormLastInstallment('0');
    } else if (mo > 0) {
      const plan = derivePlanFromMonthlyInstallment(bal, mo);
      if (!isRemainingManual || force) {
        setFormRemainingInstallments(String(plan.remainingMonths));
        setFormLastInstallment(String(plan.lastInstallment));
      } else {
        const rem = Math.max(1, parseInt(formRemainingInstallments || '1', 10) || 1);
        const remPlan = derivePlanFromRemainingMonths(bal, mo, rem);
        setFormLastInstallment(String(remPlan.lastInstallment));
      }
    }
  };

  // When selecting an existing loan in form, auto-fill values
  const handleExistingLoanChange = (loanId: string) => {
    setFormExistingLoanId(loanId);
    if (!loanId) return;
    const l = activeLoans.find((x) => x.id === loanId);
    if (l) {
      setFormEmployeeId(l.employeeId);
      setFormOriginalAmount(String(parseFloat(l.approvedAmount || '0')));
      setFormPrevRecoveries(String(parseFloat(l.totalRecovered || '0')));
      const balStr = String(parseFloat(l.outstandingBalance || '0'));
      const instStr = String(parseFloat(l.installmentAmount || '0'));
      setFormOpeningBalance(balStr);
      setFormMonthlyInstallment(instStr);
      setIsRemainingManual(false);
      syncAutoRemainingMonths(balStr, instStr, true);
      if (l.disbursementDate) setFormOriginalDate(l.disbursementDate);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingRecordId(null);
    setEditingLoanNumber('');
    setIsRemainingManual(false);
    setFormExistingLoanId('');
    setFormIsVerified(false);
    setFormDiscrepancyNote('');
    if (!formTargetFiscalYearId && fiscalYears.length > 0) {
      const currentFY = fiscalYears.find((f) => f.isCurrent) || fiscalYears[0];
      setFormTargetFiscalYearId(currentFY.id);
    }
    if (!formEmployeeId && employees.length > 0) {
      setFormEmployeeId(employees[0].id);
    }
    if (!formLoanTypeId && loanTypes.length > 0) {
      setFormLoanTypeId(loanTypes[0].id);
    }
    syncAutoRemainingMonths(formOpeningBalance, formMonthlyInstallment, true);
    setShowCreateModal(true);
  };

  const handleOpenEditModal = (r: LoanFiscalYearOpeningBalance) => {
    setEditingRecordId(r.id);
    setEditingLoanNumber(r.loanNumber || '');
    setIsHistoricalLoan(r.entryType === 'HISTORICAL_REGISTRATION');
    setFormEmployeeId(r.employeeId);
    setFormExistingLoanId(r.loanId);
    setFormOriginalAmount(String(parseFloat(String(r.originalLoanAmount || '0'))));
    setFormOriginalDate(r.originalLoanDate || '2025-01-15');
    setFormOriginalRef(r.originalDisbursementReference || '');
    setFormPrevRecoveries(String(parseFloat(String(r.totalRecoveredPrior || '0'))));
    const balStr = String(parseFloat(String(r.openingOutstandingBalance || '0')));
    const instStr = String(parseFloat(String(r.monthlyInstallment || '0')));
    const remNum = Math.max(0, Number(r.remainingInstallments ?? 0));
    setFormOpeningBalance(balStr);
    setFormTargetFiscalYearId(r.fiscalYearId);
    setFormOpeningDate(r.openingBalanceDate || '2026-07-01');
    setFormMonthlyInstallment(instStr);
    setFormRemainingInstallments(String(remNum));
    const initPlan =
      parseFloat(balStr) > 0 && remNum > 0
        ? derivePlanFromRemainingMonths(parseFloat(balStr), parseFloat(instStr), remNum)
        : derivePlanFromMonthlyInstallment(parseFloat(balStr), parseFloat(instStr));
    setFormLastInstallment(String(initPlan.lastInstallment));
    setIsRemainingManual(false);
    setFormRemarks(r.remarks || '');
    setFormIsVerified(Boolean(r.isVerified));
    setFormDiscrepancyNote(r.discrepancyNote || '');
    setShowCreateModal(true);
  };

  // Real-time calculation check & schedule plan preview
  const origVal = parseFloat(formOriginalAmount || '0') || 0;
  const prevRecVal = parseFloat(formPrevRecoveries || '0') || 0;
  const enteredOpeningVal = parseFloat(formOpeningBalance || '0') || 0;
  const expectedOpeningVal = Math.round((origVal - prevRecVal) * 100) / 100;
  const hasMathMismatch = Math.abs(expectedOpeningVal - enteredOpeningVal) > 0.01;

  const monthlyInstVal = Math.max(0, parseFloat(formMonthlyInstallment || '0') || 0);
  const enteredRemMonths = Math.max(0, parseInt(formRemainingInstallments || '0', 10) || 0);
  const effectiveMonthsNeeded =
    enteredOpeningVal <= 0.005
      ? 0
      : enteredRemMonths > 0
      ? enteredRemMonths
      : monthlyInstVal > 0
      ? Math.max(1, Math.ceil((enteredOpeningVal - 0.005) / monthlyInstVal))
      : 12;
  const previewLastInstallmentVal =
    enteredOpeningVal <= 0.005 || effectiveMonthsNeeded <= 0
      ? 0
      : effectiveMonthsNeeded === 1
      ? roundInstallmentCurrency(enteredOpeningVal)
      : roundInstallmentCurrency(
          formLastInstallment !== ''
            ? parseFloat(formLastInstallment || '0')
            : Math.max(0, enteredOpeningVal - monthlyInstVal * (effectiveMonthsNeeded - 1))
        );
  const regularMonthsCount = Math.max(0, effectiveMonthsNeeded - 1);

  // Handle Create or Edit Opening Balance
  const handleSubmitOpeningBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;

    const targetEmpId = formEmployeeId || employees[0]?.id;
    if (!targetEmpId) {
      showToast('Please select an employee', 'error');
      return;
    }

    const targetFYId = formTargetFiscalYearId || fiscalYears.find((f) => f.isCurrent)?.id || fiscalYears[0]?.id;
    if (!targetFYId) {
      showToast('Please select the Target Fiscal Year', 'error');
      return;
    }

    const targetLoanTypeId = isHistoricalLoan ? (formLoanTypeId || loanTypes[0]?.id) : undefined;
    if (!editingRecordId && isHistoricalLoan && !targetLoanTypeId) {
      showToast('Please select a Loan Type for the historical loan', 'error');
      return;
    }

    if (hasMathMismatch && (!formIsVerified || !formDiscrepancyNote.trim())) {
      showToast(
        `Mathematical inconsistency: Original Loan (${origVal.toLocaleString()}) − Recoveries (${prevRecVal.toLocaleString()}) = ${expectedOpeningVal.toLocaleString()}, but entered is ${enteredOpeningVal.toLocaleString()}. Please provide discrepancy authorization notes.`,
        'error'
      );
      return;
    }

    let effectiveRemToSubmit = enteredRemMonths > 0 ? enteredRemMonths : effectiveMonthsNeeded;
    let effectiveMonthlyToSubmit = monthlyInstVal;
    let effectiveLastToSubmit: number | undefined = undefined;

    if (enteredOpeningVal > 0.005 && effectiveRemToSubmit > 0) {
      const check = validateInstallmentScheduleInputs({
        balance: enteredOpeningVal,
        monthlyInstallment: monthlyInstVal,
        remainingMonths: effectiveRemToSubmit,
        lastInstallment: formLastInstallment || null,
      });
      if (!check.ok) {
        showToast(check.error, 'error');
        return;
      }
      effectiveMonthlyToSubmit = check.effectiveMonthly;
      effectiveRemToSubmit = check.effectiveMonths;
      effectiveLastToSubmit = check.effectiveLast;
    }

    try {
      setSubmittingForm(true);

      const payload = {
        companyId: selectedCompany.id,
        employeeId: targetEmpId,
        existingLoanId: !editingRecordId && !isHistoricalLoan && formExistingLoanId ? formExistingLoanId : undefined,
        loanTypeId: targetLoanTypeId,
        originalLoanAmount: origVal,
        originalLoanDate: formOriginalDate,
        originalDisbursementReference: formOriginalRef,
        previousFiscalYearId: formPrevFiscalYearId || undefined,
        totalRecoveredPrior: prevRecVal,
        openingOutstandingBalance: enteredOpeningVal,
        fiscalYearId: targetFYId,
        openingBalanceDate: formOpeningDate,
        monthlyInstallment: effectiveMonthlyToSubmit,
        remainingInstallments: effectiveRemToSubmit,
        lastInstallmentAmount: effectiveLastToSubmit,
        remarks: formRemarks,
        supportingDocumentUrl: formSupportingDoc || undefined,
        isVerified: formIsVerified,
        discrepancyNote: hasMathMismatch ? formDiscrepancyNote : undefined,
      };

      const res = await authFetch(
        editingRecordId ? `/api/loans/opening-balances/${editingRecordId}` : '/api/loans/opening-balances',
        {
          method: editingRecordId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const err = await res.json();
        showToast(err.error || 'Failed to save opening balance', 'error');
        return;
      }

      showToast(
        editingRecordId
          ? 'Opening balance updated and repayment schedules reconciled!'
          : 'Loan Opening Balance successfully registered!',
        'success'
      );
      setShowCreateModal(false);
      setEditingRecordId(null);
      fetchOpeningBalances();
      fetchActiveLoans();
    } catch (e: any) {
      showToast(e.message || 'Error saving opening balance', 'error');
    } finally {
      setSubmittingForm(false);
    }
  };

  // Handle Carry-Forward
  const handleExecuteCarryForward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !cfTargetFYId) {
      showToast('Target fiscal year is required', 'error');
      return;
    }

    try {
      setSubmittingCarryForward(true);
      const res = await authFetch('/api/loans/carry-forward', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          sourceFiscalYearId: cfSourceFYId || undefined,
          targetFiscalYearId: cfTargetFYId,
          openingBalanceDate: cfOpeningDate,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        showToast(err.error || 'Carry-forward failed', 'error');
        return;
      }

      const result = await res.json();
      showToast(
        `Carry-forward complete: ${result.carriedForwardCount} loans rolled forward into ${result.targetFiscalYearCode}. Original loan amounts maintained.`,
        'success'
      );
      setShowCarryForwardModal(false);
      fetchOpeningBalances();
    } catch (e: any) {
      showToast(e.message || 'Error running carry-forward', 'error');
    } finally {
      setSubmittingCarryForward(false);
    }
  };

  // Open Lifetime Ledger
  const handleOpenLedger = async (loanId: string) => {
    setSelectedLedgerLoanId(loanId);
    setShowLedgerModal(true);
    try {
      setLedgerLoading(true);
      const res = await authFetch(`/api/loans/ledger/${loanId}`);
      if (res.ok) {
        const data = await res.json();
        setLedgerData(data);
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to load ledger', 'error');
      }
    } catch (e: any) {
      showToast(e.message || 'Error loading ledger', 'error');
    } finally {
      setLedgerLoading(false);
    }
  };

  // Approve Record
  const handleApproveRecord = async (id: string) => {
    try {
      const res = await authFetch(`/api/loans/opening-balances/${id}/approve`, {
        method: 'POST',
      });
      if (res.ok) {
        showToast('Opening balance position approved and activated', 'success');
        fetchOpeningBalances();
      } else {
        const err = await res.json();
        showToast(err.error || 'Approval failed', 'error');
      }
    } catch (e: any) {
      showToast(e.message || 'Approval error', 'error');
    }
  };

  // Filtered Records
  const filteredRecords = records.filter((r) => {
    if (!searchTerm.trim()) return true;
    const s = searchTerm.toLowerCase();
    return (
      r.employeeName?.toLowerCase().includes(s) ||
      r.employeeCode?.toLowerCase().includes(s) ||
      r.loanNumber?.toLowerCase().includes(s) ||
      r.loanTypeName?.toLowerCase().includes(s) ||
      r.departmentName?.toLowerCase().includes(s)
    );
  });

  // KPI Calculations
  const totalOriginalPreserved = records.reduce(
    (acc, r) => acc + (parseFloat(String(r.originalLoanAmount || '0')) || 0),
    0
  );
  const totalRecoveredPrior = records.reduce(
    (acc, r) => acc + (parseFloat(String(r.totalRecoveredPrior || '0')) || 0),
    0
  );
  const totalOpeningCarried = records.reduce(
    (acc, r) => acc + (parseFloat(String(r.openingOutstandingBalance || '0')) || 0),
    0
  );
  const totalCurrentFyRecoveries = records.reduce(
    (acc, r) => acc + (parseFloat(String(r.currentFyRecovered || '0')) || 0),
    0
  );
  const totalNetOutstanding = records.reduce(
    (acc, r) => acc + (parseFloat(String(r.closingOutstandingBalance || '0')) || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${
            toast.type === 'success'
              ? 'bg-emerald-900 text-emerald-100 border border-emerald-700'
              : toast.type === 'error'
              ? 'bg-red-900 text-red-100 border border-red-700'
              : 'bg-slate-900 text-slate-100 border border-slate-700'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : toast.type === 'error' ? (
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          ) : (
            <Info className="w-5 h-5 text-blue-400 shrink-0" />
          )}
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="ml-2 hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Banner / Accounting Principle Explanation */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-emerald-800/60 relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Strict Accounting Principle Enforced</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">
              Loan Opening Balance & Fiscal Year Carry-Forward
            </h2>
            <p className="text-sm text-emerald-100/80 leading-relaxed">
              When transitioning into a new fiscal year or onboarding running loans into HRMS,
              the opening outstanding balance is established while{' '}
              <strong className="text-emerald-300 font-semibold underline">
                permanently preserving the original loan amount
              </strong>
              . Future monthly salary deductions reduce this opening position without altering the lifetime loan contract.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Enter Opening Position</span>
            </button>

            <button
              onClick={() => setShowCarryForwardModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition border border-white/20"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Automate FY Carry-Forward</span>
            </button>
          </div>
        </div>

        {/* Live Accounting Principle Reference Strip */}
        <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-emerald-300/70 block uppercase tracking-wider text-[10px]">
              1. Original Loan Principal
            </span>
            <span className="font-semibold text-white">Maintained Forever (e.g. Rs. 300,000)</span>
          </div>
          <div>
            <span className="text-emerald-300/70 block uppercase tracking-wider text-[10px]">
              2. Pre-Go-Live Recoveries
            </span>
            <span className="font-semibold text-white">Verified Historical Total (e.g. Rs. 240,000)</span>
          </div>
          <div>
            <span className="text-emerald-300/70 block uppercase tracking-wider text-[10px]">
              3. Day 1 Opening Balance
            </span>
            <span className="font-semibold text-emerald-300">Net Carried Forward (e.g. Rs. 60,000)</span>
          </div>
          <div>
            <span className="text-emerald-300/70 block uppercase tracking-wider text-[10px]">
              4. Complete Loan History
            </span>
            <span className="font-semibold text-white">Full Cross-Year Traceability</span>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Original Principal Preserved</span>
            <Building2 className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-xl font-bold text-slate-900">
            Rs. {totalOriginalPreserved.toLocaleString()}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Across all running loan contracts</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Historical Pre-Opening Recoveries</span>
            <History className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-xl font-bold text-slate-900">
            Rs. {totalRecoveredPrior.toLocaleString()}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Recovered prior to fiscal year start</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Opening Carried Forward</span>
            <ArrowRightCircle className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-700">
            Rs. {totalOpeningCarried.toLocaleString()}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Day 1 fiscal year starting balance</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Current FY Recoveries</span>
            <RotateCcw className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-slate-900">
            Rs. {totalCurrentFyRecoveries.toLocaleString()}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Processed in payroll cycles</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Current Net Outstanding</span>
            <TrendingDown className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-slate-900">
            Rs. {totalNetOutstanding.toLocaleString()}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Remaining exposure to recover</p>
        </div>
      </div>

      {/* Filter and Control Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search employee, loan ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          {/* Fiscal Year Filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <Calendar className="w-4 h-4 text-slate-400" />
            <select
              value={selectedFiscalYearId}
              onChange={(e) => setSelectedFiscalYearId(e.target.value)}
              className="py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-medium text-slate-700"
            >
              <option value="ALL">All Fiscal Years</option>
              {fiscalYears.map((fy) => (
                <option key={fy.id} value={fy.id}>
                  {fy.fiscalYearCode} ({fy.fiscalYearName}) {fy.isCurrent ? '• Active' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-medium text-slate-700"
            >
              <option value="ALL">All Statuses</option>
              <option value="APPROVED">Approved & Active</option>
              <option value="PENDING">Pending Verification</option>
              <option value="CARRIED_FORWARD">Carried Forward</option>
              <option value="SETTLED">Settled</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500">
          Showing <strong className="text-slate-800">{filteredRecords.length}</strong> opening positions
        </div>
      </div>

      {/* Main Records Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3.5 px-4">Employee</th>
                <th className="py-3.5 px-4">Loan Contract</th>
                <th className="py-3.5 px-4 text-right">Original Loan (Preserved)</th>
                <th className="py-3.5 px-4 text-right">Pre-Go-Live Recoveries</th>
                <th className="py-3.5 px-4 text-right">Opening Outstanding</th>
                <th className="py-3.5 px-4 text-right">New FY Recoveries</th>
                <th className="py-3.5 px-4 text-right">Current Outstanding</th>
                <th className="py-3.5 px-4 text-center">Monthly / Left</th>
                <th className="py-3.5 px-4">Fiscal Year & Type</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-4 text-right">Ledger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                      <span>Loading fiscal year loan opening records...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <p className="font-medium text-slate-600">No loan opening balance records found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Use "Enter Opening Position" or the central Bulk Data Importer to register opening balances.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => {
                  const origAmt = parseFloat(String(r.originalLoanAmount || '0'));
                  const prevRec = parseFloat(String(r.totalRecoveredPrior || '0'));
                  const openBal = parseFloat(String(r.openingOutstandingBalance || '0'));
                  const curRec = parseFloat(String(r.currentFyRecovered || '0'));
                  const curOut = parseFloat(String(r.closingOutstandingBalance || '0'));
                  const monthly = parseFloat(String(r.monthlyInstallment || '0'));

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Employee */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{r.employeeName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {r.employeeCode} {r.departmentName ? `• ${r.departmentName}` : ''}
                        </div>
                      </td>

                      {/* Loan Reference */}
                      <td className="py-3 px-4">
                        <div className="font-mono font-medium text-indigo-700">{r.loanNumber}</div>
                        <div className="text-[11px] text-slate-500">{r.loanTypeName}</div>
                        {r.originalLoanDate && (
                          <div className="text-[10px] text-slate-400">Granted: {r.originalLoanDate}</div>
                        )}
                      </td>

                      {/* Original Amount (Preserved) */}
                      <td className="py-3 px-4 text-right font-bold text-slate-900 font-mono">
                        Rs. {origAmt.toLocaleString()}
                        <div className="text-[10px] text-emerald-600 font-normal">Original Preserved</div>
                      </td>

                      {/* Pre-Opening Recoveries */}
                      <td className="py-3 px-4 text-right font-medium text-slate-600 font-mono">
                        Rs. {prevRec.toLocaleString()}
                      </td>

                      {/* Opening Outstanding */}
                      <td className="py-3 px-4 text-right font-bold text-emerald-700 font-mono">
                        Rs. {openBal.toLocaleString()}
                        <div className="text-[10px] text-slate-400 font-normal">as of {r.openingBalanceDate}</div>
                      </td>

                      {/* Current FY Recoveries */}
                      <td className="py-3 px-4 text-right font-medium text-amber-700 font-mono">
                        Rs. {curRec.toLocaleString()}
                      </td>

                      {/* Current Outstanding */}
                      <td className="py-3 px-4 text-right font-bold text-indigo-900 font-mono">
                        Rs. {curOut.toLocaleString()}
                      </td>

                      {/* Monthly Installment & Remaining */}
                      <td className="py-3 px-4 text-center">
                        <div className="font-semibold text-slate-800 font-mono">
                          Rs. {monthly.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {r.remainingInstallments} mo remaining
                        </div>
                      </td>

                      {/* Fiscal Year & Entry Type */}
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{r.fiscalYearCode}</div>
                        <div className="text-[10px] text-slate-500">
                          {formatStatusLabel(r.entryType)}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 text-center">
                        {r.status === 'APPROVED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                            <CheckCircle2 className="w-3 h-3" />
                            Approved
                          </span>
                        ) : (
                          <button
                            onClick={() => handleApproveRecord(r.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 hover:bg-amber-200 transition"
                          >
                            <BadgeAlert className="w-3 h-3" />
                            Verify & Approve
                          </button>
                        )}
                      </td>

                      {/* Lifetime Ledger & Edit Action */}
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleOpenEditModal(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition"
                            title="Edit opening balance and reconcile repayment schedule"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            onClick={() => handleOpenLedger(r.loanId)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition"
                            title="View complete lifetime loan ledger"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Ledger</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE / EDIT OPENING BALANCE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 shadow-2xl space-y-3.5 my-4 border border-slate-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg">
                  <ArrowRightCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingRecordId
                      ? `Edit Loan Opening Balance (${editingLoanNumber})`
                      : 'Register Loan Opening Balance / Position'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {editingRecordId
                      ? 'Updates historical loan position and automatically reconciles remaining repayment schedules.'
                      : 'Establishes running loan opening position for the new fiscal year while preserving original amounts.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingRecordId(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitOpeningBalance} className="space-y-3 text-xs">
              {/* Historical Loan Toggle (only shown when registering new) */}
              {!editingRecordId && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-800 block">
                      Loan Registration Source Mode
                    </span>
                    <span className="text-slate-500 text-[11px]">
                      {isHistoricalLoan
                        ? 'Pre-HRMS Historical Loan (Will generate new authoritative loan record with verified opening balance)'
                        : 'Link to Existing Running Loan already in HRMS'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsHistoricalLoan(false);
                        setFormExistingLoanId('');
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                        !isHistoricalLoan ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      Existing Loan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsHistoricalLoan(true);
                        setFormExistingLoanId('');
                        setIsRemainingManual(false);
                        syncAutoRemainingMonths(formOpeningBalance, formMonthlyInstallment, true);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                        isHistoricalLoan ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      Pre-HRMS Historical
                    </button>
                  </div>
                </div>
              )}

              {/* Employee & Loan Selection */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Employee <span className="text-red-500">*</span>
                  </label>
                  <EmployeeSearchSelect
                    employees={employees}
                    value={formEmployeeId}
                    onChange={(val) => setFormEmployeeId(val)}
                    placeholder="Search employee by ID or name..."
                    size="sm"
                    disabled={Boolean(editingRecordId)}
                    required
                  />
                </div>

                {editingRecordId ? (
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Loan Reference
                    </label>
                    <input
                      type="text"
                      value={editingLoanNumber}
                      disabled
                      className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-700"
                    />
                  </div>
                ) : !isHistoricalLoan ? (
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Existing Running Loan <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={formExistingLoanId}
                      onChange={(e) => handleExistingLoanChange(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    >
                      <option value="">-- Select Existing Loan --</option>
                      {activeLoans.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.loanNumber} - {l.loanTypeName} (Out: Rs.{parseFloat(l.outstandingBalance).toLocaleString()})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Loan Type <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={formLoanTypeId}
                      onChange={(e) => setFormLoanTypeId(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    >
                      {loanTypes.map((lt) => (
                        <option key={lt.id} value={lt.id}>
                          {lt.typeName} ({lt.typeCode})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Original Loan Details */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Original Loan Amount (PKR) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={formOriginalAmount}
                    onChange={(e) => setFormOriginalAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                  />
                  <span className="text-[10px] text-slate-400">Total originally granted</span>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Original Loan Date
                  </label>
                  <input
                    type="date"
                    value={formOriginalDate}
                    onChange={(e) => setFormOriginalDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Original Disbursement Ref
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Cheque / Voucher Ref"
                    value={formOriginalRef}
                    onChange={(e) => setFormOriginalRef(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              {/* Historical Recoveries & Opening Position */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 bg-emerald-50/50 rounded-xl border border-emerald-200/80">
                <div>
                  <label className="block text-emerald-950 font-semibold mb-1">
                    Recovered Before New FY (PKR) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formPrevRecoveries}
                    onChange={(e) => setFormPrevRecoveries(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg text-xs font-mono font-bold"
                  />
                  <span className="text-[10px] text-emerald-700">Total recovered up to 30 June</span>
                </div>

                <div>
                  <label className="block text-emerald-950 font-semibold mb-1">
                    Opening Outstanding Balance (PKR) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formOpeningBalance}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormOpeningBalance(val);
                      syncAutoRemainingMonths(val, formMonthlyInstallment);
                    }}
                    className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg text-xs font-mono font-bold text-emerald-800"
                  />
                  <span className="text-[10px] text-emerald-700">Balance on 1 July (New Fiscal Year)</span>
                </div>
              </div>

              {/* Mathematical Validation Box per Requirement 4 */}
              <div
                className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                  hasMathMismatch
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                {hasMathMismatch ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="font-semibold">
                    Mathematical Validation:{' '}
                    <span className="font-mono">
                      Rs. {origVal.toLocaleString()} − Rs. {prevRecVal.toLocaleString()} = Rs.{' '}
                      {expectedOpeningVal.toLocaleString()}
                    </span>
                  </div>
                  {hasMathMismatch ? (
                    <div className="text-[11px] text-amber-800">
                      Warning: Entered opening outstanding (Rs. {enteredOpeningVal.toLocaleString()}) does not equal
                      calculated net balance (Rs. {expectedOpeningVal.toLocaleString()}). An authorized discrepancy
                      note is required before submission.
                    </div>
                  ) : (
                    <div className="text-[11px] text-emerald-700">
                      Balance is 100% mathematically consistent. Original loan Rs. {origVal.toLocaleString()} will
                      remain permanently linked.
                    </div>
                  )}
                </div>
              </div>

              {/* Discrepancy Note if Mismatch */}
              {hasMathMismatch && (
                <div className="space-y-2 p-3 bg-amber-50/50 rounded-xl border border-amber-200">
                  <label className="flex items-center gap-2 font-semibold text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIsVerified}
                      onChange={(e) => setFormIsVerified(e.target.checked)}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span>I confirm authorization of this historical adjustment / discrepancy</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Provide discrepancy justification remarks (e.g. interest accrual, prior settlement adjustment)..."
                    value={formDiscrepancyNote}
                    onChange={(e) => setFormDiscrepancyNote(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs"
                  />
                </div>
              )}

              {/* Target Fiscal Year & Deductions */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      New Fiscal Year <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={formTargetFiscalYearId}
                      onChange={(e) => setFormTargetFiscalYearId(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    >
                      {fiscalYears
                        .filter((fy, idx, arr) =>
                          arr.findIndex((o) => o.startDate === fy.startDate && o.endDate === fy.endDate) === idx
                        )
                        .map((fy) => (
                          <option key={fy.id} value={fy.id}>
                            {fy.fiscalYearCode} ({fy.fiscalYearName}){fy.isCurrent ? ' [Current Active]' : ''}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Opening Date</label>
                    <input
                      type="date"
                      value={formOpeningDate}
                      onChange={(e) => setFormOpeningDate(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Monthly Installment</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formMonthlyInstallment}
                      onChange={(e) => {
                        const val = e.target.value;
                        setIsRemainingManual(false);
                        setFormMonthlyInstallment(val);
                        syncAutoRemainingMonths(formOpeningBalance, val, true);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Remaining Months</label>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      step="1"
                      value={formRemainingInstallments}
                      onChange={(e) => {
                        const val = e.target.value;
                        setIsRemainingManual(true);
                        setFormRemainingInstallments(val);
                        const months = parseInt(val, 10);
                        if (Number.isFinite(months) && months >= 1 && enteredOpeningVal > 0) {
                          const plan = derivePlanFromRemainingMonths(
                            enteredOpeningVal,
                            monthlyInstVal,
                            months
                          );
                          setFormMonthlyInstallment(String(plan.monthlyInstallment));
                          setFormLastInstallment(String(plan.lastInstallment));
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Last Installment (PKR)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formLastInstallment}
                      onChange={(e) => {
                        const val = e.target.value;
                        setIsRemainingManual(true);
                        setFormLastInstallment(val);
                        const last = parseFloat(val);
                        if (
                          Number.isFinite(last) &&
                          last > 0 &&
                          enteredOpeningVal > 0 &&
                          effectiveMonthsNeeded >= 2 &&
                          last < enteredOpeningVal - 0.005
                        ) {
                          const plan = derivePlanFromLastInstallment(
                            enteredOpeningVal,
                            effectiveMonthsNeeded,
                            last
                          );
                          if (plan.valid) {
                            setFormMonthlyInstallment(String(plan.monthlyInstallment));
                          }
                        }
                      }}
                      className="w-full px-3 py-2 bg-indigo-50/50 border border-indigo-200 rounded-lg text-xs font-mono font-semibold text-indigo-900"
                    />
                  </div>
                </div>
              </div>

              {/* Balanced Repayment Schedule Preview */}
              {enteredOpeningVal > 0 && monthlyInstVal > 0 && effectiveMonthsNeeded > 0 && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-indigo-950">
                      Balanced Schedule Preview ({effectiveMonthsNeeded}{' '}
                      {effectiveMonthsNeeded === 1 ? 'month' : 'months'})
                    </span>
                    <span className="font-mono font-bold text-indigo-800">
                      Total Scheduled: Rs. {enteredOpeningVal.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] text-indigo-800 font-mono">
                    {effectiveMonthsNeeded === 1
                      ? `1 × Rs. ${previewLastInstallmentVal.toLocaleString()} = Rs. ${enteredOpeningVal.toLocaleString()}`
                      : Math.abs(previewLastInstallmentVal - monthlyInstVal) > 0.01
                      ? `${regularMonthsCount} × Rs. ${monthlyInstVal.toLocaleString()} + final Rs. ${previewLastInstallmentVal.toLocaleString()} = Rs. ${(
                          roundInstallmentCurrency(regularMonthsCount * monthlyInstVal + previewLastInstallmentVal)
                        ).toLocaleString()}`
                      : `${effectiveMonthsNeeded} × Rs. ${monthlyInstVal.toLocaleString()} = Rs. ${enteredOpeningVal.toLocaleString()}`}
                  </p>
                </div>
              )}

              {/* Remarks */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Remarks / Audit Note</label>
                <input
                  type="text"
                  value={formRemarks}
                  onChange={(e) => setFormRemarks(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setEditingRecordId(null);
                  }}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingForm}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-xs disabled:opacity-50"
                >
                  {submittingForm
                    ? 'Saving Position...'
                    : editingRecordId
                    ? 'Update & Reconcile Schedule'
                    : 'Confirm & Save Opening Balance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AUTOMATED CARRY FORWARD MODAL */}
      {showCarryForwardModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-lg">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Automate Fiscal Year Carry-Forward
                  </h3>
                  <p className="text-xs text-slate-500">
                    Rolls forward all running loan closing balances into Day 1 opening balances.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCarryForwardModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteCarryForward} className="space-y-4 text-xs">
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2 text-slate-700">
                <span className="font-semibold text-blue-900 block">
                  Accounting Compliance Safeguard:
                </span>
                <p className="text-[11px] leading-relaxed">
                  • The original loan principal and historical deductions will <strong>NEVER</strong> be overwritten.
                  <br />
                  • Each running loan's closing outstanding balance automatically becomes the opening outstanding for the new fiscal year.
                  <br />
                  • Deductions in the new fiscal year will draw down this opening balance in payroll calculations.
                </p>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Source Fiscal Year (Closing Year)
                </label>
                <select
                  value={cfSourceFYId}
                  onChange={(e) => setCfSourceFYId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                >
                  <option value="">-- All Running Loans / Pre-FY --</option>
                  {fiscalYears.map((fy) => (
                    <option key={fy.id} value={fy.id}>
                      {fy.fiscalYearCode} ({fy.fiscalYearName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Target Fiscal Year (Opening Year) <span className="text-red-500">*</span>
                </label>
                <select
                  value={cfTargetFYId}
                  onChange={(e) => setCfTargetFYId(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                >
                  {fiscalYears.map((fy) => (
                    <option key={fy.id} value={fy.id}>
                      {fy.fiscalYearCode} ({fy.fiscalYearName}) {fy.isCurrent ? '• Active' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Opening Date</label>
                <input
                  type="date"
                  value={cfOpeningDate}
                  onChange={(e) => setCfOpeningDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCarryForwardModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCarryForward}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow-xs disabled:opacity-50"
                >
                  {submittingCarryForward ? 'Processing...' : 'Execute Carry-Forward'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LIFETIME LOAN LEDGER MODAL */}
      {showLedgerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl space-y-5 my-8 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-100 text-indigo-700 rounded-lg">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Lifetime Loan Ledger & Audit Trail
                  </h3>
                  <p className="text-xs text-slate-500">
                    Permanent chronological record from original disbursement across fiscal years.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowLedgerModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {ledgerLoading ? (
              <div className="py-12 text-center text-slate-400">
                <div className="inline-flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                  <span>Loading lifetime ledger transactions...</span>
                </div>
              </div>
            ) : !ledgerData ? (
              <div className="py-8 text-center text-slate-500">No ledger data available.</div>
            ) : (
              <div className="space-y-5">
                {/* 6 Key Accounting Dimensions Grid */}
                <div className="grid grid-cols-2 md:grid-cols-6 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
                      1. Original Loan
                    </span>
                    <span className="text-sm font-bold text-slate-900 font-mono">
                      Rs. {ledgerData.originalLoanAmount.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-emerald-600 block">Never replaced</span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
                      2. Pre-FY Recovered
                    </span>
                    <span className="text-sm font-bold text-slate-700 font-mono">
                      Rs. {ledgerData.historicalRecoveriesBeforeGoLive.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-slate-500 block">Prior to New FY</span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
                      3. FY Opening Bal
                    </span>
                    <span className="text-sm font-bold text-emerald-700 font-mono">
                      Rs. {ledgerData.fiscalYearOpeningBalance.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {ledgerData.openingFiscalYearCode || 'Day 1'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
                      4. Current FY Deductions
                    </span>
                    <span className="text-sm font-bold text-amber-700 font-mono">
                      Rs. {ledgerData.currentFiscalYearRecoveries.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-slate-500 block">Monthly payroll</span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
                      5. Lifetime Recovered
                    </span>
                    <span className="text-sm font-bold text-blue-700 font-mono">
                      Rs. {ledgerData.totalLifetimeRecovered.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-slate-500 block">Total all years</span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
                      6. Net Outstanding
                    </span>
                    <span className="text-sm font-bold text-indigo-900 font-mono">
                      Rs. {ledgerData.currentOutstandingBalance.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {ledgerData.remainingInstallments} mo remaining
                    </span>
                  </div>
                </div>

                {/* Employee and Contract Header */}
                <div className="flex flex-wrap items-center justify-between text-xs bg-indigo-50/50 p-3 rounded-lg border border-indigo-100">
                  <div>
                    <span className="font-bold text-slate-900">{ledgerData.employeeName}</span>{' '}
                    <span className="text-slate-500 font-mono">({ledgerData.employeeCode})</span>
                    <span className="text-slate-400 mx-1">•</span>
                    <span className="text-slate-600">{ledgerData.departmentName}</span>
                  </div>
                  <div className="font-mono text-indigo-800">
                    Loan ID: <strong>{ledgerData.loanNumber}</strong> ({ledgerData.loanTypeName})
                  </div>
                </div>

                {/* Chronological Ledger Table */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Event Type</th>
                        <th className="py-2.5 px-3">Description & Ref</th>
                        <th className="py-2.5 px-3 text-right">Debit (+)</th>
                        <th className="py-2.5 px-3 text-right">Credit (-)</th>
                        <th className="py-2.5 px-3 text-right">Running Balance</th>
                        <th className="py-2.5 px-3">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                      {ledgerData.ledgerEntries.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-slate-600">{entry.transactionDate}</td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                entry.eventType === 'ORIGINAL_DISBURSEMENT'
                                  ? 'bg-blue-100 text-blue-800'
                                  : entry.eventType === 'FY_OPENING_BALANCE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : entry.eventType === 'HISTORICAL_RECOVERY'
                                  ? 'bg-purple-100 text-purple-800'
                                  : entry.eventType === 'PAYROLL_RECOVERY'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {formatStatusLabel(entry.eventType)}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-sans text-slate-800">
                            {entry.eventDescription}
                            {entry.referenceNumber && (
                              <span className="block text-[10px] text-slate-400 font-mono">
                                Ref: {entry.referenceNumber}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right text-blue-700">
                            {entry.debit > 0 ? `Rs. ${entry.debit.toLocaleString()}` : '-'}
                          </td>
                          <td className="py-2 px-3 text-right text-emerald-700">
                            {entry.credit > 0 ? `Rs. ${entry.credit.toLocaleString()}` : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-slate-900">
                            Rs. {entry.runningOutstandingBalance.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 font-sans text-slate-500 text-[10px]">
                            {entry.remarks || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={() => setShowLedgerModal(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
                  >
                    Close Ledger
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
