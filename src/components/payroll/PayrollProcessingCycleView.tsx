import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Play,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  Eye,
  FileText,
  DollarSign,
  Banknote,
  Users,
  Search,
  RefreshCw,
  Plus,
  ArrowRight,
  TrendingUp,
  Sliders,
  Fuel,
  Calculator,
  Clock,
  RotateCcw,
  XCircle,
  ArrowLeft,
  Building2,
  ShieldCheck,
  Check,
  ChevronDown,
  ChevronUp,
  AlertOctagon,
  FileSpreadsheet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel, formatComponentTypeLabel } from '../../utils/uiLabels.ts';
import {
  PayrollPeriod,
  PayrollEmployeeResult,
  SalaryComponent,
  formatPayrollPeriodLabel,
  selectDefaultPayrollPeriod,
  sortPayrollPeriodsChronologically,
} from '../../types/payroll.ts';
import { DraftPayrollView } from './DraftPayrollView.tsx';
import {
  buildPayrollComponentColumns,
  getBonusArrearsExcludingItemizedAdjustments,
  getGrossEarningsDisplayAmount,
  getOvertimeAmountIncludingItemizedAdjustments,
} from '../../utils/payrollComponentColumns.ts';
import {
  getPayrollApprovalDossierBadge,
  getPayrollStatusPillClass,
  isPayrollAuthorized,
  isPayrollFinalizedOrClosed,
} from '../../utils/payrollPeriodStatus.ts';

// Helper to test if a payroll period has posted salary (sent for review or beyond)
export const isPeriodPosted = (p?: PayrollPeriod | null): boolean => {
  if (!p) return false;
  return (
    p.status === 'REVIEW' ||
    p.status === 'APPROVAL_PENDING' ||
    p.status === 'APPROVED' ||
    p.status === 'FINALIZED' ||
    p.status === 'CLOSED' ||
    Number(p.totalEmployees || 0) > 0 ||
    Number(p.netPayroll || 0) > 0
  );
};

interface PayrollProcessingCycleViewProps {
  initialTab?: 'periods' | 'draftPayroll' | 'processing' | 'review' | 'approval' | 'final';
}

export const PayrollProcessingCycleView: React.FC<PayrollProcessingCycleViewProps> = ({
  initialTab = 'periods',
}) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  // If processing was passed, redirect to draftPayroll
  const resolvedInitialTab = initialTab === 'processing' ? 'draftPayroll' : initialTab;
  const [activeTab, setActiveTab] = useState<'periods' | 'draftPayroll' | 'processing' | 'review' | 'approval' | 'final'>(resolvedInitialTab);
  const isAuditTab = activeTab === 'review' || activeTab === 'approval';
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [periodDetails, setPeriodDetails] = useState<{
    period: PayrollPeriod;
    employees: PayrollEmployeeResult[];
    systemComponents?: SalaryComponent[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Processing state
  const [processing, setProcessing] = useState(false);
  const [processingResult, setProcessingResult] = useState<string | null>(null);
  const [downloadingJvExcel, setDownloadingJvExcel] = useState(false);

  // Workflow Decision & Rejection/Approval Action Modal State
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    'SUBMIT_FOR_APPROVAL' | 'APPROVE' | 'REJECT' | 'REJECT_TO_DRAFT' | 'REVOKE_APPROVAL' | null
  >(null);
  const [actionComments, setActionComments] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [showEmployeeAuditListInApproval, setShowEmployeeAuditListInApproval] = useState(false);

  // Drilldown modal for single employee result
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [drilldownData, setDrilldownData] = useState<any>(null);
  const [isDrilldownOpen, setIsDrilldownOpen] = useState(false);

  // Period Creation Modal
  const [isPeriodModalOpen, setIsPeriodModalOpen] = useState(false);
  const [newPeriodForm, setNewPeriodForm] = useState({
    periodName: 'October 2026 Regular Payroll',
    salaryMonth: '2026-10',
    startDate: '2026-10-01',
    endDate: '2026-10-31',
    cutoffDate: '2026-10-25',
    remarks: 'Monthly salary disbursement cycle',
  });

  // Reopen Modal
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  // Integrated Month Closing Modal state
  const [isCloseMonthModalOpen, setIsCloseMonthModalOpen] = useState(false);
  const [closingPreflight, setClosingPreflight] = useState<any>(null);
  const [closingPreflightLoading, setClosingPreflightLoading] = useState(false);
  const [closingRemarks, setClosingRemarks] = useState('');
  const [closingSubmitting, setClosingSubmitting] = useState(false);

  const fetchPeriods = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/periods${compParam}`);
      if (res.ok) {
        const data: PayrollPeriod[] = await res.json();
        const sorted = sortPayrollPeriodsChronologically(data);
        setPeriods(sorted);
        if (sorted.length > 0) {
          const posted = sorted.filter(isPeriodPosted);
          const currentExists =
            selectedPeriodId && sorted.some((p) => p.id === selectedPeriodId);

          if (isAuditTab) {
            const currentIsPosted = posted.some((p) => p.id === selectedPeriodId);
            if (!currentIsPosted) {
              const preferred =
                posted.find((p) => p.status === 'REVIEW') ||
                posted.find((p) => p.status === 'APPROVAL_PENDING') ||
                posted.find((p) => p.status === 'APPROVED') ||
                (posted.length > 0 ? posted[posted.length - 1] : undefined);
              if (preferred) {
                setSelectedPeriodId(preferred.id);
              } else {
                setSelectedPeriodId('');
                setPeriodDetails(null);
              }
            }
          } else if (!currentExists) {
            const defaultPeriod = selectDefaultPayrollPeriod(sorted);
            if (defaultPeriod) {
              setSelectedPeriodId(defaultPeriod.id);
            }
          }
        } else {
          setSelectedPeriodId('');
          setPeriodDetails(null);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPeriodReview = async (periodId: string) => {
    if (!periodId) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/payroll/review/${periodId}`);
      if (res.ok) {
        setPeriodDetails(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPeriods();
  }, [selectedCompany]);

  useEffect(() => {
    if (selectedPeriodId) {
      fetchPeriodReview(selectedPeriodId);
    }
  }, [selectedPeriodId]);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  // Exact System-Defined Allowance & Deduction Columns
  const employees = periodDetails?.employees || [];
  const { allowanceCols: dynamicAllowanceCols, deductionCols: dynamicDeductionCols } = useMemo(
    () => buildPayrollComponentColumns(employees, periodDetails?.systemComponents || []),
    [employees, periodDetails?.systemComponents]
  );
  const getBonusArrearsAmount = getBonusArrearsExcludingItemizedAdjustments;
  const getOvertimeAmount = getOvertimeAmountIncludingItemizedAdjustments;
  const getGrossPay = getGrossEarningsDisplayAmount;
  const negativeOfficialEmployees = useMemo(
    () => employees.filter((e) => Number(e.netSalary || 0) < 0 || e.isNegativeSalary),
    [employees]
  );
  const totalHeadcount = employees.length;
  const totalGross = useMemo(() => employees.reduce((sum, e) => sum + getGrossPay(e), 0), [employees]);
  const totalBasic = useMemo(() => employees.reduce((sum, e) => sum + Number(e.basicSalary || 0), 0), [employees]);
  const totalTax = useMemo(() => employees.reduce((sum, e) => sum + Number(e.taxDeduction || 0), 0), [employees]);
  const totalDeductions = useMemo(() => employees.reduce((sum, e) => sum + Number(e.totalDeductions || 0), 0), [employees]);
  const totalNet = useMemo(() => employees.reduce((sum, e) => sum + Number(e.netSalary || 0), 0), [employees]);
  const totalBank = useMemo(() => employees.reduce((sum, e) => sum + Number(e.bankTransferPayable || 0), 0), [employees]);
  const totalCash = useMemo(() => employees.reduce((sum, e) => sum + Number(e.cashSalaryPayable || 0), 0), [employees]);
  const bankCount = useMemo(() => employees.filter((e) => Number(e.bankTransferPayable || 0) > 0).length, [employees]);
  const cashCount = useMemo(() => employees.filter((e) => Number(e.cashSalaryPayable || 0) > 0).length, [employees]);

  // Group by department for executive audit dossier
  const deptBreakdown = useMemo(() => {
    const map: Record<string, { count: number; gross: number; deductions: number; net: number; bank: number; cash: number }> = {};
    for (const emp of employees) {
      const dept = emp.departmentName || 'General Operations';
      if (!map[dept]) map[dept] = { count: 0, gross: 0, deductions: 0, net: 0, bank: 0, cash: 0 };
      map[dept].count += 1;
      map[dept].gross += getGrossPay(emp);
      map[dept].deductions += Number(emp.totalDeductions || 0);
      map[dept].net += Number(emp.netSalary || 0);
      map[dept].bank += Number(emp.bankTransferPayable || 0);
      map[dept].cash += Number(emp.cashSalaryPayable || 0);
    }
    return Object.entries(map).map(([dept, vals]) => ({ dept, ...vals }));
  }, [employees]);

  // Only periods with posted salary (sent for review, in approval, or finalized)
  const postedPeriods = useMemo(() => {
    return periods.filter(isPeriodPosted);
  }, [periods]);

  // In Official Review and Approval, strictly hide unposted periods (like open calendar months)
  const displayPeriods = useMemo(() => {
    if (isAuditTab) {
      return postedPeriods;
    }
    if (activeTab === 'final') {
      const finalPeriods = periods.filter(
        (p) => p.status === 'APPROVED' || p.status === 'FINALIZED' || p.status === 'CLOSED'
      );
      return finalPeriods.length > 0 ? finalPeriods : postedPeriods;
    }
    return periods;
  }, [activeTab, isAuditTab, periods, postedPeriods]);

  // Ensure that in Review & Approval tabs, selectedPeriodId ALWAYS points to a valid posted period
  useEffect(() => {
    if (isAuditTab && postedPeriods.length > 0) {
      const isCurrentValid = postedPeriods.some((p) => p.id === selectedPeriodId);
      if (!isCurrentValid) {
        // Automatically switch away from unposted periods (such as November [OPEN])
        // Preference order: REVIEW -> APPROVAL_PENDING -> APPROVED -> latest posted period
        const preferred =
          postedPeriods.find((p) => p.status === 'REVIEW') ||
          postedPeriods.find((p) => p.status === 'APPROVAL_PENDING') ||
          postedPeriods.find((p) => p.status === 'APPROVED') ||
          postedPeriods[postedPeriods.length - 1];
        if (preferred) {
          setSelectedPeriodId(preferred.id);
        }
      }
    }
  }, [isAuditTab, postedPeriods, selectedPeriodId]);

  // Create new period
  const handleCreatePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return alert('Select a company');
    try {
      const res = await authFetch('/api/payroll/periods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newPeriodForm,
          companyId: selectedCompany.id,
        }),
      });
      if (res.ok) {
        setIsPeriodModalOpen(false);
        fetchPeriods();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Run Batch Processing
  const handleRunBatchProcessing = async () => {
    if (!selectedPeriodId) return alert('Select a period');
    try {
      setProcessing(true);
      setProcessingResult(null);
      const res = await authFetch('/api/payroll/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payrollPeriodId: selectedPeriodId }),
      });
      const data = await res.json();
      if (res.ok) {
        setProcessingResult(data.message);
        fetchPeriods();
        fetchPeriodReview(selectedPeriodId);
      } else {
        alert(data.error || 'Failed to process payroll');
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setProcessing(false);
    }
  };

  // Open Drilldown
  const handleOpenDrilldown = async (resultId: string) => {
    setSelectedResultId(resultId);
    try {
      const res = await authFetch(`/api/payroll/review/employee/${resultId}/drilldown`);
      if (res.ok) {
        setDrilldownData(await res.json());
        setIsDrilldownOpen(true);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Open confirmation modal for workflow action
  const openActionModal = (
    action: 'SUBMIT_FOR_APPROVAL' | 'APPROVE' | 'REJECT' | 'REJECT_TO_DRAFT' | 'REVOKE_APPROVAL'
  ) => {
    setPendingAction(action);
    setActionComments('');
    setIsActionModalOpen(true);
  };

  // Approval actions: SUBMIT_FOR_APPROVAL, APPROVE, REJECT, REJECT_TO_DRAFT, REVOKE_APPROVAL
  const handleApprovalAction = async (
    action: 'SUBMIT_FOR_APPROVAL' | 'APPROVE' | 'REJECT' | 'REJECT_TO_DRAFT' | 'REVOKE_APPROVAL',
    comments?: string
  ) => {
    if (!selectedPeriodId) return;
    try {
      setActionSubmitting(true);
      const res = await authFetch(`/api/payroll/periods/${selectedPeriodId}/approval`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, comments }),
      });
      if (res.ok) {
        await fetchPeriods();
        await fetchPeriodReview(selectedPeriodId);
        setIsActionModalOpen(false);
        setActionComments('');
        setPendingAction(null);
        if (action === 'SUBMIT_FOR_APPROVAL') {
          setActiveTab('approval');
        } else if (action === 'REJECT_TO_DRAFT') {
          setActiveTab('draftPayroll');
        } else if (action === 'APPROVE') {
          // Stay on approval tab to show approved status & final lock gateway
        } else if (action === 'REVOKE_APPROVAL' || action === 'REJECT') {
          setActiveTab('review');
        }
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to execute workflow action');
      }
    } catch (e: any) {
      alert(e.message || 'Error occurred executing workflow action');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Finalize payroll
  const handleFinalizePayroll = async () => {
    if (!selectedPeriodId) return;
    if (
      !confirm(
        'FINAL LOCK CONFIRMATION:\n\nFinalizing this payroll period locks all records permanently and publishes official salary slips. Continue?'
      )
    )
      return;

    try {
      const res = await authFetch(`/api/payroll/periods/${selectedPeriodId}/finalize`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        alert(data.message);
        fetchPeriods();
        fetchPeriodReview(selectedPeriodId);
      } else {
        alert(data.error);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Reopen payroll
  const handleReopenPayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeriodId) return;
    try {
      const res = await authFetch(`/api/payroll/periods/${selectedPeriodId}/reopen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reopenReason }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsReopenModalOpen(false);
        setReopenReason('');
        alert(data.message);
        fetchPeriods();
        fetchPeriodReview(selectedPeriodId);
      } else {
        alert(data.error);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Trigger Integrated Month Closing Preflight
  const handleInitiateMonthClosing = async () => {
    if (!selectedPeriodId) return;
    setIsCloseMonthModalOpen(true);
    setClosingPreflightLoading(true);
    try {
      const res = await authFetch(`/api/payroll/periods/${selectedPeriodId}/closing-preflight`);
      if (res.ok) {
        const data = await res.json();
        setClosingPreflight(data);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to load preflight checks');
      }
    } catch (e: any) {
      alert(e.message || 'Error checking closing conditions');
    } finally {
      setClosingPreflightLoading(false);
    }
  };

  // Execute Integrated Month Closing
  const handleConfirmMonthClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeriodId) return;
    setClosingSubmitting(true);
    try {
      const res = await authFetch(`/api/payroll/periods/${selectedPeriodId}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ closingRemarks }),
      });
      const data = await res.json();
      if (res.ok) {
        alert(data.message || 'Payroll month closed and attendance locked!');
        setIsCloseMonthModalOpen(false);
        setClosingRemarks('');
        await fetchPeriods();
        if (data.nextOpenedPeriod) {
          setSelectedPeriodId(data.nextOpenedPeriod.id);
        }
      } else {
        alert(data.error || 'Failed to close month');
      }
    } catch (e: any) {
      alert(e.message || 'Error closing monthly period');
    } finally {
      setClosingSubmitting(false);
    }
  };

  const currentPeriod = periods.find((p) => p.id === selectedPeriodId);

  return (
    <div className="space-y-6">
      {/* Top Header & Sub-Tabs */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Payroll Processing Cycle</h2>
          <p className="text-sm text-slate-500">
            End-to-end execution: Period management, calculation engine, review drilldowns, multi-tier approvals, and final lock
          </p>
        </div>

        <div className="flex flex-wrap bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('periods')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'periods' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Periods ({periods.length})
          </button>
          <button
            onClick={() => setActiveTab('draftPayroll')}
            className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'draftPayroll'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            2. Draft Payroll (Verification)
          </button>
          <button
            onClick={() => setActiveTab('review')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'review' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            3. Official Review & Audit
          </button>
          <button
            onClick={() => setActiveTab('approval')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'approval' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            4. Payroll Approval
          </button>
          <button
            onClick={() => setActiveTab('final')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'final' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            5. Final Lock
          </button>
        </div>
      </div>

      {/* Period Selector Bar */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Calendar className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold text-slate-700 uppercase">
            {isAuditTab ? 'Posted Cycle for Review & Audit:' : 'Selected Payroll Period:'}
          </span>
          <select
            value={selectedPeriodId}
            onChange={(e) => setSelectedPeriodId(e.target.value)}
            disabled={displayPeriods.length === 0}
            className="p-2 border border-slate-300 rounded-lg text-sm bg-white font-semibold text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
          >
            {displayPeriods.length === 0 ? (
              <option value="">No posted periods available for review</option>
            ) : (
              displayPeriods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.periodName} — {formatStatusLabel(p.operationalStatus === 'UPCOMING' ? 'UPCOMING' : p.status)}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {isAuditTab && (
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Only Posted Cycles Visible ({displayPeriods.length})</span>
            </span>
          )}
          {currentPeriod && (
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                currentPeriod.operationalStatus === 'UPCOMING'
                  ? 'bg-slate-100 text-slate-600 border border-slate-300'
                  : currentPeriod.status === 'FINALIZED'
                  ? 'bg-purple-100 text-purple-800 border border-purple-300'
                  : currentPeriod.status === 'APPROVED'
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : currentPeriod.status === 'APPROVAL_PENDING'
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : currentPeriod.status === 'REVIEW'
                  ? 'bg-blue-100 text-blue-800 border border-blue-300'
                  : 'bg-slate-100 text-slate-700 border border-slate-300'
              }`}
            >
              Cycle State: {formatStatusLabel(currentPeriod.operationalStatus === 'UPCOMING' ? 'UPCOMING' : currentPeriod.status)}
            </span>
          )}
        </div>
      </div>

      {/* TAB 1: PAYROLL PERIODS */}
      {activeTab === 'periods' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-semibold text-slate-800">Payroll Period Calendar Master</h3>
            <button
              onClick={() => setIsPeriodModalOpen(true)}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Define New Period
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Period Name</th>
                  <th className="py-3 px-4">Start – End Date</th>
                  <th className="py-3 px-4">Operational Status</th>
                  <th className="py-3 px-4">Payroll Status</th>
                  <th className="py-3 px-4">Employees</th>
                  <th className="py-3 px-4">Gross Disbursed</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periods.map((p) => {
                  const isOpen = p.operationalStatus === 'OPEN';
                  const isClosed = p.operationalStatus === 'CLOSED' || p.status === 'CLOSED';

                  return (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedPeriodId(p.id)}
                      className={`cursor-pointer hover:bg-slate-50/80 transition-colors ${
                        p.id === selectedPeriodId ? 'bg-emerald-50/50' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-semibold text-slate-900">{p.periodName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {formatDate(p.startDate)} to {formatDate(p.endDate)}
                      </td>
                      <td className="py-3 px-4">
                        {isOpen ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
                            <span>Open</span>
                          </span>
                        ) : isClosed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <Lock className="w-2.5 h-2.5 text-rose-500" />
                            <span>Closed</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                            <Clock className="w-2.5 h-2.5 text-slate-400" />
                            <span>Upcoming</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                          {formatStatusLabel(p.operationalStatus === 'UPCOMING' ? 'UPCOMING' : p.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-700">{p.totalEmployees}</td>
                      <td className="py-3 px-4 font-bold text-emerald-700">
                        Rs. {Number(p.grossPayroll).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        {isOpen ? (
                          <button
                            onClick={() => {
                              setSelectedPeriodId(p.id);
                              handleInitiateMonthClosing();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded shadow-xs transition-all"
                            title="Execute Integrated Payroll Month Closing"
                          >
                            <Lock className="w-3 h-3 text-amber-400" />
                            <span>Close Month</span>
                          </button>
                        ) : isClosed ? (
                          <span className="text-[11px] font-semibold text-slate-400 flex items-center justify-center gap-1">
                            <Lock className="w-3 h-3 text-slate-400" /> Locked
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400">Staged</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DRAFT PAYROLL CALCULATION & VERIFICATION */}
      {activeTab === 'draftPayroll' && (
        <DraftPayrollView
          initialPeriodId={selectedPeriodId}
          onNavigateToOfficialReview={(postedPeriodId) => {
            if (postedPeriodId) {
              setSelectedPeriodId(postedPeriodId);
            }
            setActiveTab('review');
          }}
        />
      )}

      {/* TAB: DIRECT RUN SAFEGUARD (Direct run disabled by governance policy) */}
      {activeTab === 'processing' && (
        <div className="bg-white rounded-xl border border-indigo-200 p-8 shadow-xs text-center space-y-4">
          <div className="w-14 h-14 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-full flex items-center justify-center mx-auto">
            <Calculator className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800">
              Direct Salary Run Disabled by Governance Policy
            </h3>
            <p className="text-sm text-slate-600 max-w-xl mx-auto mt-2 leading-relaxed">
              To eliminate calculation errors and prevent oversight, direct salary processing is permanently disabled.
              <strong> All salary calculations must always start from Draft Payroll</strong>.
              The draft mechanism allows HR and Finance to inspect all itemized allowances (HRA, Medical, Conveyance, Utilities, Fuel),
              audit attendance penalties, check loan recoveries, and verify Excel salary sheets before official posting.
            </p>
          </div>
          <div className="pt-2">
            <button
              onClick={() => setActiveTab('draftPayroll')}
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-lg text-sm font-semibold shadow-xs transition-all"
            >
              <Calculator className="w-4 h-4" />
              <span>Proceed to Draft Payroll (Calculation &amp; Verification)</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: REVIEW & DRILLDOWN */}
      {activeTab === 'review' && (
        !currentPeriod || !isPeriodPosted(currentPeriod) ? (
          <div className="bg-white rounded-xl border border-indigo-200 p-8 shadow-xs text-center space-y-4">
            <div className="w-14 h-14 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-full flex items-center justify-center mx-auto">
              <Calculator className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">
                No Posted Salary Records Awaiting Audit
              </h3>
              <p className="text-sm text-slate-600 max-w-xl mx-auto mt-2 leading-relaxed">
                Only payroll cycles that have been calculated and posted from <strong>Step 2 (Draft Payroll)</strong> are visible in the Official Review &amp; Financial Audit window. Uncalculated periods (such as open calendar months like November) are strictly hidden to prevent unposted data display.
              </p>
            </div>
            <div className="pt-2">
              <button
                onClick={() => setActiveTab('draftPayroll')}
                className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-lg text-sm font-semibold shadow-xs transition-all"
              >
                <Calculator className="w-4 h-4" />
                <span>Go to Draft Payroll (Step 2) to Calculate &amp; Post Salary</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
          {/* Negative Net Salary Warning Banner */}
          {negativeOfficialEmployees.length > 0 && (
            <div className="bg-rose-50 border-2 border-rose-400 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
              <div className="flex items-start gap-3">
                <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-rose-950 flex items-center gap-2">
                    Negative Net Salary Detected — {negativeOfficialEmployees.length} Employee(s)
                    <span className="px-2 py-0.5 bg-rose-200 text-rose-900 text-[10px] rounded-full font-bold">
                      Cannot Finalize Cycle
                    </span>
                  </h4>
                  <p className="text-xs text-rose-800 mt-1 leading-relaxed">
                    The following employees have deductions exceeding gross earnings due to worked days or loan recovery: {negativeOfficialEmployees.map(e => `${e.employeeName} (${e.employeeCode}: Rs. ${Number(e.netSalary).toLocaleString()})`).join(', ')}.
                    Please click <strong>Reject &amp; Reset to Draft</strong> to adjust the loan recovery or absence deductions before authorization.
                  </p>
                </div>
              </div>
              <button
                onClick={() => openActionModal('REJECT_TO_DRAFT')}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reject &amp; Reset to Draft</span>
              </button>
            </div>
          )}

          {/* Executive Audit & Gateway Banner */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-base">Step 3: Official Review &amp; Financial Audit</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${getPayrollStatusPillClass(currentPeriod?.status)}`}
                >
                  Status: {formatStatusLabel(currentPeriod?.status || 'REVIEW')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Verify official calculations, audit itemized allowances and tax withholdings. Reject back to Draft if adjustments are needed, or forward for Executive Approval.
              </p>
            </div>

            {/* Quick Action Toolbar */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => setActiveTab('draftPayroll')}
                className="px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all"
                title="Go back to inspect draft calculations"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Draft</span>
              </button>

              {!isPayrollFinalizedOrClosed(currentPeriod?.status) && (
                <button
                  onClick={() => openActionModal('REJECT_TO_DRAFT')}
                  className="px-3.5 py-2 border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs"
                  title="Reset posted records and return to Draft for recalculation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reject &amp; Reset to Draft</span>
                </button>
              )}

              {!isPayrollAuthorized(currentPeriod?.status) && (
                <button
                  onClick={() => openActionModal('SUBMIT_FOR_APPROVAL')}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Forward to Approval (Step 4) &rarr;</span>
                </button>
              )}

              {isPayrollAuthorized(currentPeriod?.status) && (
                <button
                  onClick={() => setActiveTab('approval')}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>View Approval Dossier (Step 4) &rarr;</span>
                </button>
              )}
            </div>
          </div>

          {/* 4 Financial Audit KPI Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-semibold uppercase tracking-wider">Net Disbursable</span>
                <Banknote className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-bold text-emerald-700 font-mono">
                Rs. {Math.round(totalNet).toLocaleString()}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 pt-2 border-t border-slate-100 font-medium">
                <span className="text-indigo-700">Bank: Rs. {Math.round(totalBank).toLocaleString()} ({bankCount})</span>
                <span className="text-amber-700">Cash: Rs. {Math.round(totalCash).toLocaleString()} ({cashCount})</span>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-semibold uppercase tracking-wider">Gross Payroll Liability</span>
                <TrendingUp className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-xl font-bold text-slate-900 font-mono">
                Rs. {Math.round(totalGross).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-2 pt-2 border-t border-slate-100">
                Basic Pay: <strong className="text-slate-700 font-mono">Rs. {Math.round(totalBasic).toLocaleString()}</strong>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-semibold uppercase tracking-wider">FBR Income Tax</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="text-xl font-bold text-rose-700 font-mono">
                Rs. {Math.round(totalTax).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-2 pt-2 border-t border-slate-100">
                Statutory Withholding ({dynamicDeductionCols.length} Deduction Components)
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-semibold uppercase tracking-wider">Audited Headcount</span>
                <Users className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-xl font-bold text-indigo-950 font-mono">
                {totalHeadcount} Employees
              </div>
              <div className="text-[11px] text-slate-500 mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                <span>{deptBreakdown.length} Departments</span>
                <span className="text-emerald-600 font-semibold">100% Reconciled</span>
              </div>
            </div>
          </div>

          {/* Itemized Allowances & Deductions Breakdown Strips */}
          <div className="space-y-2.5">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  Individual Allowances Breakdown:
                </span>
                <span className="text-[11px] text-slate-500">
                  ({dynamicAllowanceCols.length} system components across {employees.length} employees)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono">
                {dynamicAllowanceCols.map((col) => {
                  const total = employees.reduce((acc, curr) => acc + col.getter(curr), 0);
                  return (
                    <span key={col.key} className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 shadow-2xs">
                      <span className="font-semibold text-slate-500 font-sans text-[10px] uppercase mr-1">{col.label}:</span>
                      Rs. {Math.round(total).toLocaleString()}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="bg-rose-50/40 border border-rose-200/80 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-rose-900 uppercase tracking-wider text-[11px]">
                  Individual Deductions Breakdown:
                </span>
                <span className="text-[11px] text-rose-700/80">
                  ({dynamicDeductionCols.length} system &amp; statutory deductions across {employees.length} employees)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono">
                {dynamicDeductionCols.map((col) => {
                  const total = employees.reduce((acc, curr) => acc + col.getter(curr), 0);
                  return (
                    <span key={col.key} className="px-2.5 py-1 bg-white border border-rose-200 rounded-lg text-rose-800 shadow-2xs">
                      <span className="font-semibold text-rose-600 font-sans text-[10px] uppercase mr-1">{col.label}:</span>
                      Rs. {Math.round(total).toLocaleString()}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Search Bar & Count */}
          <div className="flex justify-between items-center">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search employee name, code, or department..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>

            <span className="text-xs text-slate-500 font-medium">
              Showing {periodDetails?.employees?.length || 0} employee records
            </span>
          </div>

          {/* Comprehensive Ledger Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs min-w-[1300px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-3">Employee</th>
                  <th className="py-3 px-2 text-right">Basic</th>
                  {dynamicAllowanceCols.map((col) => (
                    <th key={col.key} className="py-3 px-2 text-right text-indigo-900 bg-indigo-50/40">
                      {col.label}
                    </th>
                  ))}
                  <th className="py-3 px-2 text-right">Overtime</th>
                  <th className="py-3 px-2 text-right">Bonus / Arrears</th>
                  <th className="py-3 px-3 text-right bg-slate-100 font-bold">Gross Pay</th>
                  <th className="py-3 px-3 text-right">Taxable Before Exempt</th>
                  <th className="py-3 px-3 text-right text-emerald-800">Approved Exempt</th>
                  <th className="py-3 px-3 text-right">Final Taxable</th>
                  {dynamicDeductionCols.map((col) => (
                    <th key={col.key} className="py-3 px-2 text-right text-rose-800 bg-rose-50/30">
                      {col.label}
                    </th>
                  ))}
                  <th className="py-3 px-3 text-right font-bold text-rose-900 bg-rose-100/50">Total Ded. (-)</th>
                  <th className="py-3 px-3 text-right font-bold text-slate-900 bg-emerald-50/40">Final Net</th>
                  <th className="py-3 px-3 text-right text-amber-800">Cash Payable</th>
                  <th className="py-3 px-3 text-right text-indigo-800">Bank Payable</th>
                  <th className="py-3 px-3 text-center">Reconciliation</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periodDetails?.employees
                  ?.filter(
                    (e) =>
                      e.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      e.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      e.departmentName?.toLowerCase().includes(searchTerm.toLowerCase())
                  )
                  .map((emp) => {
                    const cashPayable = Number(emp.cashSalaryPayable || 0);
                    const bankPayable = Number(emp.bankTransferPayable || 0);
                    const netSal = Number(emp.netSalary || 0);
                    const isNegative = netSal < 0 || emp.isNegativeSalary;
                    const taxExempt = Number(emp.approvedTaxExemptAmount || 0);
                    const isExceed = emp.paymentReconciliationStatus === 'ALLOCATION_EXCEEDS_NET';

                    return (
                      <tr
                        key={emp.id}
                        className={`hover:bg-slate-50/70 transition-colors ${
                          isNegative
                            ? 'bg-rose-50/80 border-l-4 border-l-rose-500'
                            : isExceed
                            ? 'bg-amber-50/40'
                            : ''
                        }`}
                      >
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{emp.employeeName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {emp.employeeCode} • {emp.departmentName}
                          </div>
                          {isNegative && (
                            <div className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 bg-rose-100 text-rose-950 font-bold rounded border border-rose-300 mt-1">
                              <AlertOctagon className="w-2.5 h-2.5 text-rose-600" /> Negative Net Pay ({Math.round(netSal).toLocaleString()})
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-slate-700">
                          Rs. {Number(emp.basicSalary).toLocaleString()}
                        </td>
                        {dynamicAllowanceCols.map((col) => {
                          const val = col.getter(emp);
                          return (
                            <td
                              key={col.key}
                              className={`py-3 px-2 text-right font-mono bg-indigo-50/30 ${
                                val > 0 ? 'text-indigo-950 font-medium' : 'text-slate-400'
                              }`}
                            >
                              Rs. {val.toLocaleString()}
                            </td>
                          );
                        })}
                        <td
                          className={`py-3 px-2 text-right font-mono ${
                            getOvertimeAmount(emp) > 0 ? 'text-slate-800 font-medium' : 'text-slate-400'
                          }`}
                        >
                          Rs. {getOvertimeAmount(emp).toLocaleString()}
                        </td>
                        <td
                          className={`py-3 px-2 text-right font-mono ${
                            getBonusArrearsAmount(emp) > 0 ? 'text-slate-800 font-medium' : 'text-slate-400'
                          }`}
                        >
                          Rs. {getBonusArrearsAmount(emp).toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 bg-slate-50/60">
                          <div>Rs. {getGrossPay(emp).toLocaleString()}</div>
                          {Math.round(Number(emp.grossSalary || 0)) !== Math.round(getGrossPay(emp)) && (
                            <div className="text-[10px] text-slate-400 font-normal">
                              Pkg: Rs. {Number(emp.grossSalary || 0).toLocaleString()}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-600">
                          Rs. {Number(emp.taxableIncomeBeforeExemption || emp.totalEarnings).toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-emerald-700 font-semibold">
                          Rs. {taxExempt.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-medium text-slate-800">
                          Rs. {Number(emp.finalTaxableIncome || 0).toLocaleString()}
                        </td>
                        {dynamicDeductionCols.map((col) => {
                          const val = col.getter(emp);
                          return (
                            <td
                              key={col.key}
                              className={`py-3 px-2 text-right font-mono bg-rose-50/20 ${
                                val > 0 ? 'text-rose-700 font-semibold' : 'text-slate-400'
                              }`}
                            >
                              Rs. {val.toLocaleString()}
                            </td>
                          );
                        })}
                        <td className="py-3 px-3 text-right font-mono font-bold text-rose-700 bg-rose-50/50">
                          Rs. {Math.round(Number(emp.totalDeductions || 0)).toLocaleString()}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono font-bold ${
                            isNegative
                              ? 'text-rose-700 bg-rose-100/90 border border-rose-300'
                              : 'text-slate-900 bg-emerald-50/40'
                          }`}
                        >
                          Rs. {Math.round(netSal).toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-amber-700">
                          {cashPayable > 0 ? `Rs. ${Math.round(cashPayable).toLocaleString()}` : 'Rs. 0'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-indigo-700">
                          Rs. {Math.round(bankPayable).toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {isNegative ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
                              ⚠ NEGATIVE NET
                            </span>
                          ) : isExceed ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                              ⚠ ALLOCATION &gt; NET
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              ✓ RECONCILED
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            onClick={() => handleOpenDrilldown(emp.id)}
                            className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Details
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                {(!periodDetails?.employees || periodDetails.employees.length === 0) && (
                  <tr>
                    <td colSpan={14 + dynamicAllowanceCols.length + dynamicDeductionCols.length} className="py-12 text-center text-slate-500 text-sm">
                      <div className="max-w-md mx-auto space-y-3">
                        <div className="w-10 h-10 bg-indigo-50 border border-indigo-200 text-indigo-600 rounded-full flex items-center justify-center mx-auto">
                          <Calculator className="w-5 h-5" />
                        </div>
                        <div className="font-bold text-slate-800">No calculated official records for this period</div>
                        <p className="text-xs text-slate-500">
                          All salary calculations must start from <strong>Draft Payroll</strong> to allow verification of itemized allowances, attendance penalties, and deductions before posting.
                        </p>
                        <button
                          onClick={() => setActiveTab('draftPayroll')}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs"
                        >
                          Go to Draft Payroll (Calculation &amp; Verification)
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
              {periodDetails?.employees && periodDetails.employees.length > 0 && (
                <tfoot className="bg-slate-100/90 border-t-2 border-slate-300 font-bold text-slate-900 text-xs">
                  <tr>
                    <td className="py-3 px-3 uppercase tracking-wider text-slate-800 font-bold">
                      TOTAL ({periodDetails.employees.length} EMPLOYEES)
                    </td>
                    <td className="py-3 px-2 text-right font-mono">
                      Rs. {Math.round(totalBasic).toLocaleString()}
                    </td>
                    {dynamicAllowanceCols.map((col) => {
                      const totalCol = periodDetails.employees.reduce((sum, e) => sum + col.getter(e), 0);
                      return (
                        <td key={col.key} className="py-3 px-2 text-right font-mono text-indigo-950 bg-indigo-100/50">
                          Rs. {Math.round(totalCol).toLocaleString()}
                        </td>
                      );
                    })}
                    <td className="py-3 px-2 text-right font-mono text-slate-700">
                      Rs. {Math.round(periodDetails.employees.reduce((sum, e) => sum + getOvertimeAmount(e), 0)).toLocaleString()}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-slate-700">
                      Rs. {Math.round(periodDetails.employees.reduce((sum, e) => sum + getBonusArrearsAmount(e), 0)).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono bg-slate-200/80 font-bold">
                      Rs. {Math.round(totalGross).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-700">
                      Rs. {Math.round(periodDetails.employees.reduce((sum, e) => sum + Number(e.taxableIncomeBeforeExemption || e.totalEarnings || 0), 0)).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-emerald-800">
                      Rs. {Math.round(periodDetails.employees.reduce((sum, e) => sum + Number(e.approvedTaxExemptAmount || 0), 0)).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      Rs. {Math.round(periodDetails.employees.reduce((sum, e) => sum + Number(e.finalTaxableIncome || 0), 0)).toLocaleString()}
                    </td>
                    {dynamicDeductionCols.map((col) => {
                      const totalDedCol = periodDetails.employees.reduce((sum, e) => sum + col.getter(e), 0);
                      return (
                        <td key={col.key} className="py-3 px-2 text-right font-mono text-rose-700 bg-rose-50/30">
                          Rs. {Math.round(totalDedCol).toLocaleString()}
                        </td>
                      );
                    })}
                    <td className="py-3 px-3 text-right font-mono font-bold text-rose-800 bg-rose-100/60">
                      Rs. {Math.round(totalDeductions).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-emerald-900 bg-emerald-100/60">
                      Rs. {Math.round(totalNet).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-amber-800">
                      Rs. {Math.round(totalCash).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-indigo-800">
                      Rs. {Math.round(totalBank).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        ✓ 100% BALANCED
                      </span>
                    </td>
                    <td className="py-3 px-3"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Bottom Navigation Toolbar */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <button
              onClick={() => setActiveTab('draftPayroll')}
              className="px-4 py-2 border border-slate-300 hover:bg-white text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>← Back to Draft Payroll (Step 2)</span>
            </button>

            <div className="flex items-center gap-2.5">
              {!isPayrollFinalizedOrClosed(currentPeriod?.status) && (
                <button
                  onClick={() => openActionModal('REJECT_TO_DRAFT')}
                  className="px-4 py-2 border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reject &amp; Return to Draft</span>
                </button>
              )}

              <button
                onClick={() => {
                  if (isPayrollAuthorized(currentPeriod?.status)) {
                    setActiveTab('approval');
                  } else {
                    openActionModal('SUBMIT_FOR_APPROVAL');
                  }
                }}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs"
              >
                <span>{isPayrollAuthorized(currentPeriod?.status) ? 'View Executive Approval (Step 4)' : 'Forward to Payroll Approval (Step 4)'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
        )
      )}

      {/* TAB 4: APPROVAL WORKFLOW */}
      {activeTab === 'approval' && (
        !currentPeriod || !isPeriodPosted(currentPeriod) ? (
          <div className="bg-white rounded-xl border border-indigo-200 p-8 shadow-xs text-center space-y-4">
            <div className="w-14 h-14 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-full flex items-center justify-center mx-auto">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">
                No Posted Salary Records Awaiting Executive Approval
              </h3>
              <p className="text-sm text-slate-600 max-w-xl mx-auto mt-2 leading-relaxed">
                Only payroll cycles that have been calculated, posted, and audited through Step 2 &amp; Step 3 are visible in the Executive Approval gateway.
              </p>
            </div>
            <div className="pt-2">
              <button
                onClick={() => setActiveTab('draftPayroll')}
                className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-lg text-sm font-semibold shadow-xs transition-all"
              >
                <Calculator className="w-4 h-4" />
                <span>Go to Draft Payroll (Step 2) to Calculate &amp; Post Salary</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
          {/* Negative Net Salary Warning in Step 4 */}
          {negativeOfficialEmployees.length > 0 && (
            <div className="bg-rose-50 border-2 border-rose-400 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
              <div className="flex items-start gap-3">
                <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-rose-950 flex items-center gap-2">
                    Negative Net Salary Alert — {negativeOfficialEmployees.length} Employee(s)
                    <span className="px-2 py-0.5 bg-rose-200 text-rose-900 text-[10px] rounded-full font-bold">
                      Approval &amp; Final Lock Blocked
                    </span>
                  </h4>
                  <p className="text-xs text-rose-800 mt-1 leading-relaxed">
                    Employees with fewer worked days or loan deductions have negative net pay: {negativeOfficialEmployees.map(e => `${e.employeeName} (${e.employeeCode}: Rs. ${Number(e.netSalary).toLocaleString()})`).join(', ')}.
                    {currentPeriod?.status === 'APPROVED' ? (
                      <span> To correct, please click <strong>Revoke Approval</strong> below and then <strong>Reject &amp; Reset to Draft</strong> to adjust the loan recovery or absence deductions.</span>
                    ) : (
                      <span> Please click <strong>Reject &amp; Reset to Draft</strong> to adjust the loan recovery or absence deductions before authorizing.</span>
                    )}
                  </p>
                </div>
              </div>
              <button
                onClick={() => openActionModal('REJECT_TO_DRAFT')}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reject &amp; Reset to Draft</span>
              </button>
            </div>
          )}

          {/* Top Header Card & Current Stage Stepper */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-indigo-600" />
                  <span>Step 4: Executive Payroll Authorization &amp; Approval Gateway</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Formal pre-disbursement sign-off. Authorizes company bank transfer and cash salary payments.
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full font-bold text-xs uppercase ${getPayrollStatusPillClass(currentPeriod?.status, true)}`}
              >
                Approval State: {formatStatusLabel(currentPeriod?.status || 'REVIEW')}
              </span>
            </div>

            {/* Stepper with clear descriptive labels */}
            <div className="flex items-center justify-between max-w-2xl mx-auto py-2">
              <div className="flex flex-col items-center">
                <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  ✓
                </div>
                <span className="text-xs font-semibold text-slate-800 mt-2">1. Draft &amp; Calculated</span>
                <span className="text-[10px] text-slate-400">Batches Posted</span>
              </div>
              <div className="flex-1 h-1 bg-emerald-200 mx-2" />
              <div className="flex flex-col items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${
                    currentPeriod?.status === 'APPROVAL_PENDING' || isPayrollAuthorized(currentPeriod?.status)
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-indigo-600 text-white'
                  }`}
                >
                  {isPayrollAuthorized(currentPeriod?.status) ? '✓' : '2'}
                </div>
                <span className="text-xs font-semibold text-slate-800 mt-2">2. Review &amp; Audited</span>
                <span className="text-[10px] text-slate-400">HR &amp; Tax Audit</span>
              </div>
              <div
                className={`flex-1 h-1 mx-2 ${
                  isPayrollAuthorized(currentPeriod?.status)
                    ? 'bg-emerald-200'
                    : 'bg-slate-200'
                }`}
              />
              <div className="flex flex-col items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${
                    isPayrollAuthorized(currentPeriod?.status)
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : currentPeriod?.status === 'APPROVAL_PENDING'
                      ? 'bg-amber-500 text-white animate-pulse'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {isPayrollAuthorized(currentPeriod?.status) ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    '3'
                  )}
                </div>
                <span className="text-xs font-semibold text-slate-800 mt-2">3. Executive Approval</span>
                <span className="text-[10px] text-slate-400">Disbursement Sign-Off</span>
              </div>
            </div>
          </div>

          {/* FINANCIAL AUTHORIZATION DOSSIER (Transparent Salary Figures) */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-xl p-6 text-white shadow-lg space-y-5">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-700/80 pb-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                  Financial Authorization Dossier
                </span>
                <h4 className="text-xl font-bold text-white mt-0.5">
                  Total Disbursable Net Payroll: Rs. {Math.round(totalNet).toLocaleString()}
                </h4>
                <p className="text-xs text-slate-300 mt-1">
                  For {currentPeriod?.periodName || 'Active Period'} &bull; Calculated for {totalHeadcount} employees across {deptBreakdown.length} operating departments.
                </p>
              </div>

              {/* Status Badge */}
              <div>
                {(() => {
                  const badge = getPayrollApprovalDossierBadge(currentPeriod?.status);
                  return badge.tone === 'emerald' ? (
                    <div className="px-4 py-2 bg-emerald-500/20 border border-emerald-400 text-emerald-300 rounded-lg text-xs font-bold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>{badge.label}</span>
                    </div>
                  ) : (
                    <div className="px-4 py-2 bg-amber-500/20 border border-amber-400 text-amber-300 rounded-lg text-xs font-bold flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-400" />
                      <span>{badge.label}</span>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Figures Breakdown Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white/5 border border-white/10 rounded-lg p-3">
                <span className="text-[11px] text-slate-400 block uppercase">Gross Liability</span>
                <span className="text-lg font-bold font-mono text-white mt-1 block">
                  Rs. {Math.round(totalGross).toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400">Basic: Rs. {Math.round(totalBasic).toLocaleString()}</span>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-lg p-3">
                <span className="text-[11px] text-slate-400 block uppercase">Total Deductions</span>
                <span className="text-lg font-bold font-mono text-rose-300 mt-1 block">
                  Rs. {Math.round(totalDeductions).toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400">Income Tax: Rs. {Math.round(totalTax).toLocaleString()}</span>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-lg p-3">
                <span className="text-[11px] text-slate-400 block uppercase">Bank Transfer Payout</span>
                <span className="text-lg font-bold font-mono text-emerald-300 mt-1 block">
                  Rs. {Math.round(totalBank).toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400">{bankCount} Accounts Scheduled</span>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-lg p-3">
                <span className="text-[11px] text-slate-400 block uppercase">Cash In Hand Payout</span>
                <span className="text-lg font-bold font-mono text-amber-300 mt-1 block">
                  Rs. {Math.round(totalCash).toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400">{cashCount} Staff Envelopes</span>
              </div>
            </div>
          </div>

          {/* Pre-Disbursement Compliance Checklist */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Pre-Disbursement Audit Checklist</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Attendance &amp; Penalties Audited</strong>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Biometric logs, leave records, and unpaid absences reconciled against active shifts.
                  </p>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">FBR Income Tax Compliance</strong>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Withholding tax calculated per active fiscal tax slabs with approved exemptions applied.
                  </p>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Loan &amp; Advance Amortizations</strong>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Scheduled monthly loan installments deducted and reconciled against employee ledgers.
                  </p>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">100% Split Payment Balanced</strong>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Online bank transfer (Rs. {Math.round(totalBank).toLocaleString()}) + Cash (Rs. {Math.round(totalCash).toLocaleString()}) equals Total Net.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Department-Wise Disbursable Breakdown Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-600" />
                  <span>Departmental Authorization Breakdown</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Itemized headcount and liability distribution across all operating units.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600">
                {deptBreakdown.length} Departments
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase">
                    <th className="py-2.5 px-4">Department</th>
                    <th className="py-2.5 px-3 text-center">Headcount</th>
                    <th className="py-2.5 px-4 text-right">Gross Salary</th>
                    <th className="py-2.5 px-4 text-right text-rose-700">Total Deductions</th>
                    <th className="py-2.5 px-4 text-right font-bold text-emerald-700">Net Disbursable</th>
                    <th className="py-2.5 px-4 text-right text-indigo-700">Bank Transfer</th>
                    <th className="py-2.5 px-4 text-right text-amber-700">Cash Payout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deptBreakdown.map((d) => (
                    <tr key={d.dept} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-semibold text-slate-800">{d.dept}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-600">{d.count}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-700">Rs. {Math.round(d.gross).toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-rose-600">Rs. {Math.round(d.deductions).toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">Rs. {Math.round(d.net).toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-indigo-700">Rs. {Math.round(d.bank).toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-amber-700">Rs. {Math.round(d.cash).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-100/80 border-t-2 border-slate-300 font-bold text-xs text-slate-900">
                  <tr>
                    <td className="py-2.5 px-4 uppercase">Total Authorizable</td>
                    <td className="py-2.5 px-3 text-center font-mono">{totalHeadcount}</td>
                    <td className="py-2.5 px-4 text-right font-mono">Rs. {Math.round(totalGross).toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-rose-700">Rs. {Math.round(totalDeductions).toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-emerald-800">Rs. {Math.round(totalNet).toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-indigo-800">Rs. {Math.round(totalBank).toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-amber-800">Rs. {Math.round(totalCash).toLocaleString()}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Collapsible Employee Audit Ledger in Step 4 */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => setShowEmployeeAuditListInApproval(!showEmployeeAuditListInApproval)}
              className="w-full px-5 py-3.5 bg-slate-50 hover:bg-slate-100 flex justify-between items-center text-left transition-colors"
            >
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Inspect Individual Employee Net Amounts ({employees.length} records)
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600">
                <span>{showEmployeeAuditListInApproval ? 'Collapse Ledger' : 'Expand Ledger'}</span>
                {showEmployeeAuditListInApproval ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </div>
            </button>

            {showEmployeeAuditListInApproval && (
              <div className="p-4 border-t border-slate-200">
                <div className="max-h-80 overflow-y-auto custom-scrollbar">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 sticky top-0 text-[11px] font-semibold text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">Employee</th>
                        <th className="py-2 px-3">Department</th>
                        <th className="py-2 px-3 text-right">Gross</th>
                        <th className="py-2 px-3 text-right text-rose-700">Deductions</th>
                        <th className="py-2 px-3 text-right font-bold text-emerald-700">Net Salary</th>
                        <th className="py-2 px-3 text-right text-indigo-700">Bank Transfer</th>
                        <th className="py-2 px-3 text-right text-amber-700">Cash Payable</th>
                        <th className="py-2 px-3 text-right">Drilldown</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {employees.map((emp) => {
                        const isNeg = Number(emp.netSalary || 0) < 0 || emp.isNegativeSalary;
                        return (
                          <tr
                            key={emp.id}
                            className={`hover:bg-slate-50 ${
                              isNeg ? 'bg-rose-50/80 border-l-4 border-l-rose-500' : ''
                            }`}
                          >
                            <td className="py-2 px-3 font-semibold text-slate-800">
                              {emp.employeeName}
                              <span className="block text-[10px] text-slate-400 font-mono">{emp.employeeCode}</span>
                              {isNeg && (
                                <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 bg-rose-100 text-rose-950 font-bold rounded border border-rose-300 mt-0.5">
                                  <AlertOctagon className="w-2.5 h-2.5 text-rose-600" /> Negative Net Pay ({Math.round(Number(emp.netSalary || 0)).toLocaleString()})
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-600">{emp.departmentName}</td>
                            <td className="py-2 px-3 text-right font-mono text-slate-700">Rs. {getGrossPay(emp).toLocaleString()}</td>
                            <td className="py-2 px-3 text-right font-mono text-rose-600">Rs. {Number(emp.totalDeductions || 0).toLocaleString()}</td>
                            <td
                              className={`py-2 px-3 text-right font-mono font-bold ${
                                isNeg
                                  ? 'text-rose-700 bg-rose-100/90 rounded border border-rose-300'
                                  : 'text-emerald-700'
                              }`}
                            >
                              Rs. {Math.round(Number(emp.netSalary || 0)).toLocaleString()}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-indigo-700">Rs. {Math.round(Number(emp.bankTransferPayable || 0)).toLocaleString()}</td>
                            <td className="py-2 px-3 text-right font-mono text-amber-700">Rs. {Math.round(Number(emp.cashSalaryPayable || 0)).toLocaleString()}</td>
                            <td className="py-2 px-3 text-right">
                              <button
                                onClick={() => handleOpenDrilldown(emp.id)}
                                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                              >
                                Inspect
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Decision Gate Action Controls (Transparent & Never Blind) */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Executive Decision &amp; Action Gateway
            </h4>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              <button
                onClick={() => setActiveTab('review')}
                className="px-4 py-2.5 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all w-full sm:w-auto justify-center"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>← Back to Review &amp; Audit (Step 3)</span>
              </button>

              <div className="flex flex-wrap items-center justify-end gap-3 w-full sm:w-auto">
                {/* When NOT approved */}
                {!isPayrollAuthorized(currentPeriod?.status) && (
                  <>
                    <button
                      onClick={() => openActionModal('REJECT_TO_DRAFT')}
                      className="px-4 py-2.5 border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs"
                      title="Reset batch and return to draft so attendance/loans can be edited"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reject &amp; Reset to Draft</span>
                    </button>

                    <button
                      onClick={() => openActionModal('REJECT')}
                      className="px-4 py-2.5 border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs"
                      title="Send back to review step for HR corrections"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject &amp; Return to Review</span>
                    </button>

                    <button
                      onClick={() => openActionModal('APPROVE')}
                      disabled={negativeOfficialEmployees.length > 0}
                      className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold flex items-center gap-2 transition-all shadow-md"
                      title={
                        negativeOfficialEmployees.length > 0
                          ? 'Cannot approve: cycle contains negative net pay employees. Reset to draft to fix.'
                          : 'Authorize & approve payroll run'
                      }
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Authorize &amp; Approve Payroll Run</span>
                    </button>
                  </>
                )}

                {/* When APPROVED */}
                {currentPeriod?.status === 'APPROVED' && (
                  <>
                    <button
                      onClick={() => openActionModal('REVOKE_APPROVAL')}
                      className="px-4 py-2.5 border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs"
                      title="Catch an error before final lock? Revoke approval to return to review/draft"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Revoke Approval (Return to Review)</span>
                    </button>

                    <button
                      onClick={() => setActiveTab('final')}
                      className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold flex items-center gap-2 transition-all shadow-md"
                    >
                      <Lock className="w-4 h-4" />
                      <span>Proceed to Final Lock &amp; Slips (Step 5) &rarr;</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
        )
      )}

      {/* TAB 5: FINAL PAYROLL LOCK */}
      {activeTab === 'final' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Lock className="w-5 h-5 text-purple-600" /> Final Payroll Lock & Immutable History
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Finalizing locks historical compensation, issues permanent salary slips, and prepares the bank payout batch.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
            <h4 className="font-semibold text-slate-800 text-sm">Integrity & Audit Safeguards</h4>
            <ul className="text-xs text-slate-600 space-y-2 list-disc pl-5">
              <li>
                <strong>No Permanent Overwrites:</strong> Once finalized, calculation components cannot be modified directly.
              </li>
              <li>
                <strong>Salary Slips Generation:</strong> An immutable snapshot of individual employee payslips is generated.
              </li>
              <li>
                <strong>Controlled Reopening:</strong> Unlocking a finalized period requires an executive reason and logs a high-severity audit record.
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-slate-100">
            {negativeOfficialEmployees.length > 0 && (
              <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-4 mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-bold text-rose-950">
                      Finalization Blocked — Negative Net Salary Found ({negativeOfficialEmployees.length} Employee(s))
                    </h4>
                    <p className="text-xs text-rose-800 mt-1">
                      Payroll finalization requires non-negative net salaries. {negativeOfficialEmployees.map(e => `${e.employeeName} (${e.employeeCode}: Rs. ${Number(e.netSalary).toLocaleString()})`).join(', ')} have deductions exceeding gross earnings.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setActiveTab('approval')}
                    className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold"
                  >
                    Go to Step 4 (Revoke / Reset)
                  </button>
                  <button
                    onClick={() => openActionModal('REJECT_TO_DRAFT')}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset to Draft
                  </button>
                </div>
              </div>
            )}

            {currentPeriod?.status !== 'FINALIZED' && currentPeriod?.status !== 'PAID' && currentPeriod?.status !== 'CLOSED' ? (
              <button
                onClick={handleFinalizePayroll}
                disabled={currentPeriod?.status !== 'APPROVED' || negativeOfficialEmployees.length > 0}
                className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-lg text-sm font-bold shadow-xs flex items-center gap-2"
                title={negativeOfficialEmployees.length > 0 ? "Cannot finalize: negative net pay detected" : undefined}
              >
                <Lock className="w-4 h-4" /> Finalize & Lock Payroll Period
              </button>
            ) : currentPeriod?.status === 'CLOSED' || currentPeriod?.operationalStatus === 'CLOSED' ? (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 w-full bg-slate-50 border border-slate-200 p-4 rounded-xl">
                <div className="flex items-center gap-2 text-slate-700 font-bold text-sm">
                  <Lock className="w-5 h-5 text-rose-600 shrink-0" />
                  <span>Month is CLOSED & LOCKED: Attendance and payroll records are sealed against changes.</span>
                </div>
                <button
                  onClick={() => setIsReopenModalOpen(true)}
                  className="border border-rose-300 text-rose-700 hover:bg-rose-50 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5" /> Reopen...
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-4 w-full">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-purple-50 border border-purple-200 p-4 rounded-xl">
                  <div>
                    <span className="flex items-center gap-2 text-purple-900 font-bold text-sm">
                      <CheckCircle2 className="w-5 h-5 text-purple-600" /> Period finalized and official salary slips published.
                    </span>
                    <p className="text-xs text-purple-700 mt-1">
                      Ready to close this month? Executing Integrated Month Closing locks attendance and opens the next sequential month.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={downloadingJvExcel || !currentPeriod?.id}
                      onClick={async () => {
                        if (!currentPeriod?.id) return;
                        try {
                          setDownloadingJvExcel(true);
                          const res = await authFetch(`/api/accounting/journal-voucher/${currentPeriod.id}/excel`);
                          if (!res.ok) {
                            const errJson = await res.json().catch(() => ({}));
                            setProcessingResult(errJson.error || 'Failed to download Accounting JV Excel.');
                            return;
                          }
                          const blob = await res.blob();
                          const url = window.URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          const safeName = String(currentPeriod.periodName || currentPeriod.salaryMonth || 'Month').replace(/[^A-Za-z0-9_-]/g, '_');
                          a.download = `Payroll_JV_${safeName}.xlsx`;
                          document.body.appendChild(a);
                          a.click();
                          window.setTimeout(() => {
                            a.remove();
                            window.URL.revokeObjectURL(url);
                          }, 1500);
                        } catch (err: any) {
                          setProcessingResult(err?.message || 'Error downloading Accounting JV Excel.');
                        } finally {
                          setDownloadingJvExcel(false);
                        }
                      }}
                      className="bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-3.5 py-2 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                      title="Download Monthly Balanced Journal Voucher Excel for NetSol Financials and Universal Accounting"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-200" />{' '}
                      {downloadingJvExcel ? 'Exporting JV...' : 'Accounting JV (Excel)'}
                    </button>
                    <button
                      onClick={handleInitiateMonthClosing}
                      className="bg-slate-900 hover:bg-black text-white px-4 py-2 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all"
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-400" /> Close Payroll Month
                    </button>
                    <button
                      onClick={() => setIsReopenModalOpen(true)}
                      className="border border-rose-300 text-rose-700 hover:bg-rose-50 px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Unlock className="w-3.5 h-3.5" /> Reopen...
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: CREATE PERIOD */}
      <Modal isOpen={isPeriodModalOpen} onClose={() => setIsPeriodModalOpen(false)} title="Define New Payroll Period">
        <form onSubmit={handleCreatePeriod} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Period Name *</label>
              <input
                type="text"
                required
                value={newPeriodForm.periodName}
                onChange={(e) => setNewPeriodForm({ ...newPeriodForm, periodName: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Salary Month *</label>
              <input
                type="month"
                required
                value={newPeriodForm.salaryMonth}
                onChange={(e) => setNewPeriodForm({ ...newPeriodForm, salaryMonth: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={newPeriodForm.startDate}
                onChange={(e) => setNewPeriodForm({ ...newPeriodForm, startDate: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">End Date *</label>
              <input
                type="date"
                required
                value={newPeriodForm.endDate}
                onChange={(e) => setNewPeriodForm({ ...newPeriodForm, endDate: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Cutoff Date *</label>
              <input
                type="date"
                required
                value={newPeriodForm.cutoffDate}
                onChange={(e) => setNewPeriodForm({ ...newPeriodForm, cutoffDate: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Remarks</label>
            <input
              type="text"
              value={newPeriodForm.remarks}
              onChange={(e) => setNewPeriodForm({ ...newPeriodForm, remarks: e.target.value })}
              className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsPeriodModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium shadow-xs"
            >
              Save Period
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: DRILLDOWN COMPONENT BREAKDOWN */}
      <Modal isOpen={isDrilldownOpen} onClose={() => setIsDrilldownOpen(false)} title="Employee Salary Calculation Breakdown">
        {drilldownData && (
          <div className="space-y-4">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-3">
              <div>
                <h4 className="font-bold text-slate-900">{drilldownData.employee?.fullName}</h4>
                <span className="text-xs text-slate-500 font-mono">
                  {drilldownData.employee?.employeeId} • {drilldownData.period?.periodName}
                </span>
              </div>
              <div className="flex items-center gap-5 text-right">
                <div>
                  <span className="text-xs text-slate-500 block">Gross Earnings</span>
                  <span className="text-sm font-bold text-slate-900 font-mono">
                    Rs. {getGrossPay(drilldownData.result).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Total Deductions (-)</span>
                  <span className="text-sm font-bold text-rose-600 font-mono">
                    -Rs. {Number(drilldownData.result?.totalDeductions || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Take-Home Net Salary</span>
                  <span className="text-xl font-bold text-emerald-700 font-mono">
                    Rs. {Number(drilldownData.result?.netSalary).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Split Payment Allocation & Tax Basis Overview */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Payment Split Card */}
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1.5">
                <span className="text-[10px] font-bold text-amber-900 uppercase flex items-center gap-1">
                  <Banknote className="w-3.5 h-3.5 text-amber-700" /> Payment Split Allocation
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Cash Portion</span>
                    <strong className="text-amber-800 font-mono text-sm">
                      Rs. {Number(drilldownData.result?.cashSalaryPayable || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Online Bank Transfer</span>
                    <strong className="text-indigo-800 font-mono text-sm">
                      Rs. {Number(drilldownData.result?.bankTransferPayable || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                </div>
                <div className="text-[11px] text-amber-900 pt-1 border-t border-amber-200/60 font-medium">
                  Reconciliation: Rs. {Number(drilldownData.result?.cashSalaryPayable || 0).toLocaleString()} + Rs. {Number(drilldownData.result?.bankTransferPayable || 0).toLocaleString()} = Rs. {Number(drilldownData.result?.netSalary || 0).toLocaleString()}
                </div>
              </div>

              {/* Tax Basis Card */}
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5">
                <span className="text-[10px] font-bold text-emerald-950 uppercase flex items-center gap-1">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-700" /> Taxable Salary Basis
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Approved Tax-Exempt Cash</span>
                    <strong className="text-emerald-800 font-mono text-sm">
                      Rs. {Number(drilldownData.result?.approvedTaxExemptAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Final Taxable Basis</span>
                    <strong className="text-slate-900 font-mono text-sm">
                      Rs. {Number(drilldownData.result?.finalTaxableIncome || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                </div>
                <div className="text-[10px] text-emerald-900 pt-1 border-t border-emerald-200/60 truncate">
                  Audit: {drilldownData.result?.taxExemptionAudit || 'Standard taxation rules apply.'}
                </div>
              </div>
            </div>

            {/* Fuel Allowance Calculation Card if present */}
            {drilldownData.components?.some((c: any) =>
              ['FUEL_ALLOWANCE', 'FUEL', 'FUEL_ALW'].includes(String(c.componentCode || '').toUpperCase().trim()) ||
              String(c.componentName || '').toUpperCase().trim() === 'FUEL ALLOWANCE'
            ) && (
              <div className="p-3 bg-linear-to-r from-emerald-50 to-teal-50 border border-emerald-300 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-emerald-950 uppercase flex items-center gap-1">
                  <Fuel className="w-3.5 h-3.5 text-emerald-700" /> Fuel Allowance Calculation Breakdown
                </span>
                {drilldownData.components
                  ?.filter((c: any) =>
                    ['FUEL_ALLOWANCE', 'FUEL', 'FUEL_ALW'].includes(String(c.componentCode || '').toUpperCase().trim()) ||
                    String(c.componentName || '').toUpperCase().trim() === 'FUEL ALLOWANCE'
                  )
                  .map((fc: any) => (
                    <div key={fc.id} className="text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-700 font-medium">{fc.calculationExplanation}</span>
                        <strong className="text-emerald-800 font-mono text-sm">
                          Rs. {Number(fc.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </strong>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono block mt-0.5">
                        Basis: {fc.calculationBasis || 'Monthly quota × fuel rate × payable days / calendar days'}
                      </span>
                    </div>
                  ))}
              </div>
            )}

            <div className="max-h-[360px] overflow-y-auto custom-scrollbar border rounded-lg border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Component</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Explanation</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {drilldownData.components?.map((c: any) => (
                    <tr key={c.id}>
                      <td className="py-2 px-3 font-semibold text-slate-800">{c.componentName}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            c.componentType === 'EARNING'
                              ? 'bg-emerald-50 text-emerald-700'
                              : c.componentType === 'DEDUCTION'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-purple-50 text-purple-700'
                          }`}
                        >
                          {formatComponentTypeLabel(c.componentType)}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-500">{c.calculationExplanation}</td>
                      {(() => {
                        const rawAmt = Number(c.amount || 0);
                        const isNegDeduction = c.componentType === 'DEDUCTION' && rawAmt < 0;
                        const isNegEarning = c.componentType === 'EARNING' && rawAmt < 0;
                        const colorClass = isNegDeduction
                          ? 'text-emerald-700'
                          : isNegEarning
                          ? 'text-rose-700'
                          : c.componentType === 'EARNING'
                          ? 'text-emerald-700'
                          : c.componentType === 'DEDUCTION'
                          ? 'text-rose-700'
                          : 'text-purple-700';
                        const sign =
                          c.componentType === 'DEDUCTION'
                            ? rawAmt < 0
                              ? '+'
                              : '-'
                            : rawAmt < 0
                            ? '-'
                            : '';
                        return (
                          <td className={`py-2 px-3 text-right font-bold ${colorClass}`}>
                            {sign}Rs. {Math.abs(rawAmt).toLocaleString()}
                          </td>
                        );
                      })()}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: CONTROLLED REOPENING */}
      <Modal isOpen={isReopenModalOpen} onClose={() => setIsReopenModalOpen(false)} title="Controlled Reopening Authorization">
        <form onSubmit={handleReopenPayroll} className="space-y-4">
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 text-xs leading-relaxed">
            <strong>Warning:</strong> Reopening an authorized finalized payroll period will mark all calculated payslips back to
            DRAFT and create an auditable security entry in the system audit logs.
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
              Required Detailed Justification (Min 10 characters) *
            </label>
            <textarea
              required
              rows={3}
              minLength={10}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="e.g. Correcting retroactive increment arrears for 5 engineering staff approved by CFO."
              className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsReopenModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-semibold shadow-xs"
            >
              Confirm Reopen
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: INTEGRATED PAYROLL MONTH CLOSING */}
      <Modal
        isOpen={isCloseMonthModalOpen}
        onClose={() => {
          setIsCloseMonthModalOpen(false);
          setClosingPreflight(null);
        }}
        title={`Integrated Payroll Month Closing: ${currentPeriod?.periodName || ''}`}
      >
        {closingPreflightLoading ? (
          <div className="py-12 flex flex-col items-center justify-center space-y-3">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
            <div className="text-xs font-semibold text-slate-600">
              Evaluating sequential order and attendance records...
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirmMonthClosing} className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg text-xs space-y-1">
              <div className="flex justify-between items-center">
                <span className="font-semibold text-slate-500">Period Sequence:</span>
                <span className="font-bold text-slate-900">
                  Month #{currentPeriod?.sequenceNumber} ({currentPeriod?.salaryMonth})
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-semibold text-slate-500">Operational Transition:</span>
                <span className="font-bold text-emerald-700">
                  OPEN ➔ <span className="text-rose-700">CLOSED (Locked)</span>
                </span>
              </div>
            </div>

            {/* Next Month Banner */}
            {closingPreflight?.nextPeriodToOpen && (
              <div className="p-3 bg-gradient-to-r from-indigo-50 to-emerald-50 rounded-lg border border-indigo-200 text-xs">
                <div className="font-bold text-indigo-950 flex items-center gap-1.5">
                  <Unlock className="w-4 h-4 text-emerald-600" />
                  <span>Automatic Next Month Activation</span>
                </div>
                <div className="text-[11px] text-indigo-900 mt-1">
                  Month #{closingPreflight.nextPeriodToOpen.sequenceNumber} (
                  {closingPreflight.nextPeriodToOpen.periodName}) will be automatically opened as the new
                  active operational month for attendance and payroll.
                </div>
              </div>
            )}

            {/* Attendance Auto-Locking Alert */}
            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-emerald-950">Automatic Attendance Sealing</div>
                <div className="text-[11px] text-emerald-900 mt-0.5">
                  All {closingPreflight?.attendanceRecordsCount || 0} daily attendance logs in this period will
                  be locked against modifications, regularizations, and raw punch uploads.
                </div>
              </div>
            </div>

            {/* Blockers Alert if any */}
            {closingPreflight && !closingPreflight.canClose && (
              <div className="p-3 bg-rose-50 border border-rose-300 rounded-lg text-xs text-rose-800 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-rose-900">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>Cannot Close Month</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                  {closingPreflight.blockers.map((b: string, i: number) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Closing Certification & Remarks
              </label>
              <textarea
                required
                rows={2}
                placeholder="e.g. Month finalized, statutory taxes reconciled, attendance verified."
                value={closingRemarks}
                onChange={(e) => setClosingRemarks(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t">
              <button
                type="button"
                onClick={() => setIsCloseMonthModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!closingPreflight?.canClose || closingSubmitting}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 ${
                  closingPreflight?.canClose
                    ? 'bg-slate-900 hover:bg-black text-white'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                {closingSubmitting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span>Confirm Integrated Month Close & Lock Attendance</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL: WORKFLOW APPROVAL / REJECTION / RESET DECISION GATE */}
      <Modal
        isOpen={isActionModalOpen}
        onClose={() => {
          if (!actionSubmitting) {
            setIsActionModalOpen(false);
            setPendingAction(null);
            setActionComments('');
          }
        }}
        title={
          pendingAction === 'APPROVE'
            ? 'Executive Payroll Authorization Sign-Off'
            : pendingAction === 'REJECT_TO_DRAFT'
            ? 'Reject Payroll & Reset to Draft'
            : pendingAction === 'REJECT'
            ? 'Reject & Return to Review'
            : pendingAction === 'REVOKE_APPROVAL'
            ? 'Revoke Executive Approval'
            : 'Submit for Executive Authorization'
        }
      >
        <div className="space-y-4">
          {/* Warning / Informational Alert Box based on Action */}
          {pendingAction === 'APPROVE' && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-950 text-xs leading-relaxed space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Executive Sign-Off Authorization</span>
              </div>
              <p>
                By approving this payroll cycle, you authorize the company to disburse <strong>Rs. {Math.round(totalNet).toLocaleString()}</strong> across {totalHeadcount} employees (Bank: Rs. {Math.round(totalBank).toLocaleString()}, Cash: Rs. {Math.round(totalCash).toLocaleString()}).
              </p>
            </div>
          )}

          {pendingAction === 'REJECT_TO_DRAFT' && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-950 text-xs leading-relaxed space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-rose-900">
                <RotateCcw className="w-4 h-4 text-rose-600" />
                <span>Resetting Official Batch to Draft Mode</span>
              </div>
              <p>
                This action will send the cycle back to <strong>Draft Payroll (Step 2)</strong>. It unposts the batches so you can adjust attendance, edit loan deductions, add allowances, and recalculate cleanly.
              </p>
            </div>
          )}

          {pendingAction === 'REJECT' && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-950 text-xs leading-relaxed space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Returning to Review &amp; Audit (Step 3)</span>
              </div>
              <p>
                The cycle will be placed back into Review status for internal audit verification.
              </p>
            </div>
          )}

          {pendingAction === 'REVOKE_APPROVAL' && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-950 text-xs leading-relaxed space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-amber-900">
                <RotateCcw className="w-4 h-4 text-amber-600" />
                <span>Revoking Executive Approval</span>
              </div>
              <p>
                Caught an error or exception? Revoking approval clears the authorization signature and returns the cycle to Review, allowing corrections before final lock.
              </p>
            </div>
          )}

          {pendingAction === 'SUBMIT_FOR_APPROVAL' && (
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-indigo-950 text-xs leading-relaxed space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-indigo-900">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                <span>Submitting for Executive Authorization</span>
              </div>
              <p>
                The reviewed ledger of {totalHeadcount} employees with net payable Rs. {Math.round(totalNet).toLocaleString()} will be forwarded to executive leadership for sign-off.
              </p>
            </div>
          )}

          {/* Audit Metrics Summary in Modal */}
          <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg text-xs space-y-1">
            <div className="flex justify-between items-center text-slate-600">
              <span>Payroll Period:</span>
              <strong className="text-slate-900 font-semibold">{currentPeriod?.periodName}</strong>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Total Disbursable Net:</span>
              <strong className="text-emerald-700 font-mono font-bold">Rs. {Math.round(totalNet).toLocaleString()}</strong>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Headcount:</span>
              <strong className="text-slate-800 font-mono">{totalHeadcount} staff ({bankCount} Bank, {cashCount} Cash)</strong>
            </div>
          </div>

          {/* Remarks/Justification Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {pendingAction === 'REJECT_TO_DRAFT' || pendingAction === 'REJECT' || pendingAction === 'REVOKE_APPROVAL'
                ? 'Required Reason / Correction Instructions *'
                : 'Executive Remarks / Notes (Optional)'}
            </label>
            <textarea
              rows={3}
              required={pendingAction === 'REJECT_TO_DRAFT' || pendingAction === 'REJECT' || pendingAction === 'REVOKE_APPROVAL'}
              value={actionComments}
              onChange={(e) => setActionComments(e.target.value)}
              placeholder={
                pendingAction === 'REJECT_TO_DRAFT'
                  ? 'e.g. Recalculate overtime for maintenance department; adjust unpaid leave.'
                  : pendingAction === 'REVOKE_APPROVAL'
                  ? 'e.g. Hold disbursement for audit review of loan deduction.'
                  : pendingAction === 'APPROVE'
                  ? 'e.g. Verified against bank balance and approved for release.'
                  : 'Enter audit comments or instructions...'
              }
              className="w-full text-xs border border-slate-300 rounded-lg p-2.5 focus:ring-2 focus:ring-indigo-500 bg-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t">
            <button
              type="button"
              disabled={actionSubmitting}
              onClick={() => {
                setIsActionModalOpen(false);
                setPendingAction(null);
                setActionComments('');
              }}
              className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                actionSubmitting ||
                ((pendingAction === 'REJECT_TO_DRAFT' || pendingAction === 'REJECT' || pendingAction === 'REVOKE_APPROVAL') &&
                  actionComments.trim().length < 3)
              }
              onClick={() => {
                if (pendingAction) {
                  handleApprovalAction(pendingAction, actionComments);
                }
              }}
              className={`px-5 py-2 rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 ${
                actionSubmitting ||
                ((pendingAction === 'REJECT_TO_DRAFT' || pendingAction === 'REJECT' || pendingAction === 'REVOKE_APPROVAL') &&
                  actionComments.trim().length < 3)
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : pendingAction === 'APPROVE'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : pendingAction === 'REJECT_TO_DRAFT' || pendingAction === 'REJECT'
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : pendingAction === 'REVOKE_APPROVAL'
                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }`}
            >
              {actionSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {pendingAction === 'APPROVE'
                  ? 'Confirm & Authorize Payroll'
                  : pendingAction === 'REJECT_TO_DRAFT'
                  ? 'Confirm Rejection to Draft'
                  : pendingAction === 'REJECT'
                  ? 'Return to Review'
                  : pendingAction === 'REVOKE_APPROVAL'
                  ? 'Confirm Revocation'
                  : 'Confirm & Forward'}
              </span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
