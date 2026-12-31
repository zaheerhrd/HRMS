import React, { useState, useEffect, useMemo } from 'react';
import {
  Calculator,
  Download,
  Printer,
  Trash2,
  Send,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  FileText,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Users,
  Search,
  Filter,
  Eye,
  Fuel,
  CreditCard,
  Building,
  Calendar,
  Layers,
  AlertCircle,
  ArrowRight,
  ShieldAlert,
  ChevronDown,
  Check,
  Play,
  AlertOctagon,
  PauseCircle,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate, formatDateTime } from '../../utils/dateUtils.ts';
import { formatStatusLabel, formatComponentTypeLabel } from '../../utils/uiLabels.ts';
import type {
  PayrollPeriod,
  DraftPayrollBatch,
  DraftPayrollEmployeeResult,
  DraftPayrollComponentResult,
  DraftPrecheckResult,
  PayrollExclusionType,
  PayrollPeriodExclusion,
  SalaryComponent,
} from '../../types/payroll.ts';
import {
  formatPayrollPeriodLabel,
  selectDefaultPayrollPeriod,
  sortPayrollPeriodsChronologically,
} from '../../types/payroll.ts';
import {
  buildPayrollComponentColumns,
  getBonusArrearsExcludingItemizedAdjustments,
  getGrossEarningsDisplayAmount,
  getOvertimeAmountIncludingItemizedAdjustments,
} from '../../utils/payrollComponentColumns.ts';
import {
  buildCalculationScopeLabel,
  filterEmployeesByCalculationScope,
  type PayrollCalculationScope,
  type PayrollCalculationScopeMode,
  type PayrollCombinationMatchLogic,
} from '../../utils/payrollCalculationScope.ts';

interface DraftPayrollViewProps {
  initialPeriodId?: string;
  onNavigateToOfficialReview?: (periodId: string) => void;
}

export const DraftPayrollView: React.FC<DraftPayrollViewProps> = ({
  initialPeriodId,
  onNavigateToOfficialReview,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  // Selected state
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(initialPeriodId || '');
  const [batches, setBatches] = useState<DraftPayrollBatch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [activeBatchDetails, setActiveBatchDetails] = useState<{
    batch: DraftPayrollBatch;
    staleness: { isStale: boolean; reasons: string[] };
    previousPeriod: { id: string; periodName: string; salaryMonth: string } | null;
    employees: DraftPayrollEmployeeResult[];
    heldEmployees?: PayrollPeriodExclusion[];
    systemComponents?: SalaryComponent[];
  } | null>(null);
  const [heldEmployees, setHeldEmployees] = useState<PayrollPeriodExclusion[]>([]);
  const [showHeldPanel, setShowHeldPanel] = useState<boolean>(true);
  const [companyEmployees, setCompanyEmployees] = useState<any[]>([]);
  const [companyEmployeesLoading, setCompanyEmployeesLoading] = useState<boolean>(false);

  // Loading states
  const [loading, setLoading] = useState<boolean>(true);
  const [calculating, setCalculating] = useState<boolean>(false);
  const [discarding, setDiscarding] = useState<boolean>(false);
  const [posting, setPosting] = useState<boolean>(false);

  // Precheck modal & calculation scope state
  const [isPrecheckModalOpen, setIsPrecheckModalOpen] = useState<boolean>(false);
  const [precheckData, setPrecheckData] = useState<DraftPrecheckResult | null>(null);
  const [precheckLoading, setPrecheckLoading] = useState<boolean>(false);
  const [precheckError, setPrecheckError] = useState<string | null>(null);
  const [calcNotes, setCalcNotes] = useState<string>('');
  const [calcScopeMode, setCalcScopeMode] = useState<PayrollCalculationScopeMode>('ALL');
  const [calcComboLogic, setCalcComboLogic] = useState<PayrollCombinationMatchLogic>('ALL');
  const [scopeDeptIds, setScopeDeptIds] = useState<string[]>([]);
  const [scopeCategoryIds, setScopeCategoryIds] = useState<string[]>([]);
  const [scopeEmpTypeIds, setScopeEmpTypeIds] = useState<string[]>([]);
  const [scopeCostCentreIds, setScopeCostCentreIds] = useState<string[]>([]);
  const [scopeSectionIds, setScopeSectionIds] = useState<string[]>([]);
  const [scopeEmployeeIds, setScopeEmployeeIds] = useState<string[]>([]);
  const [scopeEmpSearch, setScopeEmpSearch] = useState<string>('');

  // Quick row & multi-row recalculation state
  const [selectedDraftEmpIds, setSelectedDraftEmpIds] = useState<string[]>([]);
  const [recalculatingEmpId, setRecalculatingEmpId] = useState<string | null>(null);

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterDepartment, setFilterDepartment] = useState<string>('ALL');
  const [filterPaymentMethod, setFilterPaymentMethod] = useState<string>('ALL');
  const [filterException, setFilterException] = useState<string>('ALL'); // ALL, EXCEPTIONS, WARNINGS, CLEAN, VARIANCE

  // Drilldown modal
  const [drilldownEmpResult, setDrilldownEmpResult] = useState<DraftPayrollEmployeeResult | null>(null);
  const [drilldownComponents, setDrilldownComponents] = useState<DraftPayrollComponentResult[]>([]);
  const [isDrilldownModalOpen, setIsDrilldownModalOpen] = useState<boolean>(false);
  const [drilldownLoading, setDrilldownLoading] = useState<boolean>(false);
  const [confirmRemoveAdjId, setConfirmRemoveAdjId] = useState<string | null>(null);
  const [removingAdjId, setRemovingAdjId] = useState<string | null>(null);
  const [drilldownNotice, setDrilldownNotice] = useState<{
    type: 'success' | 'error';
    message: string;
    showRecalculate?: boolean;
  } | null>(null);

  // Individual Draft Slip Modal
  const [draftSlipResult, setDraftSlipResult] = useState<DraftPayrollEmployeeResult | null>(null);
  const [draftSlipComponents, setDraftSlipComponents] = useState<DraftPayrollComponentResult[]>([]);
  const [isDraftSlipModalOpen, setIsDraftSlipModalOpen] = useState<boolean>(false);

  // Discard Modal
  const [isDiscardModalOpen, setIsDiscardModalOpen] = useState<boolean>(false);
  const [discardReason, setDiscardReason] = useState<string>('');

  // Confirm & Post Modal
  const [isPostModalOpen, setIsPostModalOpen] = useState<boolean>(false);
  const [postAcknowledge, setPostAcknowledge] = useState<boolean>(false);
  const [postNotes, setPostNotes] = useState<string>('');

  // Hold / Exclude Employee Modal & Actions
  const [isHoldModalOpen, setIsHoldModalOpen] = useState<boolean>(false);
  const [holdTargetEmpResult, setHoldTargetEmpResult] = useState<DraftPayrollEmployeeResult | null>(null);
  const [holdSelectedEmployeeId, setHoldSelectedEmployeeId] = useState<string>('');
  const [holdExclusionType, setHoldExclusionType] = useState<PayrollExclusionType>('LONG_ABSENCE');
  const [holdReason, setHoldReason] = useState<string>('');
  const [holdDeferLoans, setHoldDeferLoans] = useState<boolean>(false);
  const [holdingEmployee, setHoldingEmployee] = useState<boolean>(false);
  const [releasingExclusionId, setReleasingExclusionId] = useState<string | null>(null);
  const [holdModalError, setHoldModalError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Fetch all payroll periods for company
  const fetchPeriods = async () => {
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/periods${compParam}`);
      if (res.ok) {
        const data: PayrollPeriod[] = await res.json();
        const sorted = sortPayrollPeriodsChronologically(data);
        setPeriods(sorted);
        if (sorted.length > 0) {
          const currentExists =
            selectedPeriodId && sorted.some((p) => p.id === selectedPeriodId);
          if (!currentExists) {
            const defaultPeriod = selectDefaultPayrollPeriod(sorted, initialPeriodId);
            if (defaultPeriod) {
              setSelectedPeriodId(defaultPeriod.id);
            }
          }
        } else {
          setSelectedPeriodId('');
          setBatches([]);
          setSelectedBatchId('');
          setActiveBatchDetails(null);
          setHeldEmployees([]);
          setLoading(false);
        }
      }
    } catch (err) {
      console.error('Error fetching payroll periods:', err);
    }
  };

  // Fetch active payroll holds for period
  const fetchPeriodExclusions = async (periodId?: string) => {
    const targetPeriod = periodId || selectedPeriodId;
    if (!targetPeriod) return;
    try {
      const res = await authFetch(`/api/payroll/draft/exclusions?payrollPeriodId=${targetPeriod}`);
      if (res.ok) {
        const data: PayrollPeriodExclusion[] = await res.json();
        setHeldEmployees(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching payroll period exclusions:', err);
    }
  };

  // Fetch draft batches for selected period
  const fetchBatches = async (periodId?: string) => {
    const targetPeriod = periodId || selectedPeriodId;
    if (!targetPeriod) return;
    try {
      setLoading(true);
      setHeldEmployees([]);
      const res = await authFetch(`/api/payroll/draft/batches?payrollPeriodId=${targetPeriod}`);
      if (res.ok) {
        const data: DraftPayrollBatch[] = await res.json();
        setBatches(data);

        // Find current or first batch
        const currentBatch = data.find((b) => b.isCurrent && b.status !== 'DRAFT_DISCARDED') || data[0];
        if (currentBatch) {
          setSelectedBatchId(currentBatch.id);
          await fetchBatchDetails(currentBatch.id);
        } else {
          setSelectedBatchId('');
          setActiveBatchDetails(null);
          await fetchPeriodExclusions(targetPeriod);
        }
      }
    } catch (err) {
      console.error('Error fetching draft batches:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch full details of single batch
  const fetchBatchDetails = async (batchId: string) => {
    if (!batchId) return;
    try {
      const res = await authFetch(`/api/payroll/draft/batches/${batchId}`);
      if (res.ok) {
        const data = await res.json();
        setActiveBatchDetails(data);
        if (Array.isArray(data.heldEmployees)) {
          setHeldEmployees(data.heldEmployees);
        }
      }
    } catch (err) {
      console.error('Error fetching draft batch details:', err);
    }
  };

  const fetchEligibleCompanyEmployees = async () => {
    if (!selectedCompany?.id) return;
    try {
      setCompanyEmployeesLoading(true);
      const res = await authFetch(`/api/employees?companyId=${selectedCompany.id}&status=ACTIVE`);
      if (res.ok) {
        const data = await res.json();
        setCompanyEmployees(Array.isArray(data) ? data : data.employees || data.data || []);
      }
    } catch (err) {
      console.error('Error fetching active employees for hold modal:', err);
    } finally {
      setCompanyEmployeesLoading(false);
    }
  };

  const handleOpenHoldModal = (empResult?: DraftPayrollEmployeeResult) => {
    setHoldModalError(null);
    setActionBanner(null);
    if (empResult) {
      setHoldTargetEmpResult(empResult);
      setHoldSelectedEmployeeId(empResult.employeeId);
      const hasLoan = Number(empResult.loanDeduction || 0) > 0;
      const isLwpHeavy = Number(empResult.lwpDays || 0) >= 20;
      setHoldExclusionType(isLwpHeavy ? 'UNPAID_LEAVE' : 'LONG_ABSENCE');
      setHoldDeferLoans(hasLoan);
      setHoldReason('');
    } else {
      setHoldTargetEmpResult(null);
      setHoldSelectedEmployeeId('');
      setHoldExclusionType('LONG_ABSENCE');
      setHoldDeferLoans(false);
      setHoldReason('');
      fetchEligibleCompanyEmployees();
    }
    setIsHoldModalOpen(true);
  };

  const handleConfirmHoldEmployee = async () => {
    const targetEmpId = holdTargetEmpResult ? holdTargetEmpResult.employeeId : holdSelectedEmployeeId;
    if (!selectedPeriodId || !targetEmpId) {
      setHoldModalError('Please select an employee to hold from payroll.');
      return;
    }
    if (holdReason.trim().length < 3) {
      setHoldModalError('Please enter a brief reason (at least 3 characters) for audit purposes.');
      return;
    }

    try {
      setHoldingEmployee(true);
      setHoldModalError(null);
      const endpoint = activeBatch
        ? `/api/payroll/draft/batches/${activeBatch.id}/hold-employee`
        : '/api/payroll/draft/exclusions';
      const payload = activeBatch
        ? {
            employeeId: targetEmpId,
            exclusionType: holdExclusionType,
            reason: holdReason.trim(),
            deferLoans: holdDeferLoans,
          }
        : {
            payrollPeriodId: selectedPeriodId,
            employeeId: targetEmpId,
            exclusionType: holdExclusionType,
            reason: holdReason.trim(),
            deferLoans: holdDeferLoans,
          };

      const res = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setHoldModalError(data.error || 'Failed to hold employee from payroll.');
        return;
      }

      setIsHoldModalOpen(false);
      setHoldTargetEmpResult(null);
      setHoldSelectedEmployeeId('');
      setHoldReason('');
      if (Array.isArray(data.heldEmployees)) {
        setHeldEmployees(data.heldEmployees);
      }
      setShowHeldPanel(true);
      const heldName = holdTargetEmpResult?.employeeName || data.employee?.fullName || 'Employee';
      setActionBanner({
        type: 'success',
        message: `${heldName} placed on Payroll Hold for ${selectedPeriod?.periodName || 'this period'}. Employee remains Active in Daily Attendance & Leave.`,
      });

      if (activeBatch) {
        await fetchBatchDetails(activeBatch.id);
      } else {
        await fetchPeriodExclusions(selectedPeriodId);
      }
    } catch (err: any) {
      setHoldModalError(err?.message || 'Unexpected error holding employee.');
    } finally {
      setHoldingEmployee(false);
    }
  };

  const handleReleaseEmployeeHold = async (excl: PayrollPeriodExclusion) => {
    try {
      setReleasingExclusionId(excl.id);
      setActionBanner(null);
      const res = await authFetch(`/api/payroll/draft/exclusions/${excl.id}/release`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setActionBanner({
          type: 'error',
          message: data.error || 'Failed to release employee from payroll hold.',
        });
        return;
      }

      if (Array.isArray(data.heldEmployees)) {
        setHeldEmployees(data.heldEmployees);
      }
      setActionBanner({
        type: 'success',
        message: `${excl.employeeName || 'Employee'} (${excl.employeeCode || ''}) released back into ${selectedPeriod?.periodName || 'this period'} Draft Payroll.`,
      });

      if (activeBatch) {
        await fetchBatchDetails(activeBatch.id);
      } else {
        await fetchPeriodExclusions(selectedPeriodId);
      }
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        message: err?.message || 'Error releasing employee hold.',
      });
    } finally {
      setReleasingExclusionId(null);
    }
  };

  const resetScopeFilters = (mode: PayrollCalculationScopeMode = 'ALL') => {
    setCalcScopeMode(mode);
    setCalcComboLogic('ALL');
    setScopeDeptIds([]);
    setScopeCategoryIds([]);
    setScopeEmpTypeIds([]);
    setScopeCostCentreIds([]);
    setScopeSectionIds([]);
    setScopeEmployeeIds([]);
    setScopeEmpSearch('');
    setPrecheckError(null);
  };

  const toggleScopeSelection = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    id: string
  ) => {
    setter((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const currentCalculationScope: PayrollCalculationScope = useMemo(
    () => ({
      mode: calcScopeMode,
      combinationLogic: calcComboLogic,
      departmentIds: scopeDeptIds,
      employeeCategoryIds: scopeCategoryIds,
      employmentTypeIds: scopeEmpTypeIds,
      costCentreIds: scopeCostCentreIds,
      sectionIds: scopeSectionIds,
      employeeIds: scopeEmployeeIds,
    }),
    [
      calcScopeMode,
      calcComboLogic,
      scopeDeptIds,
      scopeCategoryIds,
      scopeEmpTypeIds,
      scopeCostCentreIds,
      scopeSectionIds,
      scopeEmployeeIds,
    ]
  );

  const matchedScopeEmployees = useMemo(
    () =>
      filterEmployeesByCalculationScope(
        precheckData?.scopeOptions?.employees || [],
        currentCalculationScope
      ),
    [precheckData, currentCalculationScope]
  );

  const currentScopeSummary = useMemo(
    () =>
      buildCalculationScopeLabel(
        currentCalculationScope,
        precheckData?.scopeOptions,
        matchedScopeEmployees.length
      ),
    [currentCalculationScope, precheckData, matchedScopeEmployees.length]
  );

  const filteredScopePickerEmployees = useMemo(() => {
    const list = precheckData?.scopeOptions?.employees || [];
    const q = scopeEmpSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (e) =>
        e.fullName?.toLowerCase().includes(q) ||
        e.employeeCode?.toLowerCase().includes(q) ||
        (e.departmentName || '').toLowerCase().includes(q) ||
        (e.employeeCategoryName || '').toLowerCase().includes(q)
    );
  }, [precheckData, scopeEmpSearch]);

  // Open Precheck modal
  const handleOpenPrecheck = async (initialMode: PayrollCalculationScopeMode = 'ALL') => {
    if (!selectedPeriodId) return;
    try {
      resetScopeFilters(initialMode);
      setPrecheckLoading(true);
      setIsPrecheckModalOpen(true);
      const res = await authFetch(`/api/payroll/draft/precheck/${selectedPeriodId}`);
      if (res.ok) {
        setPrecheckData(await res.json());
      } else {
        const errBody = await res.json().catch(() => ({}));
        setPrecheckError(errBody.error || 'Failed to load payroll precheck details.');
      }
    } catch (err: any) {
      console.error('Error fetching precheck data:', err);
      setPrecheckError(err?.message || 'Error fetching precheck data.');
    } finally {
      setPrecheckLoading(false);
    }
  };

  // Execute Draft Calculation (full or targeted scope)
  const handleExecuteDraftCalculation = async () => {
    if (!selectedPeriodId) return;
    if (calcScopeMode !== 'ALL' && matchedScopeEmployees.length === 0) {
      setPrecheckError('Please select at least one matching department, group, or employee before calculating.');
      return;
    }
    try {
      setCalculating(true);
      setPrecheckError(null);
      const payloadScope: PayrollCalculationScope =
        calcScopeMode === 'ALL' ? { mode: 'ALL' } : currentCalculationScope;

      const res = await authFetch('/api/payroll/draft/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payrollPeriodId: selectedPeriodId,
          notes: calcNotes || undefined,
          scope: payloadScope,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsPrecheckModalOpen(false);
        setCalcNotes('');
        setSelectedDraftEmpIds([]);
        await fetchBatches(selectedPeriodId);
        const count = data.recalculatedCount ?? matchedScopeEmployees.length ?? data.totalEmployees ?? 0;
        const scopeText = data.scopeSummary || currentScopeSummary;
        setActionBanner({
          type: 'success',
          message: data.mergedIntoExisting
            ? `Updated ${count} employee(s) inside Draft ${data.batchNumber} (${scopeText}). Other employees remained unchanged.`
            : `Calculated Draft ${data.batchNumber} for ${count} employee(s) (${scopeText}).`,
        });
      } else {
        setPrecheckError(data.error || 'Draft calculation failed');
      }
    } catch (err: any) {
      setPrecheckError(err.message || 'Draft calculation error');
    } finally {
      setCalculating(false);
    }
  };

  // 1-click quick recalculation for single row or checked employees
  const handleQuickRecalculateEmployees = async (employeeIds: string[], displayLabel?: string) => {
    if (!selectedPeriodId || employeeIds.length === 0) return;
    try {
      setRecalculatingEmpId(employeeIds.length === 1 ? employeeIds[0] : 'BATCH_SELECTED');
      setActionBanner(null);
      const res = await authFetch('/api/payroll/draft/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payrollPeriodId: selectedPeriodId,
          scope: {
            mode: 'EMPLOYEE',
            employeeIds,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionBanner({
          type: 'error',
          message: data.error || 'Targeted employee recalculation failed.',
        });
        return;
      }

      setSelectedDraftEmpIds([]);
      await fetchBatches(selectedPeriodId);
      const count = data.recalculatedCount ?? employeeIds.length;
      const targetDesc =
        displayLabel ||
        (count === 1 ? '1 selected employee' : `${count} selected employees`);
      setActionBanner({
        type: 'success',
        message: data.mergedIntoExisting
          ? `Recalculated ${targetDesc} inside Draft ${data.batchNumber} using latest attendance, leave, loan & adjustment records.`
          : `Calculated Draft ${data.batchNumber} for ${targetDesc}.`,
      });
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        message: err?.message || 'Unexpected error during targeted recalculation.',
      });
    } finally {
      setRecalculatingEmpId(null);
    }
  };

  // Discard draft
  const handleDiscardDraft = async () => {
    if (!selectedBatchId) return;
    if (!discardReason || !discardReason.trim()) {
      return alert('A valid discard reason is required.');
    }
    try {
      setDiscarding(true);
      const res = await authFetch(`/api/payroll/draft/batches/${selectedBatchId}/discard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: discardReason.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsDiscardModalOpen(false);
        setDiscardReason('');
        await fetchBatches(selectedPeriodId);
      } else {
        alert(data.error || 'Failed to discard draft batch');
      }
    } catch (err: any) {
      alert(err.message || 'Discard error');
    } finally {
      setDiscarding(false);
    }
  };

  // Confirm and post draft
  const handleConfirmAndPost = async () => {
    if (!selectedBatchId) return;
    if (!postAcknowledge) {
      return alert('Please verify and check the confirmation box before posting.');
    }
    try {
      setPosting(true);
      const res = await authFetch(`/api/payroll/draft/batches/${selectedBatchId}/post`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comments: postNotes }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsPostModalOpen(false);
        setPostAcknowledge(false);
        setPostNotes('');
        alert('Draft payroll batch successfully confirmed and posted to official payroll!');
        await fetchBatches(selectedPeriodId);
        if (onNavigateToOfficialReview) {
          onNavigateToOfficialReview(selectedPeriodId);
        }
      } else {
        alert(data.error || 'Failed to post draft batch');
      }
    } catch (err: any) {
      alert(err.message || 'Post error');
    } finally {
      setPosting(false);
    }
  };

  // Download draft excel
  const handleDownloadExcel = (batchId: string) => {
    window.location.href = `/api/payroll/draft/batches/${batchId}/download`;
  };

  // Open drilldown for employee
  const handleOpenDrilldown = async (empResult: DraftPayrollEmployeeResult) => {
    if (!selectedBatchId) return;
    setDrilldownEmpResult(empResult);
    setConfirmRemoveAdjId(null);
    setRemovingAdjId(null);
    setDrilldownNotice(null);
    setIsDrilldownModalOpen(true);
    try {
      setDrilldownLoading(true);
      const res = await authFetch(
        `/api/payroll/draft/batches/${selectedBatchId}/drilldown/${empResult.id}`
      );
      if (res.ok) {
        const data = await res.json();
        setDrilldownComponents(data.components || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setDrilldownLoading(false);
    }
  };

  const handleRemoveManualAdjustmentFromDrilldown = async (comp: DraftPayrollComponentResult) => {
    if (!comp.sourceRecordId) return;
    try {
      setRemovingAdjId(comp.sourceRecordId);
      setDrilldownNotice(null);
      const res = await authFetch(`/api/payroll/adjustments/${comp.sourceRecordId}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDrilldownNotice({
          type: 'error',
          message: data.error || 'Failed to remove manual adjustment.',
        });
        setConfirmRemoveAdjId(null);
        return;
      }

      setDrilldownComponents((prev) =>
        prev.filter((item) => item.id !== comp.id && item.sourceRecordId !== comp.sourceRecordId)
      );
      setConfirmRemoveAdjId(null);
      setDrilldownNotice({
        type: 'success',
        message: `Removed "${comp.componentName}". Recalculate the draft batch to update deductions and net pay.`,
        showRecalculate: true,
      });
      await fetchBatches(selectedPeriodId);
    } catch (err: any) {
      setDrilldownNotice({
        type: 'error',
        message: err?.message || 'Error removing manual adjustment.',
      });
      setConfirmRemoveAdjId(null);
    } finally {
      setRemovingAdjId(null);
    }
  };

  const handleRecalculateFromDrilldown = async () => {
    if (!selectedPeriodId) return;
    const empId = drilldownEmpResult?.employeeId;
    try {
      setCalculating(true);
      setDrilldownNotice(null);
      const res = await authFetch('/api/payroll/draft/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payrollPeriodId: selectedPeriodId,
          scope: empId ? { mode: 'EMPLOYEE', employeeIds: [empId] } : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDrilldownNotice({
          type: 'error',
          message: data.error || 'Draft recalculation failed.',
        });
        return;
      }

      const batchesRes = await authFetch(`/api/payroll/draft/batches?payrollPeriodId=${selectedPeriodId}`);
      if (batchesRes.ok) {
        const updatedBatches: DraftPayrollBatch[] = await batchesRes.json();
        setBatches(updatedBatches);
        const currentBatch =
          updatedBatches.find((b) => b.isCurrent && b.status !== 'DRAFT_DISCARDED') || updatedBatches[0];
        if (currentBatch) {
          setSelectedBatchId(currentBatch.id);
          const detailRes = await authFetch(`/api/payroll/draft/batches/${currentBatch.id}`);
          if (detailRes.ok) {
            const detailData = await detailRes.json();
            setActiveBatchDetails(detailData);
            if (Array.isArray(detailData.heldEmployees)) {
              setHeldEmployees(detailData.heldEmployees);
            }
            const updatedEmp = (detailData.employees || []).find(
              (e: DraftPayrollEmployeeResult) => e.employeeId === empId
            );
            if (updatedEmp) {
              setDrilldownEmpResult(updatedEmp);
              const drillRes = await authFetch(
                `/api/payroll/draft/batches/${currentBatch.id}/drilldown/${updatedEmp.id}`
              );
              if (drillRes.ok) {
                const drillData = await drillRes.json();
                setDrilldownComponents(drillData.components || []);
              }
              setDrilldownNotice({
                type: 'success',
                message: 'Employee salary recalculated in draft using latest attendance, leaves, loans & adjustments.',
                showRecalculate: false,
              });
              return;
            }
          }
        }
      }
      setIsDrilldownModalOpen(false);
    } catch (err: any) {
      setDrilldownNotice({
        type: 'error',
        message: err?.message || 'Draft recalculation failed.',
      });
    } finally {
      setCalculating(false);
    }
  };

  // Open draft slip modal
  const handleOpenDraftSlip = async (empResult: DraftPayrollEmployeeResult) => {
    if (!selectedBatchId) return;
    setDraftSlipResult(empResult);
    setIsDraftSlipModalOpen(true);
    try {
      const res = await authFetch(
        `/api/payroll/draft/batches/${selectedBatchId}/drilldown/${empResult.id}`
      );
      if (res.ok) {
        const data = await res.json();
        setDraftSlipComponents(data.components || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchPeriods();
  }, [selectedCompany]);

  useEffect(() => {
    if (initialPeriodId && periods.some((p) => p.id === initialPeriodId)) {
      setSelectedPeriodId(initialPeriodId);
    }
  }, [initialPeriodId, periods]);

  useEffect(() => {
    setSelectedDraftEmpIds([]);
    if (selectedPeriodId) {
      fetchBatches(selectedPeriodId);
    } else {
      setLoading(false);
    }
  }, [selectedPeriodId]);

  const selectedPeriod = periods.find((p) => p.id === selectedPeriodId);
  const activeBatch = activeBatchDetails?.batch;
  const employees = activeBatchDetails?.employees || [];

  const canModifyDraftExclusions = Boolean(
    selectedPeriod &&
      !selectedPeriod.isLocked &&
      selectedPeriod.status !== 'FINALIZED' &&
      selectedPeriod.status !== 'PAID' &&
      selectedPeriod.status !== 'CLOSED' &&
      selectedPeriod.operationalStatus !== 'CLOSED' &&
      (!activeBatch || (activeBatch.status !== 'POSTED' && activeBatch.status !== 'DRAFT_DISCARDED'))
  );

  const heldEmployeeIdSet = useMemo(
    () => new Set(heldEmployees.map((h) => h.employeeId)),
    [heldEmployees]
  );

  const availableEmployeesForHold = useMemo(
    () => companyEmployees.filter((e) => !heldEmployeeIdSet.has(e.id)),
    [companyEmployees, heldEmployeeIdSet]
  );

  const EXCLUSION_CATEGORY_LABELS: Record<string, string> = {
    LONG_ABSENCE: 'Long Absence (Unpaid)',
    UNPAID_LEAVE: 'Approved Unpaid Leave (LWP)',
    SALARY_HOLD: 'Salary Hold — Pending HR',
  };

  // Track employees with negative net pay (deductions exceed earnings due to worked days/loans)
  const negativeEmployees = useMemo(
    () => employees.filter((e) => Number(e.netSalary || 0) < 0 || e.isNegativeSalary),
    [employees]
  );

  const missingAttendanceEmployees = useMemo(
    () =>
      employees.filter(
        (e) =>
          e.anomalies?.includes('NO_ATTENDANCE_LOGS_FOUND') ||
          e.exceptionFlags?.includes('NO_ATTENDANCE_LOGS_FOUND') ||
          e.warningFlags?.includes('NO_ATTENDANCE_LOGS_FOUND')
      ),
    [employees]
  );

  const zeroOrNegEmployees = useMemo(
    () =>
      employees.filter(
        (e) =>
          Number(e.netSalary || 0) <= 0 ||
          e.isNegativeSalary ||
          e.anomalies?.includes('ZERO_OR_NEGATIVE_NET_PAY')
      ),
    [employees]
  );

  // Filtered employees
  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      searchTerm === '' ||
      emp.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.employeeName?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesDept =
      filterDepartment === 'ALL' || emp.departmentName === filterDepartment;

    const matchesPayment =
      filterPaymentMethod === 'ALL' ||
      (filterPaymentMethod === 'CASH' && (emp.paymentMethod === 'CASH' || (Number(emp.cashSalaryPayable) > 0 && Number(emp.bankTransferPayable) === 0))) ||
      (filterPaymentMethod === 'CHEQUE' && emp.paymentMethod === 'CROSS_CHEQUE') ||
      (filterPaymentMethod === 'BANK' && (emp.paymentMethod === 'ONLINE_TRANSFER' || (Number(emp.bankTransferPayable) > 0 && Number(emp.cashSalaryPayable) === 0))) ||
      (filterPaymentMethod === 'SPLIT' && Number(emp.cashSalaryPayable) > 0 && Number(emp.bankTransferPayable) > 0);

    const isNeg = Number(emp.netSalary || 0) < 0 || emp.isNegativeSalary;
    const isZeroOrNeg =
      Number(emp.netSalary || 0) <= 0 ||
      emp.isNegativeSalary ||
      emp.anomalies?.includes('ZERO_OR_NEGATIVE_NET_PAY');
    const isMissingAttendance =
      emp.anomalies?.includes('NO_ATTENDANCE_LOGS_FOUND') ||
      emp.exceptionFlags?.includes('NO_ATTENDANCE_LOGS_FOUND') ||
      emp.warningFlags?.includes('NO_ATTENDANCE_LOGS_FOUND');

    const matchesException =
      filterException === 'ALL' ||
      (filterException === 'NEGATIVE_NET' && isNeg) ||
      (filterException === 'ZERO_OR_NEGATIVE' && isZeroOrNeg) ||
      (filterException === 'NO_ATTENDANCE' && isMissingAttendance) ||
      (filterException === 'EXCEPTIONS' && (emp.exceptionFlags || (emp.anomalies && emp.anomalies.length > 0) || isNeg)) ||
      (filterException === 'ERRORS' && emp.calculationStatus === 'ERROR') ||
      (filterException === 'VARIANCE' && emp.grossVariancePercent && Math.abs(emp.grossVariancePercent) > 15) ||
      (filterException === 'CLEAN' && !emp.exceptionFlags && emp.calculationStatus !== 'ERROR' && !isNeg);

    return matchesSearch && matchesDept && matchesPayment && matchesException;
  });

  // Unique departments for filter
  const departmentsList = Array.from(
    new Set(employees.map((e) => e.departmentName).filter(Boolean) as string[])
  );

  // Exact System-Defined Allowance & Deduction Columns
  const { allowanceCols: dynamicAllowanceCols, deductionCols: dynamicDeductionCols } = useMemo(
    () => buildPayrollComponentColumns(employees, activeBatchDetails?.systemComponents || []),
    [employees, activeBatchDetails?.systemComponents]
  );
  const getBonusArrears = getBonusArrearsExcludingItemizedAdjustments;
  const getOvertimeAmount = getOvertimeAmountIncludingItemizedAdjustments;
  const getGrossPay = getGrossEarningsDisplayAmount;

  const formatPKR = (val: number | string | undefined | null) =>
    Math.round(Number(val || 0)).toLocaleString('en-PK');

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="p-2 bg-indigo-50 text-indigo-700 rounded-lg">
                <Calculator className="w-6 h-6" />
              </span>
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Draft Payroll Calculation & Verification
                </h1>
                <p className="text-xs text-slate-500">
                  Calculate, verify, download salary sheets, discard and recalculate before official posting to payroll
                </p>
              </div>
            </div>
          </div>

          {/* Period Selector & Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
              <Calendar className="w-4 h-4 text-slate-500" />
              <label className="text-xs font-semibold text-slate-700">Period:</label>
              <select
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="bg-transparent text-sm font-semibold text-slate-900 focus:outline-none cursor-pointer"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatPayrollPeriodLabel(p)}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => handleOpenPrecheck('ALL')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg shadow-xs transition-colors"
            >
              <Play className="w-4 h-4" />
              {activeBatch ? 'Calculate / Recalculate' : 'Calculate Draft Payroll'}
            </button>

            {canModifyDraftExclusions && (
              <button
                type="button"
                onClick={() => handleOpenHoldModal()}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-sm font-medium rounded-lg shadow-xs transition-colors"
                title="Hold or exclude an active employee from this month's payroll due to long absence or unpaid leave"
              >
                <PauseCircle className="w-4 h-4 text-amber-700" />
                Hold Employee
              </button>
            )}

            <button
              onClick={() => fetchBatches(selectedPeriodId)}
              className="p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50"
              title="Refresh draft"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Action Feedback Banner */}
      {actionBanner && (
        <div
          className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 text-xs font-medium ${
            actionBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{actionBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-slate-500 hover:text-slate-800 px-1.5 py-0.5 rounded"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content Area */}
      {activeBatch ? (
        /* Current Draft Review Workspace */
        <div className="space-y-6">
          {/* Batch Status & Action Ribbon */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-slate-100 rounded-lg">
                <FileText className="w-5 h-5 text-slate-700" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-900 text-lg">
                    {activeBatch.batchNumber}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                      activeBatch.status === 'DRAFT_READY'
                        ? 'bg-emerald-100 text-emerald-800'
                        : activeBatch.status === 'DRAFT_WITH_EXCEPTIONS'
                        ? 'bg-amber-100 text-amber-800'
                        : activeBatch.status === 'DRAFT_DISCARDED'
                        ? 'bg-slate-200 text-slate-600'
                        : activeBatch.status === 'POSTED'
                        ? 'bg-purple-100 text-purple-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {formatStatusLabel(activeBatch.status)}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Calculated by {activeBatch.createdByName || 'HR Specialist'}
                  {(() => {
                    const rawTs =
                      activeBatch.completedAt || activeBatch.createdAt || activeBatch.updatedAt;
                    if (!rawTs) return null;
                    const parsed = new Date(rawTs);
                    if (Number.isNaN(parsed.getTime()) || parsed.getFullYear() <= 1971) {
                      return null;
                    }
                    return ` on ${formatDateTime(parsed)}`;
                  })()}
                </p>
              </div>
            </div>

            {/* Actions for Active Batch */}
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              {/* Excel Download */}
              <button
                onClick={() => handleDownloadExcel(activeBatch.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg shadow-xs"
                title="Download Draft Salary Sheet in Excel format"
              >
                <Download className="w-3.5 h-3.5" />
                Download Excel Sheet
              </button>

              {/* Print / PDF Report */}
              <a
                href={`/api/payroll/draft/batches/${activeBatch.id}/print`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg"
                title="Open Printable HTML Draft Report with Watermark"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </a>

              {/* Discard */}
              {activeBatch.status !== 'POSTED' && activeBatch.status !== 'DRAFT_DISCARDED' && (
                <button
                  onClick={() => setIsDiscardModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium rounded-lg"
                  title="Discard this draft batch"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Discard Draft
                </button>
              )}

              {/* Confirm & Post */}
              {activeBatch.status !== 'POSTED' && activeBatch.status !== 'DRAFT_DISCARDED' && activeBatch.isCurrent && (
                <button
                  onClick={() => setIsPostModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
                  title="Post to official payroll"
                >
                  <Send className="w-3.5 h-3.5" />
                  Confirm & Post to Payroll
                </button>
              )}

              {activeBatch.status === 'POSTED' && (
                <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-3 py-1.5 rounded-lg border border-purple-200">
                  Officially Posted on {activeBatch.postedAt ? formatDate(activeBatch.postedAt) : 'N/A'}
                </span>
              )}

              {activeBatch.status === 'DRAFT_DISCARDED' && (
                <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
                  Discarded: {activeBatch.discardReason || 'No reason specified'}
                </span>
              )}
            </div>
          </div>

          {/* Targeted / Partial Scope Indicator Banner */}
          {activeBatch.scopeMetadata?.isPartialBatch && activeBatch.status !== 'POSTED' && activeBatch.status !== 'DRAFT_DISCARDED' && (
            <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-3 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <Filter className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-indigo-950 flex items-center gap-2 flex-wrap">
                    <span>Targeted / Partial Draft Scope</span>
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-semibold">
                      {activeBatch.totalEmployees}
                      {activeBatch.scopeMetadata.eligibleCount ? ` of ${activeBatch.scopeMetadata.eligibleCount}` : ''} Eligible Employees
                    </span>
                  </div>
                  <p className="text-indigo-800 mt-0.5">
                    {activeBatch.scopeMetadata.scopeLabel || 'Subset calculation'}. You can add or update specific groups, departments, or employees into this draft anytime.
                  </p>
                </div>
              </div>
              {canModifyDraftExclusions && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenPrecheck('COMBINATION')}
                    className="px-3 py-1.5 bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-300 text-xs font-semibold rounded-lg transition-colors"
                  >
                    Add / Recalculate Subset
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPrecheck('ALL')}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors"
                  >
                    Calculate All Eligible
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Staleness Alert Banner */}
          {activeBatchDetails?.staleness?.isStale && activeBatch.status !== 'POSTED' && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-amber-900">
                    Draft Batch is STALE — Input Data Has Changed
                  </h4>
                  <ul className="list-disc list-inside text-xs text-amber-800 mt-1 space-y-0.5">
                    {activeBatchDetails.staleness.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  <p className="text-xs text-amber-700 mt-1">
                    To maintain financial integrity, please recalculate the draft before official posting.
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleOpenPrecheck('ALL')}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg shrink-0"
              >
                Recalculate Draft
              </button>
            </div>
          )}

          {/* KPI Metrics Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 p-3.5 rounded-xl">
              <span className="text-[11px] font-semibold text-slate-500 uppercase">Headcount</span>
              <div className="text-lg font-bold text-slate-900 mt-1 flex items-center justify-between">
                <span>{activeBatch.totalEmployees}</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <div className="flex items-center justify-between gap-1 mt-0.5">
                <span className="text-[10px] text-slate-400">Included in Pay</span>
                {heldEmployees.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowHeldPanel((p) => !p)}
                    className="text-[10px] font-semibold text-amber-800 bg-amber-100 hover:bg-amber-200 px-1.5 py-0.5 rounded transition-colors"
                    title="View employees held / excluded from this period's payroll"
                  >
                    {heldEmployees.length} Held
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 p-3.5 rounded-xl">
              <span className="text-[11px] font-semibold text-slate-500 uppercase">Gross Salary</span>
              <div className="text-lg font-bold text-slate-900 mt-1">
                PKR {formatPKR(activeBatch.totalGrossSalary)}
              </div>
              <span className="text-[10px] text-slate-400">Earnings Total</span>
            </div>

            <div className="bg-white border border-slate-200 p-3.5 rounded-xl">
              <span className="text-[11px] font-semibold text-slate-500 uppercase">Income Tax</span>
              <div className="text-lg font-bold text-slate-900 mt-1">
                PKR {formatPKR(activeBatch.totalIncomeTax)}
              </div>
              <span className="text-[10px] text-slate-400">FBR Withholding</span>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl">
              <span className="text-[11px] font-semibold text-emerald-700 uppercase">Net Payable</span>
              <div className="text-lg font-bold text-emerald-800 mt-1">
                PKR {formatPKR(activeBatch.totalNetSalary)}
              </div>
              <div className="flex items-center justify-between text-[10px] text-emerald-600 mt-0.5">
                <span>Bank: {formatPKR(activeBatch.totalBankPayable)}</span>
                <span>Cash: {formatPKR(activeBatch.totalCashPayable)}</span>
              </div>
            </div>
          </div>

          {/* Itemized Allowances Summary Strip — Shows all exact system allowances individually */}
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
              {dynamicAllowanceCols.length === 0 ? (
                <span className="text-slate-400 italic text-xs">No allowance components configured for this period</span>
              ) : (
                dynamicAllowanceCols.map((col) => {
                  const total = employees.reduce((acc, curr) => acc + col.getter(curr), 0);
                  return (
                    <span key={col.key} className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 shadow-2xs">
                      <span className="font-semibold text-slate-500 font-sans text-[10px] uppercase mr-1">{col.label}:</span>
                      PKR {formatPKR(total)}
                    </span>
                  );
                })
              )}
            </div>
          </div>

          {/* Itemized Deductions Summary Strip — Shows all exact system & statutory deductions individually */}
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
              {dynamicDeductionCols.length === 0 ? (
                <span className="text-slate-400 italic text-xs">No deduction components configured for this period</span>
              ) : (
                dynamicDeductionCols.map((col) => {
                  const total = employees.reduce((acc, curr) => acc + col.getter(curr), 0);
                  return (
                    <span key={col.key} className="px-2.5 py-1 bg-white border border-rose-200 rounded-lg text-rose-800 shadow-2xs">
                      <span className="font-semibold text-rose-600 font-sans text-[10px] uppercase mr-1">{col.label}:</span>
                      PKR {formatPKR(total)}
                    </span>
                  );
                })
              )}
            </div>
          </div>

          {/* Search, Filter & Anomaly Summary Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex flex-col md:flex-row justify-between items-center gap-3">
              {/* Search Bar */}
              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by Employee ID or Name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <select
                  value={filterDepartment}
                  onChange={(e) => setFilterDepartment(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
                >
                  <option value="ALL">All Departments</option>
                  {departmentsList.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <select
                  value={filterPaymentMethod}
                  onChange={(e) => setFilterPaymentMethod(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
                >
                  <option value="ALL">All Payment Methods</option>
                  <option value="BANK">Bank Transfer Only</option>
                  <option value="CASH">Cash Payment Only</option>
                  <option value="CHEQUE">Cross Cheque Only</option>
                  <option value="SPLIT">Split (Bank + Cash)</option>
                </select>

                <select
                  value={filterException}
                  onChange={(e) => setFilterException(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
                >
                  <option value="ALL">All Records ({employees.length})</option>
                  {negativeEmployees.length > 0 && (
                    <option value="NEGATIVE_NET" className="font-bold text-rose-700 bg-rose-50">
                      ⚠️ Negative Net Pay ({negativeEmployees.length})
                    </option>
                  )}
                  {missingAttendanceEmployees.length > 0 && (
                    <option value="NO_ATTENDANCE" className="font-semibold text-amber-800">
                      Missing Attendance Logs ({missingAttendanceEmployees.length})
                    </option>
                  )}
                  {zeroOrNegEmployees.length > 0 && (
                    <option value="ZERO_OR_NEGATIVE" className="font-semibold text-amber-700">
                      Zero / Negative Pay ({zeroOrNegEmployees.length})
                    </option>
                  )}
                  <option value="EXCEPTIONS">With Flags / Warnings</option>
                  <option value="ERRORS">Calculation Errors</option>
                  <option value="VARIANCE">Large Variance (&gt;15%)</option>
                  <option value="CLEAN">Clean Calculations</option>
                </select>
              </div>
            </div>

            {/* Anomaly & Variance Flag Summary Pills */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
              <span className="font-semibold text-slate-700">Verification Highlights:</span>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                Total Shown: <strong>{filteredEmployees.length}</strong>
              </span>
              {filterException !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setFilterException('ALL')}
                  className="px-1.5 py-0.5 rounded text-[11px] bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer font-medium transition-colors"
                  title="Clear filter and show all employees"
                >
                  ✕ Clear Filter
                </button>
              )}
              {negativeEmployees.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFilterException(filterException === 'NEGATIVE_NET' ? 'ALL' : 'NEGATIVE_NET')}
                  className={`px-2 py-0.5 rounded font-bold flex items-center gap-1 border transition-all cursor-pointer shadow-2xs ${
                    filterException === 'NEGATIVE_NET'
                      ? 'bg-rose-600 text-white border-rose-700 ring-2 ring-rose-400'
                      : 'bg-rose-100 hover:bg-rose-200 text-rose-900 border-rose-300'
                  }`}
                  title={filterException === 'NEGATIVE_NET' ? 'Active filter — click to clear and show all' : 'Click to filter only employees with negative net pay'}
                >
                  <AlertOctagon className={`w-3 h-3 ${filterException === 'NEGATIVE_NET' ? 'text-white' : 'text-rose-600'}`} />
                  {negativeEmployees.length} Negative Net Pay
                </button>
              )}
              {employees.some((e) => e.calculationStatus === 'ERROR') && (
                <button
                  type="button"
                  onClick={() => setFilterException(filterException === 'ERRORS' ? 'ALL' : 'ERRORS')}
                  className={`px-2 py-0.5 rounded font-semibold flex items-center gap-1 border transition-all cursor-pointer shadow-2xs ${
                    filterException === 'ERRORS'
                      ? 'bg-red-600 text-white border-red-700 ring-2 ring-red-400'
                      : 'bg-red-100 hover:bg-red-200 text-red-700 border-red-300'
                  }`}
                  title={filterException === 'ERRORS' ? 'Active filter — click to clear and show all' : 'Click to filter calculation errors'}
                >
                  <XCircle className="w-3 h-3" />
                  {employees.filter((e) => e.calculationStatus === 'ERROR').length} Error(s)
                </button>
              )}
              {missingAttendanceEmployees.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFilterException(filterException === 'NO_ATTENDANCE' ? 'ALL' : 'NO_ATTENDANCE')}
                  className={`px-2 py-0.5 rounded font-semibold flex items-center gap-1 border transition-all cursor-pointer shadow-2xs ${
                    filterException === 'NO_ATTENDANCE'
                      ? 'bg-amber-600 text-white border-amber-700 ring-2 ring-amber-400'
                      : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                  }`}
                  title={filterException === 'NO_ATTENDANCE' ? 'Active filter — click to clear and show all' : 'Click to filter employees with missing attendance logs'}
                >
                  <AlertTriangle className={`w-3 h-3 ${filterException === 'NO_ATTENDANCE' ? 'text-white' : 'text-amber-700'}`} />
                  {missingAttendanceEmployees.length} Missing Attendance Logs
                </button>
              )}
              {zeroOrNegEmployees.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFilterException(filterException === 'ZERO_OR_NEGATIVE' ? 'ALL' : 'ZERO_OR_NEGATIVE')}
                  className={`px-2 py-0.5 rounded font-medium flex items-center gap-1 border transition-all cursor-pointer shadow-2xs ${
                    filterException === 'ZERO_OR_NEGATIVE'
                      ? 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-300'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                  }`}
                  title={filterException === 'ZERO_OR_NEGATIVE' ? 'Active filter — click to clear and show all' : 'Click to filter employees with zero or negative net pay'}
                >
                  {zeroOrNegEmployees.length} Zero/Negative Pay
                </button>
              )}
              {employees.some((e) => e.anomalies?.includes('LARGE_SALARY_VARIANCE')) && (
                <button
                  type="button"
                  onClick={() => setFilterException(filterException === 'VARIANCE' ? 'ALL' : 'VARIANCE')}
                  className={`px-2 py-0.5 rounded font-medium border transition-all cursor-pointer shadow-2xs ${
                    filterException === 'VARIANCE'
                      ? 'bg-blue-600 text-white border-blue-700 ring-2 ring-blue-400'
                      : 'bg-blue-100 hover:bg-blue-200 text-blue-700 border-blue-200'
                  }`}
                  title={filterException === 'VARIANCE' ? 'Active filter — click to clear and show all' : 'Click to filter large salary variance (>15%)'}
                >
                  {employees.filter((e) => e.anomalies?.includes('LARGE_SALARY_VARIANCE')).length} Large Variance (&gt;15%)
                </button>
              )}
              {heldEmployees.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHeldPanel((p) => !p)}
                  className="px-2 py-0.5 rounded font-semibold flex items-center gap-1 border bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300 cursor-pointer"
                  title="Toggle Held / Excluded Employees panel"
                >
                  <PauseCircle className="w-3 h-3 text-amber-700" />
                  {heldEmployees.length} Held / Excluded
                </button>
              )}
              {canModifyDraftExclusions && selectedDraftEmpIds.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={Boolean(recalculatingEmpId)}
                    onClick={() => handleQuickRecalculateEmployees(selectedDraftEmpIds)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-[11px] shadow-2xs cursor-pointer transition-colors"
                  >
                    <RefreshCw className={`w-3 h-3 ${recalculatingEmpId === 'BATCH_SELECTED' ? 'animate-spin' : ''}`} />
                    Recalculate Selected ({selectedDraftEmpIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDraftEmpIds([])}
                    className="px-2 py-1 rounded text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                  >
                    Clear Selection
                  </button>
                </div>
              )}
              {activeBatchDetails?.previousPeriod && (
                <span className="text-slate-400 text-[11px] ml-auto">
                  Compared against {activeBatchDetails.previousPeriod.periodName}
                </span>
              )}
            </div>
          </div>

          {/* Held / Excluded Employees Panel (Long Absence / Unpaid Leave) */}
          {heldEmployees.length > 0 && showHeldPanel && (
            <div className="bg-amber-50/70 border border-amber-300 rounded-xl overflow-hidden shadow-xs">
              <div className="px-4 py-3 bg-amber-100/80 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <PauseCircle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                      Held / Excluded from Payroll ({heldEmployees.length}) — {selectedPeriod?.periodName}
                    </h3>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Employees remain <strong>Active</strong> in Daily Attendance, Leave Management &amp; Reports. Salary, EOBI, Fuel &amp; Loan recovery are excluded for this payroll month.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHeldPanel(false)}
                  className="text-[11px] font-semibold text-amber-800 hover:text-amber-950 self-end sm:self-center"
                >
                  Hide List
                </button>
              </div>
              <div className="overflow-x-auto bg-white/90">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-amber-50/70 text-[10px] font-bold uppercase text-amber-900 border-b border-amber-200">
                    <tr>
                      <th className="py-2 px-3">Employee</th>
                      <th className="py-2 px-3">Department</th>
                      <th className="py-2 px-3">Hold Category</th>
                      <th className="py-2 px-3">Reason / Remarks</th>
                      <th className="py-2 px-3 text-center">Loan Handling</th>
                      <th className="py-2 px-3">Held By &amp; Date</th>
                      <th className="py-2 px-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-100">
                    {heldEmployees.map((excl) => (
                      <tr key={excl.id} className="hover:bg-amber-50/50">
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">{excl.employeeName}</div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {excl.employeeCode} {excl.designationTitle ? `• ${excl.designationTitle}` : ''}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-slate-600">{excl.departmentName || '—'}</td>
                        <td className="py-2 px-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-semibold">
                            {EXCLUSION_CATEGORY_LABELS[excl.exclusionType] || excl.exclusionType}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-700 max-w-xs">{excl.reason}</td>
                        <td className="py-2 px-3 text-center">
                          {excl.deferLoans ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-medium">
                              Installment Deferred (+1 Mo)
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-500">Skipped This Month</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-slate-500">
                          <div>{excl.excludedByName || 'HR Payroll'}</div>
                          <div className="text-[10px]">{formatDate(excl.excludedAt)}</div>
                        </td>
                        <td className="py-2 px-3 text-center">
                          {canModifyDraftExclusions ? (
                            <button
                              type="button"
                              onClick={() => handleReleaseEmployeeHold(excl)}
                              disabled={releasingExclusionId === excl.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-md transition-colors disabled:opacity-50"
                              aria-label={`Release ${excl.employeeName} to Payroll`}
                            >
                              {releasingExclusionId === excl.id ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <RotateCcw className="w-3 h-3" />
                              )}
                              Release to Payroll
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400">Locked</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Detailed Employee Salary Table */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-100 text-slate-700 uppercase font-bold text-[11px] border-b border-slate-200">
                  <tr>
                    {canModifyDraftExclusions && (
                      <th className="py-2.5 px-2 text-center w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all visible employees for recalculation"
                          checked={
                            filteredEmployees.length > 0 &&
                            filteredEmployees.every((e) => selectedDraftEmpIds.includes(e.employeeId))
                          }
                          onChange={(e) => {
                            const visibleIds = filteredEmployees.map((emp) => emp.employeeId);
                            if (e.target.checked) {
                              setSelectedDraftEmpIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
                            } else {
                              setSelectedDraftEmpIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
                            }
                          }}
                          className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-2.5 px-3 text-center">#</th>
                    <th className="py-2.5 px-3">Employee</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-2 text-center">Days</th>
                    <th className="py-2.5 px-2.5 text-right">Basic Pay</th>
                    {dynamicAllowanceCols.map((col) => (
                      <th key={col.key} className="py-2.5 px-2.5 text-right text-indigo-900 bg-indigo-50/50">
                        {col.label}
                      </th>
                    ))}
                    <th className="py-2.5 px-2.5 text-right">Overtime</th>
                    <th className="py-2.5 px-2.5 text-right">Bonus / Arrears</th>
                    <th className="py-2.5 px-3 text-right bg-slate-200/60 font-bold">Gross Pay</th>
                    {dynamicDeductionCols.map((col) => (
                      <th key={col.key} className="py-2.5 px-3 text-right text-rose-900 bg-rose-50/40">
                        {col.label}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-right text-rose-900 bg-rose-100/60 font-bold">
                      Total Ded. (-)
                    </th>
                    <th className="py-2.5 px-3 text-right font-bold text-emerald-800 bg-emerald-50/60">
                      Net Salary
                    </th>
                    <th className="py-2.5 px-3 text-right">Payment Split</th>
                    <th className="py-2.5 px-3 text-center">Prev. Comparison</th>
                    <th className="py-2.5 px-3 text-center min-w-[144px]">Status / Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredEmployees.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          (canModifyDraftExclusions ? 14 : 13) +
                          dynamicAllowanceCols.length +
                          dynamicDeductionCols.length
                        }
                        className="py-8 text-center text-slate-400"
                      >
                        No employee records matched the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredEmployees.map((emp, idx) => {
                      const grossVar = emp.grossVariancePercent;
                      const hasErrors = emp.calculationStatus === 'ERROR';
                      const isNegative = Number(emp.netSalary || 0) < 0 || emp.isNegativeSalary;

                      return (
                        <tr
                          key={emp.id}
                          className={`hover:bg-slate-50 transition-colors ${
                            isNegative
                              ? 'bg-rose-50/70 border-l-4 border-l-rose-500'
                              : hasErrors
                              ? 'bg-red-50/40'
                              : idx % 2 === 1
                              ? 'bg-slate-50/40'
                              : ''
                          }`}
                        >
                          {canModifyDraftExclusions && (
                            <td className="py-2 px-2 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Select ${emp.employeeName} for recalculation`}
                                checked={selectedDraftEmpIds.includes(emp.employeeId)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedDraftEmpIds((prev) =>
                                      prev.includes(emp.employeeId) ? prev : [...prev, emp.employeeId]
                                    );
                                  } else {
                                    setSelectedDraftEmpIds((prev) =>
                                      prev.filter((id) => id !== emp.employeeId)
                                    );
                                  }
                                }}
                                className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              />
                            </td>
                          )}
                          <td className="py-2 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900">{emp.employeeName}</div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              {emp.employeeCode} &bull; {emp.designationTitle || 'Staff'}
                            </div>
                            {isNegative && (
                              <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 bg-rose-100 text-rose-950 font-bold rounded border border-rose-300 mt-0.5">
                                <AlertOctagon className="w-2.5 h-2.5 text-rose-600" /> Negative Net Pay ({formatPKR(emp.netSalary)}) — Over-deducted
                              </span>
                            )}
                            {(emp.anomalies?.includes('NO_ATTENDANCE_LOGS_FOUND') ||
                              emp.exceptionFlags?.includes('NO_ATTENDANCE_LOGS_FOUND') ||
                              emp.warningFlags?.includes('NO_ATTENDANCE_LOGS_FOUND')) && (
                              <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 bg-amber-100 text-amber-900 font-semibold rounded border border-amber-300 mt-0.5 ml-1">
                                <AlertTriangle className="w-2.5 h-2.5 text-amber-700" /> No Attendance Logs
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-slate-600">{emp.departmentName || '—'}</td>
                          <td className="py-2 px-2 text-center text-[10px]">
                            <span className="font-semibold text-slate-800">{emp.workedDays}</span>
                            {Number(emp.lwpDays) > 0 && (
                              <span className="text-red-600 ml-1">(-{emp.lwpDays} LWP)</span>
                            )}
                            {Number(emp.absentDays) > 0 && (
                              <span className="text-rose-600 ml-1">(-{emp.absentDays} Abs)</span>
                            )}
                            {(emp.anomalies?.includes('NO_ATTENDANCE_LOGS_FOUND') ||
                              emp.exceptionFlags?.includes('NO_ATTENDANCE_LOGS_FOUND') ||
                              emp.warningFlags?.includes('NO_ATTENDANCE_LOGS_FOUND')) && (
                              <div className="text-[9px] text-amber-700 font-medium">
                                No Logs
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono font-medium">{formatPKR(emp.basicSalary)}</td>
                          {dynamicAllowanceCols.map((col) => {
                            const val = col.getter(emp);
                            return (
                              <td
                                key={col.key}
                                className={`py-2 px-2.5 text-right font-mono bg-indigo-50/30 font-medium ${
                                  val > 0 ? 'text-indigo-950' : 'text-slate-400'
                                }`}
                              >
                                {formatPKR(val)}
                              </td>
                            );
                          })}
                          <td
                            className={`py-2 px-2.5 text-right font-mono ${
                              getOvertimeAmount(emp) > 0 ? 'text-slate-800 font-medium' : 'text-slate-400'
                            }`}
                          >
                            {formatPKR(getOvertimeAmount(emp))}
                          </td>
                          <td
                            className={`py-2 px-2.5 text-right font-mono ${
                              getBonusArrears(emp) > 0 ? 'text-slate-800 font-medium' : 'text-slate-400'
                            }`}
                          >
                            {formatPKR(getBonusArrears(emp))}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold bg-slate-100/70 text-slate-900">
                            <div>{formatPKR(getGrossPay(emp))}</div>
                            {Math.round(Number(emp.grossSalary || 0)) !== Math.round(getGrossPay(emp)) && (
                              <div className="text-[10px] text-slate-400 font-normal">
                                Pkg Gross: {formatPKR(emp.grossSalary)}
                              </div>
                            )}
                          </td>
                          {dynamicDeductionCols.map((col) => {
                            const val = col.getter(emp);
                            return (
                              <td
                                key={col.key}
                                className={`py-2 px-3 text-right font-mono bg-rose-50/20 ${
                                  val > 0 ? 'text-rose-800 font-medium' : 'text-slate-400'
                                }`}
                              >
                                {formatPKR(val)}
                              </td>
                            );
                          })}
                          <td className="py-2 px-3 text-right font-mono font-bold text-rose-700 bg-rose-50/50">
                            {formatPKR(emp.totalDeductions)}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono font-bold ${
                              isNegative
                                ? 'text-rose-700 bg-rose-100/90 border-x border-rose-300'
                                : 'text-emerald-700 bg-emerald-50/40'
                            }`}
                          >
                            PKR {formatPKR(emp.netSalary)}
                          </td>
                          <td className="py-2 px-3 text-right text-[10px]">
                            {isNegative ? (
                              <div className="font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded border border-rose-200 inline-block font-mono">
                                Deficit (No Disbursal)
                              </div>
                            ) : emp.paymentMethod === 'CROSS_CHEQUE' ? (
                              <div className="font-semibold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 inline-block font-mono">
                                Cr. Cheque: {formatPKR(emp.netSalary)}
                              </div>
                            ) : (
                              <>
                                {Number(emp.bankTransferPayable) > 0 && (
                                  <div className="text-slate-700 font-mono">Bank: {formatPKR(emp.bankTransferPayable)}</div>
                                )}
                                {Number(emp.cashSalaryPayable) > 0 && (
                                  <div className="text-amber-700 font-medium font-mono">
                                    Cash: {formatPKR(emp.cashSalaryPayable)}
                                  </div>
                                )}
                              </>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center text-[10px]">
                            {grossVar !== null && grossVar !== undefined ? (
                              <div
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-semibold ${
                                  grossVar > 15
                                    ? 'bg-amber-100 text-amber-800'
                                    : grossVar < -15
                                    ? 'bg-purple-100 text-purple-800'
                                    : 'text-slate-600'
                                }`}
                              >
                                {grossVar > 0 ? (
                                  <TrendingUp className="w-3 h-3 text-emerald-600" />
                                ) : grossVar < 0 ? (
                                  <TrendingDown className="w-3 h-3 text-red-600" />
                                ) : null}
                                <span>{grossVar > 0 ? `+${grossVar}%` : `${grossVar}%`}</span>
                              </div>
                            ) : (
                              <span className="text-slate-400">New / First</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center align-middle">
                            <div className="flex flex-col items-stretch gap-1 w-[124px] mx-auto">
                              <button
                                type="button"
                                onClick={() => handleOpenDrilldown(emp)}
                                className="w-full inline-flex items-center justify-start gap-1.5 px-2.5 py-1 text-[10px] font-semibold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded whitespace-nowrap transition-colors cursor-pointer"
                                title="View Component Breakdown"
                                aria-label={`Breakdown ${emp.employeeName}`}
                              >
                                <Layers className="w-3.5 h-3.5 shrink-0" />
                                <span>Breakdown</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenDraftSlip(emp)}
                                className="w-full inline-flex items-center justify-start gap-1.5 px-2.5 py-1 text-[10px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded whitespace-nowrap transition-colors cursor-pointer"
                                title="Preview Draft Salary Slip"
                                aria-label={`Draft Slip ${emp.employeeName}`}
                              >
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span>Draft Slip</span>
                              </button>
                              {canModifyDraftExclusions && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickRecalculateEmployees(
                                      [emp.employeeId],
                                      `${emp.employeeName} (${emp.employeeCode})`
                                    )
                                  }
                                  disabled={Boolean(recalculatingEmpId)}
                                  className="w-full inline-flex items-center justify-start gap-1.5 px-2.5 py-1 text-[10px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
                                  title="Recalculate salary only for this employee using latest leaves, loans & adjustments"
                                  aria-label={`Recalculate ${emp.employeeName}`}
                                >
                                  <RefreshCw
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      recalculatingEmpId === emp.employeeId ? 'animate-spin' : ''
                                    }`}
                                  />
                                  <span>{recalculatingEmpId === emp.employeeId ? 'Recalc...' : 'Recalculate'}</span>
                                </button>
                              )}
                              {canModifyDraftExclusions && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenHoldModal(emp)}
                                  className={`w-full inline-flex items-center justify-start gap-1.5 px-2.5 py-1 text-[10px] font-semibold rounded border whitespace-nowrap transition-colors cursor-pointer ${
                                    isNegative || Number(emp.netSalary || 0) <= 0
                                      ? 'bg-rose-100 hover:bg-rose-200 text-rose-900 border-rose-300'
                                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                                  }`}
                                  title="Hold / Exclude this employee from this period's payroll (keeps employee active in Attendance & Leave)"
                                  aria-label={`Hold / Exclude ${emp.employeeName}`}
                                >
                                  <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span>Hold / Exclude</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {/* Grand Totals Footer */}
                <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900 text-[11px]">
                  <tr>
                    <td colSpan={canModifyDraftExclusions ? 5 : 4} className="py-2.5 px-3 text-right">
                      GRAND TOTALS ({filteredEmployees.length} EMPLOYEES):
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono">
                      PKR{' '}
                      {formatPKR(
                        filteredEmployees.reduce((acc, curr) => acc + Number(curr.basicSalary || 0), 0)
                      )}
                    </td>
                    {dynamicAllowanceCols.map((col) => {
                      const total = filteredEmployees.reduce((acc, curr) => acc + col.getter(curr), 0);
                      return (
                        <td key={col.key} className="py-2.5 px-2.5 text-right font-mono bg-indigo-100/50 text-indigo-950">
                          PKR {formatPKR(total)}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-2.5 text-right font-mono">
                      PKR{' '}
                      {formatPKR(
                        filteredEmployees.reduce((acc, curr) => acc + getOvertimeAmount(curr), 0)
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono">
                      PKR{' '}
                      {formatPKR(
                        filteredEmployees.reduce((acc, curr) => acc + getBonusArrears(curr), 0)
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono bg-slate-200/60 font-black">
                      PKR{' '}
                      {formatPKR(
                        filteredEmployees.reduce((acc, curr) => acc + getGrossPay(curr), 0)
                      )}
                    </td>
                    {dynamicDeductionCols.map((col) => {
                      const total = filteredEmployees.reduce((acc, curr) => acc + col.getter(curr), 0);
                      return (
                        <td key={col.key} className="py-2.5 px-3 text-right font-mono bg-rose-50/40 text-rose-900">
                          PKR {formatPKR(total)}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-right font-mono text-rose-800 bg-rose-100/60 font-bold">
                      PKR{' '}
                      {formatPKR(
                        filteredEmployees.reduce((acc, curr) => acc + Number(curr.totalDeductions || 0), 0)
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-800 bg-emerald-100/60 font-extrabold">
                      PKR{' '}
                      {formatPKR(
                        filteredEmployees.reduce((acc, curr) => acc + Number(curr.netSalary || 0), 0)
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[10px]">
                      <div>
                        B: PKR{' '}
                        {formatPKR(
                          filteredEmployees.reduce(
                            (acc, curr) => acc + Number(curr.bankTransferPayable || 0),
                            0
                          )
                        )}
                      </div>
                      <div className="text-amber-800">
                        C: PKR{' '}
                        {formatPKR(
                          filteredEmployees.reduce(
                            (acc, curr) => acc + Number(curr.cashSalaryPayable || 0),
                            0
                          )
                        )}
                      </div>
                    </td>
                    <td colSpan={2} className="py-2.5 px-3 text-center text-slate-500 font-mono">
                      DRAFT PROVISIONAL
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Empty State */
        <div className="space-y-4">
          {heldEmployees.length > 0 && (
            <div className="bg-amber-50/70 border border-amber-300 rounded-xl overflow-hidden shadow-xs">
              <div className="px-4 py-3 bg-amber-100/80 border-b border-amber-200 flex items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <PauseCircle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                      Held / Excluded from Payroll ({heldEmployees.length}) — {selectedPeriod?.periodName}
                    </h3>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      These employees will be skipped when Draft Payroll is calculated, while remaining Active in Attendance &amp; Leave.
                    </p>
                  </div>
                </div>
              </div>
              <div className="divide-y divide-amber-100 bg-white">
                {heldEmployees.map((excl) => (
                  <div key={excl.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {excl.employeeName} <span className="font-mono text-slate-500">({excl.employeeCode})</span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {EXCLUSION_CATEGORY_LABELS[excl.exclusionType] || excl.exclusionType} &bull; {excl.reason}
                      </div>
                    </div>
                    {canModifyDraftExclusions && (
                      <button
                        type="button"
                        onClick={() => handleReleaseEmployeeHold(excl)}
                        disabled={releasingExclusionId === excl.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-md"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Release to Payroll
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-xs">
            <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <Calculator className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800">No Draft Payroll Calculated</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto mt-1 mb-6">
              Calculate a provisional draft for {selectedPeriod?.periodName} to inspect preliminary salaries,
              download the Excel salary sheet, and verify components before posting.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => handleOpenPrecheck('ALL')}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm rounded-lg shadow-xs"
              >
                <Play className="w-4 h-4" />
                Calculate Draft Payroll
              </button>
              {canModifyDraftExclusions && (
                <button
                  type="button"
                  onClick={() => handleOpenHoldModal()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-medium text-sm rounded-lg shadow-xs"
                >
                  <PauseCircle className="w-4 h-4" />
                  Hold Employee Before Calculation
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. PRECHECK & CALCULATION MODAL */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isPrecheckModalOpen}
        onClose={() => !calculating && setIsPrecheckModalOpen(false)}
        title="Draft Payroll Precheck & Selective Calculation"
        subtitle={`Audit and targeted scope calculation for ${precheckData?.period.periodName || 'Selected Period'}`}
        maxWidth="4xl"
      >
        <div className="space-y-5 p-2">
          {precheckLoading ? (
            <div className="py-12 text-center text-slate-500">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
              <span>Analyzing payroll period inputs and organizational groupings...</span>
            </div>
          ) : precheckData ? (
            <>
              {/* Critical Blockers */}
              {precheckData.criticalBlockers.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                  <div className="flex items-center gap-2 text-red-800 font-bold text-sm mb-2">
                    <XCircle className="w-4 h-4" />
                    Calculation Blocked by Critical Financial Controls:
                  </div>
                  <ul className="list-disc list-inside text-xs text-red-700 space-y-1">
                    {precheckData.criticalBlockers.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Status Grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase">Fiscal Year</span>
                  <div className="text-sm font-bold text-slate-900 mt-1">
                    {precheckData.fiscalYear?.fiscalYearCode || 'None Assigned'}
                  </div>
                  <span className="text-[10px] text-slate-500">
                    Status: {formatStatusLabel(precheckData.fiscalYear?.status, 'N/A')}
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase">Active Employees</span>
                  <div className="text-sm font-bold text-slate-900 mt-1">
                    {precheckData.employeeCount} Employees
                  </div>
                  <span className="text-[10px] text-emerald-600 font-medium">
                    {precheckData.heldEmployeesCount && precheckData.heldEmployeesCount > 0
                      ? `${precheckData.heldEmployeesCount} Held / Excluded from Pay`
                      : 'Headcount Ready'}
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase">Daily Attendance</span>
                  <div className="text-sm font-bold text-slate-900 mt-1">
                    {precheckData.attendanceReadyCount} of {precheckData.employeeCount} Ready
                  </div>
                  <span
                    className={`text-[10px] font-medium ${
                      precheckData.attendanceMissingCount > 0 ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  >
                    {precheckData.attendanceMissingCount > 0
                      ? `${precheckData.attendanceMissingCount} missing daily inputs`
                      : 'Attendance Finalized'}
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase">Salary Structures</span>
                  <div className="text-sm font-bold text-slate-900 mt-1">
                    {precheckData.structuresConfiguredCount} Assigned
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {precheckData.structuresMissingCount > 0
                      ? `${precheckData.structuresMissingCount} unassigned (fallback used)`
                      : 'All Structures Configured'}
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase">Fuel Allowance</span>
                  <div className="text-sm font-bold text-slate-900 mt-1">
                    {precheckData.fuelRateConfigured ? `PKR ${precheckData.activeFuelRate}/L` : 'Unconfigured'}
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {precheckData.fuelAllocatedCount} employee(s) allocated
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase">Statutory (Tax/EOBI)</span>
                  <div className="text-sm font-bold text-slate-900 mt-1">
                    {precheckData.taxRulesConfigured && precheckData.eobiConfigured ? 'Active' : 'Warning'}
                  </div>
                  <span className="text-[10px] text-slate-500">
                    EOBI: {precheckData.eobiConfigured ? 'Yes' : 'No'} &bull; PESSI:{' '}
                    {precheckData.pessiConfigured ? 'Yes' : 'No'}
                  </span>
                </div>
              </div>

              {/* Warnings List */}
              {precheckData.warnings.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5">
                  <div className="flex items-center gap-1.5 text-amber-900 font-bold text-xs mb-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    Notice & Non-Blocking Warnings:
                  </div>
                  <ul className="list-disc list-inside text-xs text-amber-800 space-y-0.5">
                    {precheckData.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Calculation Scope Selector */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                      <Filter className="w-3.5 h-3.5 text-indigo-600" />
                      Salary Calculation Scope
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Calculate all employees or target specific groups, departments, employees, or custom combinations.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg shrink-0">
                    {matchedScopeEmployees.length} of {precheckData.employeeCount} Matched
                  </span>
                </div>

                {/* Scope Mode Tabs */}
                <div className="p-3 border-b border-slate-200 bg-slate-50/40 flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: 'All Eligible Employees', icon: Users },
                      { id: 'GROUP', label: 'Group-wise', icon: Layers },
                      { id: 'DEPARTMENT', label: 'Department-wise', icon: Building },
                      { id: 'EMPLOYEE', label: 'Employee-wise', icon: CheckCircle2 },
                      { id: 'COMBINATION', label: 'Combination-wise', icon: Filter },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = calcScopeMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setCalcScopeMode(tab.id);
                          setPrecheckError(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Scope Filter Body */}
                <div className="p-4 space-y-4">
                  {calcScopeMode === 'ALL' && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700 flex items-center justify-between gap-3">
                      <div>
                        <strong className="text-slate-900 block">Full Company Calculation</strong>
                        <span>
                          Calculates or refreshes payroll for all {precheckData.employeeCount} eligible active employee(s)
                          {precheckData.heldEmployeesCount ? ` (${precheckData.heldEmployeesCount} on hold excluded)` : ''}.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Group-wise */}
                  {calcScopeMode === 'GROUP' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700">
                          Select one or more employee groupings:
                        </span>
                        <div className="flex items-center gap-1.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() => setCalcComboLogic('ALL')}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                              calcComboLogic === 'ALL'
                                ? 'bg-white text-indigo-700 shadow-2xs'
                                : 'text-slate-600'
                            }`}
                          >
                            Match ALL Selected
                          </button>
                          <button
                            type="button"
                            onClick={() => setCalcComboLogic('ANY')}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                              calcComboLogic === 'ANY'
                                ? 'bg-white text-indigo-700 shadow-2xs'
                                : 'text-slate-600'
                            }`}
                          >
                            Include ANY Selected
                          </button>
                        </div>
                      </div>

                      {!precheckData.scopeOptions?.employeeCategories.length &&
                      !precheckData.scopeOptions?.employmentTypes.length &&
                      !precheckData.scopeOptions?.costCentres.length &&
                      !precheckData.scopeOptions?.sections.length ? (
                        <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                          No Employee Categories, Employment Types, Cost Centres, or Sections are assigned to active employees yet. Use Department-wise or Employee-wise selection.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {(precheckData.scopeOptions?.employeeCategories.length || 0) > 0 && (
                            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold text-slate-700 uppercase">
                                  Employee Categories / Groups
                                </span>
                                {scopeCategoryIds.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setScopeCategoryIds([])}
                                    className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                                  >
                                    Clear ({scopeCategoryIds.length})
                                  </button>
                                )}
                              </div>
                              <div className="space-y-1 max-h-36 overflow-y-auto">
                                {precheckData.scopeOptions?.employeeCategories.map((cat) => (
                                  <label
                                    key={cat.id}
                                    className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-white cursor-pointer text-xs"
                                  >
                                    <span className="flex items-center gap-2 text-slate-800">
                                      <input
                                        type="checkbox"
                                        checked={scopeCategoryIds.includes(cat.id)}
                                        onChange={() => toggleScopeSelection(setScopeCategoryIds, cat.id)}
                                        className="rounded text-indigo-600 focus:ring-indigo-500"
                                      />
                                      {cat.name}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 px-1.5 py-0.5 rounded">
                                      {cat.count ?? 0}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}

                          {(precheckData.scopeOptions?.employmentTypes.length || 0) > 0 && (
                            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold text-slate-700 uppercase">
                                  Employment Types
                                </span>
                                {scopeEmpTypeIds.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setScopeEmpTypeIds([])}
                                    className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                                  >
                                    Clear ({scopeEmpTypeIds.length})
                                  </button>
                                )}
                              </div>
                              <div className="space-y-1 max-h-36 overflow-y-auto">
                                {precheckData.scopeOptions?.employmentTypes.map((t) => (
                                  <label
                                    key={t.id}
                                    className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-white cursor-pointer text-xs"
                                  >
                                    <span className="flex items-center gap-2 text-slate-800">
                                      <input
                                        type="checkbox"
                                        checked={scopeEmpTypeIds.includes(t.id)}
                                        onChange={() => toggleScopeSelection(setScopeEmpTypeIds, t.id)}
                                        className="rounded text-indigo-600 focus:ring-indigo-500"
                                      />
                                      {t.name}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 px-1.5 py-0.5 rounded">
                                      {t.count ?? 0}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}

                          {(precheckData.scopeOptions?.costCentres.length || 0) > 0 && (
                            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold text-slate-700 uppercase">
                                  Cost Centres
                                </span>
                                {scopeCostCentreIds.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setScopeCostCentreIds([])}
                                    className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                                  >
                                    Clear ({scopeCostCentreIds.length})
                                  </button>
                                )}
                              </div>
                              <div className="space-y-1 max-h-36 overflow-y-auto">
                                {precheckData.scopeOptions?.costCentres.map((cc) => (
                                  <label
                                    key={cc.id}
                                    className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-white cursor-pointer text-xs"
                                  >
                                    <span className="flex items-center gap-2 text-slate-800">
                                      <input
                                        type="checkbox"
                                        checked={scopeCostCentreIds.includes(cc.id)}
                                        onChange={() => toggleScopeSelection(setScopeCostCentreIds, cc.id)}
                                        className="rounded text-indigo-600 focus:ring-indigo-500"
                                      />
                                      {cc.name}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 px-1.5 py-0.5 rounded">
                                      {cc.count ?? 0}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}

                          {(precheckData.scopeOptions?.sections.length || 0) > 0 && (
                            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold text-slate-700 uppercase">
                                  Sections
                                </span>
                                {scopeSectionIds.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setScopeSectionIds([])}
                                    className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                                  >
                                    Clear ({scopeSectionIds.length})
                                  </button>
                                )}
                              </div>
                              <div className="space-y-1 max-h-36 overflow-y-auto">
                                {precheckData.scopeOptions?.sections.map((sec) => (
                                  <label
                                    key={sec.id}
                                    className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-white cursor-pointer text-xs"
                                  >
                                    <span className="flex items-center gap-2 text-slate-800">
                                      <input
                                        type="checkbox"
                                        checked={scopeSectionIds.includes(sec.id)}
                                        onChange={() => toggleScopeSelection(setScopeSectionIds, sec.id)}
                                        className="rounded text-indigo-600 focus:ring-indigo-500"
                                      />
                                      {sec.name}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 px-1.5 py-0.5 rounded">
                                      {sec.count ?? 0}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Department-wise */}
                  {calcScopeMode === 'DEPARTMENT' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700">
                          Select one or more departments:
                        </span>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              setScopeDeptIds((precheckData.scopeOptions?.departments || []).map((d) => d.id))
                            }
                            className="text-indigo-600 hover:underline font-medium cursor-pointer"
                          >
                            Select All
                          </button>
                          <button
                            type="button"
                            onClick={() => setScopeDeptIds([])}
                            className="text-slate-500 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>

                      {(precheckData.scopeOptions?.departments.length || 0) === 0 ? (
                        <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                          No departments assigned to active eligible employees.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-1">
                          {precheckData.scopeOptions?.departments.map((dept) => {
                            const checked = scopeDeptIds.includes(dept.id);
                            return (
                              <label
                                key={dept.id}
                                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-indigo-50 border-indigo-300 text-indigo-950 font-semibold'
                                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <span className="flex items-center gap-2 truncate">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleScopeSelection(setScopeDeptIds, dept.id)}
                                    className="rounded text-indigo-600 focus:ring-indigo-500 shrink-0"
                                  />
                                  <span className="truncate">{dept.name}</span>
                                </span>
                                <span className="text-[10px] font-mono text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded shrink-0">
                                  {dept.count ?? 0}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Employee-wise */}
                  {calcScopeMode === 'EMPLOYEE' && (
                    <div className="space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="relative flex-1">
                          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Search by employee ID, name, department, or category..."
                            value={scopeEmpSearch}
                            onChange={(e) => setScopeEmpSearch(e.target.value)}
                            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                        <div className="flex items-center gap-2 text-[11px] shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setScopeEmployeeIds((prev) =>
                                Array.from(new Set([...prev, ...filteredScopePickerEmployees.map((e) => e.id)]))
                              )
                            }
                            className="text-indigo-600 hover:underline font-medium cursor-pointer"
                          >
                            Select Visible ({filteredScopePickerEmployees.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setScopeEmployeeIds([])}
                            className="text-slate-500 hover:underline cursor-pointer"
                          >
                            Clear ({scopeEmployeeIds.length})
                          </button>
                        </div>
                      </div>

                      <div className="border border-slate-200 rounded-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                        {filteredScopePickerEmployees.length === 0 ? (
                          <div className="p-4 text-center text-xs text-slate-400">
                            No eligible employees match "{scopeEmpSearch}".
                          </div>
                        ) : (
                          filteredScopePickerEmployees.map((emp) => {
                            const checked = scopeEmployeeIds.includes(emp.id);
                            return (
                              <label
                                key={emp.id}
                                className={`flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition-colors ${
                                  checked ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                                }`}
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleScopeSelection(setScopeEmployeeIds, emp.id)}
                                    className="rounded text-indigo-600 focus:ring-indigo-500 shrink-0"
                                  />
                                  <span className="font-mono text-[11px] text-slate-500 shrink-0">
                                    {emp.employeeCode}
                                  </span>
                                  <span className="font-semibold text-slate-900 truncate">{emp.fullName}</span>
                                </span>
                                <span className="text-[10px] text-slate-500 truncate max-w-[45%]">
                                  {[emp.departmentName, emp.employeeCategoryName, emp.employmentTypeName]
                                    .filter(Boolean)
                                    .join(' • ') || '—'}
                                </span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  {/* Combination-wise */}
                  {calcScopeMode === 'COMBINATION' && (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
                        <span className="text-slate-700 font-medium">
                          Combine Departments, Groups, Cost Centres &amp; Specific Employees:
                        </span>
                        <div className="flex items-center gap-1.5 bg-white p-0.5 rounded-lg border border-slate-200 shrink-0">
                          <button
                            type="button"
                            onClick={() => setCalcComboLogic('ALL')}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                              calcComboLogic === 'ALL'
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            Match ALL Criteria
                          </button>
                          <button
                            type="button"
                            onClick={() => setCalcComboLogic('ANY')}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                              calcComboLogic === 'ANY'
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            Include ANY Selected
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {/* Departments in Combination */}
                        {(precheckData.scopeOptions?.departments.length || 0) > 0 && (
                          <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-[11px] font-bold text-slate-700 uppercase">Departments</span>
                              {scopeDeptIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setScopeDeptIds([])}
                                  className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                                >
                                  Clear ({scopeDeptIds.length})
                                </button>
                              )}
                            </div>
                            <div className="space-y-1 max-h-32 overflow-y-auto">
                              {precheckData.scopeOptions?.departments.map((d) => (
                                <label
                                  key={d.id}
                                  className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-white cursor-pointer text-xs"
                                >
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={scopeDeptIds.includes(d.id)}
                                      onChange={() => toggleScopeSelection(setScopeDeptIds, d.id)}
                                      className="rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                    {d.name}
                                  </span>
                                  <span className="text-[10px] font-mono text-slate-500">{d.count ?? 0}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Employee Categories / Groups in Combination */}
                        {(precheckData.scopeOptions?.employeeCategories.length || 0) > 0 && (
                          <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-[11px] font-bold text-slate-700 uppercase">
                                Employee Groups / Categories
                              </span>
                              {scopeCategoryIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setScopeCategoryIds([])}
                                  className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                                >
                                  Clear ({scopeCategoryIds.length})
                                </button>
                              )}
                            </div>
                            <div className="space-y-1 max-h-32 overflow-y-auto">
                              {precheckData.scopeOptions?.employeeCategories.map((c) => (
                                <label
                                  key={c.id}
                                  className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-white cursor-pointer text-xs"
                                >
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={scopeCategoryIds.includes(c.id)}
                                      onChange={() => toggleScopeSelection(setScopeCategoryIds, c.id)}
                                      className="rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                    {c.name}
                                  </span>
                                  <span className="text-[10px] font-mono text-slate-500">{c.count ?? 0}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Employment Types in Combination */}
                        {(precheckData.scopeOptions?.employmentTypes.length || 0) > 0 && (
                          <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-[11px] font-bold text-slate-700 uppercase">
                                Employment Types
                              </span>
                              {scopeEmpTypeIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setScopeEmpTypeIds([])}
                                  className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                                >
                                  Clear ({scopeEmpTypeIds.length})
                                </button>
                              )}
                            </div>
                            <div className="space-y-1 max-h-32 overflow-y-auto">
                              {precheckData.scopeOptions?.employmentTypes.map((t) => (
                                <label
                                  key={t.id}
                                  className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-white cursor-pointer text-xs"
                                >
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={scopeEmpTypeIds.includes(t.id)}
                                      onChange={() => toggleScopeSelection(setScopeEmpTypeIds, t.id)}
                                      className="rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                    {t.name}
                                  </span>
                                  <span className="text-[10px] font-mono text-slate-500">{t.count ?? 0}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Cost Centres & Sections in Combination */}
                        {((precheckData.scopeOptions?.costCentres.length || 0) > 0 ||
                          (precheckData.scopeOptions?.sections.length || 0) > 0) && (
                          <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50 space-y-2">
                            {(precheckData.scopeOptions?.costCentres.length || 0) > 0 && (
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-[11px] font-bold text-slate-700 uppercase">
                                    Cost Centres
                                  </span>
                                  {scopeCostCentreIds.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setScopeCostCentreIds([])}
                                      className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                                    >
                                      Clear ({scopeCostCentreIds.length})
                                    </button>
                                  )}
                                </div>
                                <div className="space-y-1 max-h-24 overflow-y-auto">
                                  {precheckData.scopeOptions?.costCentres.map((cc) => (
                                    <label
                                      key={cc.id}
                                      className="flex items-center justify-between gap-2 px-2 py-0.5 rounded hover:bg-white cursor-pointer text-xs"
                                    >
                                      <span className="flex items-center gap-2">
                                        <input
                                          type="checkbox"
                                          checked={scopeCostCentreIds.includes(cc.id)}
                                          onChange={() => toggleScopeSelection(setScopeCostCentreIds, cc.id)}
                                          className="rounded text-indigo-600 focus:ring-indigo-500"
                                        />
                                        {cc.name}
                                      </span>
                                      <span className="text-[10px] font-mono text-slate-500">{cc.count ?? 0}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            )}

                            {(precheckData.scopeOptions?.sections.length || 0) > 0 && (
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-[11px] font-bold text-slate-700 uppercase">
                                    Sections
                                  </span>
                                  {scopeSectionIds.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setScopeSectionIds([])}
                                      className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                                    >
                                      Clear ({scopeSectionIds.length})
                                    </button>
                                  )}
                                </div>
                                <div className="space-y-1 max-h-24 overflow-y-auto">
                                  {precheckData.scopeOptions?.sections.map((sec) => (
                                    <label
                                      key={sec.id}
                                      className="flex items-center justify-between gap-2 px-2 py-0.5 rounded hover:bg-white cursor-pointer text-xs"
                                    >
                                      <span className="flex items-center gap-2">
                                        <input
                                          type="checkbox"
                                          checked={scopeSectionIds.includes(sec.id)}
                                          onChange={() => toggleScopeSelection(setScopeSectionIds, sec.id)}
                                          className="rounded text-indigo-600 focus:ring-indigo-500"
                                        />
                                        {sec.name}
                                      </span>
                                      <span className="text-[10px] font-mono text-slate-500">{sec.count ?? 0}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Optional Employee Picker inside Combination */}
                      <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/40 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-700 uppercase">
                            Additional Specific Employees (Optional)
                          </span>
                          {scopeEmployeeIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setScopeEmployeeIds([])}
                              className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                            >
                              Clear Employees ({scopeEmployeeIds.length})
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Filter employees by code or name..."
                            value={scopeEmpSearch}
                            onChange={(e) => setScopeEmpSearch(e.target.value)}
                            className="w-full pl-8 pr-3 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-28 overflow-y-auto">
                          {filteredScopePickerEmployees.map((emp) => (
                            <label
                              key={emp.id}
                              className="flex items-center gap-2 px-2 py-1 rounded hover:bg-white cursor-pointer text-xs"
                            >
                              <input
                                type="checkbox"
                                checked={scopeEmployeeIds.includes(emp.id)}
                                onChange={() => toggleScopeSelection(setScopeEmployeeIds, emp.id)}
                                className="rounded text-indigo-600 focus:ring-indigo-500 shrink-0"
                              />
                              <span className="font-mono text-[10px] text-slate-500">{emp.employeeCode}</span>
                              <span className="text-slate-800 truncate">{emp.fullName}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Live Scope Preview & Merge Status Box */}
                  <div
                    className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                      calcScopeMode !== 'ALL' && matchedScopeEmployees.length === 0
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-indigo-50/60 border-indigo-200 text-indigo-950'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                      <span>Preview: {currentScopeSummary}</span>
                      {precheckData.hasActiveDraft && calcScopeMode !== 'ALL' && matchedScopeEmployees.length > 0 && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                          Smart Merge into {precheckData.activeDraftBatchNumber}
                        </span>
                      )}
                    </div>
                    {calcScopeMode !== 'ALL' && matchedScopeEmployees.length === 0 ? (
                      <p className="text-[11px] text-amber-800">
                        Select at least one filter above that matches active eligible employees.
                      </p>
                    ) : (
                      <>
                        {calcScopeMode !== 'ALL' && matchedScopeEmployees.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {matchedScopeEmployees.slice(0, 8).map((emp) => (
                              <span
                                key={emp.id}
                                className="px-2 py-0.5 bg-white border border-indigo-200 rounded text-[10px] font-medium text-slate-700"
                              >
                                {emp.employeeCode} &bull; {emp.fullName}
                              </span>
                            ))}
                            {matchedScopeEmployees.length > 8 && (
                              <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded text-[10px] font-semibold">
                                +{matchedScopeEmployees.length - 8} more
                              </span>
                            )}
                          </div>
                        )}
                        {precheckData.hasActiveDraft && (
                          <p className="text-[11px] opacity-90">
                            {calcScopeMode === 'ALL'
                              ? `Full recalculation will create a fresh draft batch replacing ${precheckData.activeDraftBatchNumber}.`
                              : `Only the ${matchedScopeEmployees.length} matched employee(s) will be recalculated and updated inside ${precheckData.activeDraftBatchNumber}; all other employees remain unchanged.`}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Optional Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Draft Calculation Notes (Optional):
                </label>
                <input
                  type="text"
                  placeholder="e.g., Recalculated after leave & loan adjustment"
                  value={calcNotes}
                  onChange={(e) => setCalcNotes(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {precheckError && (
                <div className="bg-red-50 border border-red-200 text-red-800 text-xs px-3 py-2 rounded-lg flex items-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{precheckError}</span>
                </div>
              )}

              {/* Modal Actions */}
              <div className="flex justify-end items-center gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsPrecheckModalOpen(false)}
                  disabled={calculating}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteDraftCalculation}
                  disabled={
                    !precheckData.canProceedWithCalculation ||
                    calculating ||
                    (calcScopeMode !== 'ALL' && matchedScopeEmployees.length === 0)
                  }
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 rounded-lg shadow-xs"
                >
                  {calculating ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Calculating Draft Payroll...
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      {calcScopeMode !== 'ALL'
                        ? precheckData.hasActiveDraft
                          ? `Recalculate ${matchedScopeEmployees.length} Employee(s) in Draft`
                          : `Calculate Targeted Draft (${matchedScopeEmployees.length})`
                        : precheckData.hasActiveDraft
                        ? 'Recalculate All & Overwrite Draft'
                        : 'Execute Draft Calculation'}
                    </>
                  )}
                </button>
              </div>
            </>
          ) : precheckError ? (
            <div className="bg-red-50 border border-red-200 text-red-800 text-xs px-4 py-3 rounded-lg">
              {precheckError}
            </div>
          ) : null}
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* 2. EMPLOYEE COMPONENT DRILLDOWN MODAL */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isDrilldownModalOpen}
        onClose={() => setIsDrilldownModalOpen(false)}
        title={`Component Breakdown: ${drilldownEmpResult?.employeeName || 'Employee'}`}
        subtitle={`${drilldownEmpResult?.employeeCode} • ${drilldownEmpResult?.departmentName || '—'}`}
        maxWidth="3xl"
      >
        <div className="space-y-4 p-2">
          {drilldownLoading ? (
            <div className="py-8 text-center text-slate-400">Loading component drilldown...</div>
          ) : (
            <>
              {/* Notice Banner */}
              {drilldownNotice && (
                <div
                  className={`rounded-lg border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                    drilldownNotice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium">
                    {drilldownNotice.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{drilldownNotice.message}</span>
                  </div>
                  {drilldownNotice.showRecalculate && (
                    <button
                      type="button"
                      disabled={calculating}
                      onClick={handleRecalculateFromDrilldown}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-2xs cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${calculating ? 'animate-spin' : ''}`} />
                      <span>{calculating ? 'Recalculating...' : 'Recalculate Draft Now'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Summary Header */}
              <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500">Gross Earnings:</span>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    PKR {formatPKR(getGrossPay(drilldownEmpResult))}
                  </div>
                  {drilldownEmpResult &&
                    Math.round(Number(drilldownEmpResult.grossSalary || 0)) !==
                      Math.round(getGrossPay(drilldownEmpResult)) && (
                      <div className="text-[10px] text-slate-400">
                        Pkg Gross: PKR {formatPKR(drilldownEmpResult.grossSalary)}
                      </div>
                    )}
                </div>
                <div>
                  <span className="text-slate-500">Total Deductions (-):</span>
                  <div className="text-sm font-bold text-red-600 mt-0.5">
                    -PKR {formatPKR(drilldownEmpResult?.totalDeductions)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Net Take-Home:</span>
                  <div className="text-sm font-bold text-emerald-700 mt-0.5">
                    PKR {formatPKR(drilldownEmpResult?.netSalary)}
                  </div>
                </div>
              </div>

              {/* Components Table */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 font-semibold text-slate-700">
                    <tr>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Component Name</th>
                      <th className="py-2 px-3">Code</th>
                      <th className="py-2 px-3">Source</th>
                      <th className="py-2 px-3 text-right">Amount (PKR)</th>
                      {canModifyDraftExclusions && <th className="py-2 px-3 text-center">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {drilldownComponents.length === 0 ? (
                      <tr>
                        <td colSpan={canModifyDraftExclusions ? 6 : 5} className="py-4 text-center text-slate-400">
                          No itemized component records available.
                        </td>
                      </tr>
                    ) : (
                      drilldownComponents.map((c) => {
                        const isRemovableAdjustment =
                          canModifyDraftExclusions &&
                          c.sourceModule === 'MANUAL_ADJUSTMENT' &&
                          Boolean(c.sourceRecordId);
                        const isConfirming = confirmRemoveAdjId === c.sourceRecordId;
                        const isRemoving = removingAdjId === c.sourceRecordId;

                        return (
                          <tr key={c.id} className="hover:bg-slate-50">
                            <td className="py-2 px-3">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  c.componentType === 'EARNING'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : c.componentType === 'DEDUCTION'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {formatComponentTypeLabel(c.componentType)}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-800">
                              {c.componentName}
                              {c.calculationExplanation && (
                                <div className="text-[10px] text-slate-400 font-normal">
                                  {c.calculationExplanation}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-500">{c.componentCode}</td>
                            <td className="py-2 px-3 text-slate-500 text-[10px]">{c.sourceModule}</td>
                            {(() => {
                              const rawAmt = Number(c.amount || 0);
                              const isNegDeduction = c.componentType === 'DEDUCTION' && rawAmt < 0;
                              const isNegEarning = c.componentType === 'EARNING' && rawAmt < 0;
                              const colorClass = isNegDeduction
                                ? 'text-emerald-700'
                                : isNegEarning || c.componentType === 'DEDUCTION'
                                ? 'text-red-600'
                                : 'text-slate-900';
                              const sign =
                                c.componentType === 'DEDUCTION'
                                  ? rawAmt < 0
                                    ? '+'
                                    : '-'
                                  : rawAmt < 0
                                  ? '-'
                                  : '';
                              return (
                                <td className={`py-2 px-3 text-right font-mono font-semibold ${colorClass}`}>
                                  {sign}
                                  {formatPKR(Math.abs(rawAmt))}
                                </td>
                              );
                            })()}
                            {canModifyDraftExclusions && (
                              <td className="py-2 px-3 text-center whitespace-nowrap">
                                {isRemovableAdjustment ? (
                                  isConfirming ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={isRemoving}
                                        onClick={() => handleRemoveManualAdjustmentFromDrilldown(c)}
                                        className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[10px] font-bold cursor-pointer"
                                      >
                                        {isRemoving ? 'Removing...' : 'Confirm Remove'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isRemoving}
                                        onClick={() => setConfirmRemoveAdjId(null)}
                                        className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-[10px] font-medium cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmRemoveAdjId(c.sourceRecordId || null)}
                                      aria-label={`Remove ${c.componentName}`}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Remove</span>
                                    </button>
                                  )
                                ) : (
                                  <span className="text-[10px] text-slate-300">—</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between items-center pt-2 gap-2">
                <div>
                  {canModifyDraftExclusions && drilldownEmpResult && (
                    <button
                      type="button"
                      disabled={calculating}
                      onClick={handleRecalculateFromDrilldown}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg shadow-2xs cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${calculating ? 'animate-spin' : ''}`} />
                      {calculating ? 'Recalculating Employee...' : 'Recalculate This Employee'}
                    </button>
                  )}
                </div>
                <button
                  onClick={() => setIsDrilldownModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Close
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* 3. INDIVIDUAL DRAFT SALARY SLIP MODAL */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isDraftSlipModalOpen}
        onClose={() => setIsDraftSlipModalOpen(false)}
        title="Provisional Draft Salary Slip"
        subtitle="DRAFT — NOT POSTED — NOT AUTHORISED FOR OFFICIAL PAYMENT"
        maxWidth="3xl"
      >
        <div className="p-4 space-y-4 relative border border-dashed border-amber-300 rounded-xl bg-amber-50/20">
          {/* Watermark badge */}
          <div className="bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold px-3 py-1.5 rounded-lg text-center uppercase tracking-wider">
            Draft Salary Slip &bull; Provisional Preview &bull; Not Valid For Bank Transfer
          </div>

          {draftSlipResult && (
            <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs space-y-4">
              {/* Slip Header */}
              <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    {selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Preliminary Draft Salary Slip &bull; Month of {selectedPeriod?.salaryMonth}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <div className="font-mono text-slate-600">Draft Ref: {activeBatch?.batchNumber}</div>
                </div>
              </div>

              {/* Employee Meta Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs bg-slate-50 p-3 rounded-lg">
                <div>
                  <span className="text-slate-400 text-[10px] uppercase">Employee ID</span>
                  <div className="font-semibold text-slate-800">{draftSlipResult.employeeCode}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] uppercase">Employee Name</span>
                  <div className="font-semibold text-slate-800">{draftSlipResult.employeeName}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] uppercase">Department</span>
                  <div className="font-semibold text-slate-800">{draftSlipResult.departmentName || '—'}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] uppercase">Worked Days</span>
                  <div className="font-semibold text-slate-800">
                    {draftSlipResult.workedDays} / {draftSlipResult.workingDays}
                  </div>
                </div>
              </div>

              {/* Earnings & Deductions Two-Column Grid */}
              {(() => {
                const slipRow = {
                  ...draftSlipResult,
                  components:
                    draftSlipComponents.length > 0
                      ? draftSlipComponents
                      : draftSlipResult.components || [],
                };
                const slipAllowances = dynamicAllowanceCols
                  .map((col) => ({ col, amount: col.getter(slipRow) }))
                  .filter((item) => item.amount > 0);
                const slipOt = getOvertimeAmount(slipRow);
                const slipBonusArrears = getBonusArrears(slipRow);
                const slipGrossPay = getGrossPay(slipRow);
                const slipDeductions = dynamicDeductionCols
                  .map((col) => ({ col, amount: col.getter(slipRow) }))
                  .filter((item) => item.amount > 0);

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Earnings Column */}
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <div className="bg-emerald-50 px-3 py-2 font-bold text-emerald-900 text-xs border-b border-slate-200">
                        Gross Earnings &amp; Itemized Allowances
                      </div>
                      <div className="p-3 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Basic Salary:</span>
                          <span className="font-mono font-semibold">PKR {formatPKR(draftSlipResult.basicSalary)}</span>
                        </div>
                        {slipAllowances.map(({ col, amount }) => (
                          <div key={col.key} className="flex justify-between text-indigo-950 bg-indigo-50/40 px-1.5 py-0.5 rounded">
                            <span className="text-slate-700">{col.label}:</span>
                            <span className="font-mono font-semibold">PKR {formatPKR(amount)}</span>
                          </div>
                        ))}
                        {slipOt > 0 && (
                          <div className="flex justify-between">
                            <span className="text-slate-600">Overtime Payment:</span>
                            <span className="font-mono font-semibold">PKR {formatPKR(slipOt)}</span>
                          </div>
                        )}
                        {slipBonusArrears > 0 && (
                          <div className="flex justify-between">
                            <span className="text-slate-600">Bonus / Incentive / Arrears:</span>
                            <span className="font-mono font-semibold">PKR {formatPKR(slipBonusArrears)}</span>
                          </div>
                        )}
                        <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900">
                          <span>Total Gross Earnings:</span>
                          <span className="font-mono">PKR {formatPKR(slipGrossPay)}</span>
                        </div>
                        {Math.round(Number(draftSlipResult.grossSalary || 0)) !== Math.round(slipGrossPay) && (
                          <div className="flex justify-between text-[11px] text-slate-500">
                            <span>Contractual Package Gross:</span>
                            <span className="font-mono">PKR {formatPKR(draftSlipResult.grossSalary)}</span>
                          </div>
                        )}
                        {(Number(draftSlipResult.attendanceDeduction || 0) > 0 || Number(draftSlipResult.lwpDeduction || 0) > 0) && (
                          <div className="flex justify-between text-emerald-850 bg-emerald-50/70 px-2 py-1 rounded font-semibold text-xs border border-emerald-200">
                            <span>Earned Gross (After Working Days):</span>
                            <span className="font-mono">
                              PKR {formatPKR(Math.max(0, Number(draftSlipResult.grossSalary) - Number(draftSlipResult.attendanceDeduction || 0) - Number(draftSlipResult.lwpDeduction || 0)))}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Deductions Column */}
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <div className="bg-red-50 px-3 py-2 font-bold text-red-900 text-xs border-b border-slate-200">
                        Itemized Deductions
                      </div>
                      <div className="p-3 space-y-1.5 text-xs">
                        {slipDeductions.length === 0 ? (
                          <div className="text-slate-400 italic py-2">No deductions applied for this period.</div>
                        ) : (
                          slipDeductions.map(({ col, amount }) => (
                            <div key={col.key} className="flex justify-between text-rose-950 bg-rose-50/40 px-1.5 py-0.5 rounded">
                              <span className="text-slate-700">{col.label}:</span>
                              <div className="text-right">
                                <span className="font-mono font-semibold">PKR {formatPKR(amount)}</span>
                                {col.key === 'DED_TAX' &&
                                  (Number(draftSlipResult.attendanceDeduction || 0) > 0 || Number(draftSlipResult.lwpDeduction || 0) > 0) && (
                                    <div className="text-[9px] text-slate-500">
                                      (Computed on Earned Gross: PKR {formatPKR(Math.max(0, Number(draftSlipResult.grossSalary) - Number(draftSlipResult.attendanceDeduction || 0) - Number(draftSlipResult.lwpDeduction || 0)))})
                                    </div>
                                  )}
                              </div>
                            </div>
                          ))
                        )}
                        <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-rose-700">
                          <span>Total Deductions (-):</span>
                          <span className="font-mono">-PKR {formatPKR(draftSlipResult.totalDeductions)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Net Pay Box */}
              <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-3.5 flex justify-between items-center">
                <div>
                  <span className="text-xs uppercase font-bold text-emerald-800">Provisional Net Pay</span>
                  <div className="text-xs text-emerald-600">Subject to final payroll review & approval</div>
                </div>
                <div className="text-xl font-extrabold text-emerald-900 font-mono">
                  PKR {formatPKR(draftSlipResult.netSalary)}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Slip
            </button>
            <button
              onClick={() => setIsDraftSlipModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-200 hover:bg-slate-300 rounded-lg"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* 4. DISCARD DRAFT MODAL */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isDiscardModalOpen}
        onClose={() => !discarding && setIsDiscardModalOpen(false)}
        title="Discard Draft Payroll Batch"
        subtitle={`Permanently discard batch ${activeBatch?.batchNumber || ''}`}
        maxWidth="lg"
      >
        <div className="space-y-4 p-2">
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs text-red-800 space-y-1">
              <strong className="block text-sm text-red-900">Are you sure you want to discard this draft?</strong>
              <p>
                Draft payroll is a temporary working record. Discarding will permanently remove this draft batch.
              </p>
              <p>
                <strong>Integrity Guarantee:</strong> No official payroll results, employee salary ledgers, loan balances,
                or attendance will be affected. You can recalculate a fresh draft at any time.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Mandatory Reason for Discarding <span className="text-red-500">*</span>:
            </label>
            <textarea
              rows={3}
              placeholder="e.g., Attendance entries were incomplete for Factory Plant 2; recalculating after punch regularization."
              value={discardReason}
              onChange={(e) => setDiscardReason(e.target.value)}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsDiscardModalOpen(false)}
              disabled={discarding}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDiscardDraft}
              disabled={!discardReason.trim() || discarding}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:bg-slate-300 rounded-lg shadow-xs"
            >
              {discarding ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Confirm Discard Draft
            </button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* 5. CONFIRM & POST TO OFFICIAL PAYROLL MODAL */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isPostModalOpen}
        onClose={() => !posting && setIsPostModalOpen(false)}
        title="Confirm & Post Draft to Official Payroll"
        subtitle={`Advance batch ${activeBatch?.batchNumber || ''} to official review & approval`}
        maxWidth="lg"
      >
        <div className="space-y-4 p-2">
          {/* Summary Box */}
          <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 text-xs space-y-2">
            <div className="font-bold text-orange-950 text-sm">Draft Batch Final Summary:</div>
            <div className="grid grid-cols-2 gap-2 text-orange-900">
              <div>
                Period: <strong>{selectedPeriod?.periodName}</strong>
              </div>
              <div>
                Batch: <strong>{activeBatch?.batchNumber}</strong>
              </div>
              <div>
                Employees: <strong>{activeBatch?.totalEmployees}</strong>
              </div>
              <div>
                Net Payable: <strong>PKR {formatPKR(activeBatch?.totalNetSalary)}</strong>
              </div>
            </div>
            <p className="text-[11px] text-orange-800 border-t border-orange-200 pt-2">
              Official records in <code>payrollEmployeeResults</code> will be created with source draft reference{' '}
              <strong>{activeBatch?.batchNumber}</strong>. The period will advance to <strong>Under Review</strong> status for
              management authorization.
            </p>
          </div>

          {/* Negative Net Pay Blocking Card */}
          {negativeEmployees.length > 0 && (
            <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-3.5 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-rose-950 text-sm">
                <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Posting Blocked: {negativeEmployees.length} Employee(s) Have Negative Net Pay</span>
              </div>
              <p className="text-rose-800 text-[11px] leading-relaxed">
                Employees who worked fewer days or have high loan recovery have deductions exceeding their gross earnings. Net salary cannot be negative:
              </p>
              <div className="bg-white/90 rounded-lg p-2 border border-rose-200 max-h-24 overflow-y-auto space-y-1 font-mono text-[11px]">
                {negativeEmployees.map((e) => (
                  <div key={e.id} className="text-rose-950 flex justify-between items-center">
                    <span>{e.employeeName} ({e.employeeCode}) &bull; {e.workedDays} worked days:</span>
                    <strong className="text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded">PKR {formatPKR(e.netSalary)}</strong>
                  </div>
                ))}
              </div>
              <p className="text-rose-700 text-[11px] font-semibold pt-1 border-t border-rose-200">
                Action Required: Use &ldquo;Hold / Exclude&rdquo; in Draft Payroll for employees on full-month unpaid absence (keeps them Active in Attendance), or adjust loan/attendance deductions before posting.
              </p>
            </div>
          )}

          {/* Acknowledgement Checkbox */}
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={postAcknowledge}
                onChange={(e) => setPostAcknowledge(e.target.checked)}
                className="mt-0.5 rounded text-orange-600 focus:ring-orange-500 cursor-pointer"
              />
              <span className="text-xs text-slate-700">
                I confirm that I have reviewed the draft salary sheet, verified fuel and loan calculations, checked
                attendance deductions, and authorize posting to official payroll review.
              </span>
            </label>
          </div>

          {/* Optional Comments */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Posting Comments / Notes (Optional):
            </label>
            <input
              type="text"
              placeholder="e.g., Verified by HR Operations, ready for Payroll Manager review"
              value={postNotes}
              onChange={(e) => setPostNotes(e.target.value)}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsPostModalOpen(false)}
              disabled={posting}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmAndPost}
              disabled={!postAcknowledge || posting || negativeEmployees.length > 0}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 rounded-lg shadow-xs transition-colors"
              title={
                negativeEmployees.length > 0
                  ? 'Cannot post while batch has negative net salary employees'
                  : 'Confirm and advance to official review'
              }
            >
              {posting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Posting to Official Payroll...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  Confirm & Post Official Payroll
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* 6. HOLD / EXCLUDE EMPLOYEE FROM PAYROLL MODAL */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isHoldModalOpen}
        onClose={() => !holdingEmployee && setIsHoldModalOpen(false)}
        title="Hold / Exclude Employee from Payroll"
        subtitle={`Period: ${selectedPeriod?.periodName || ''} (${selectedPeriod?.salaryMonth || ''})`}
        maxWidth="lg"
      >
        <div className="space-y-4 p-2">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
            <PauseCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-semibold text-amber-950">
                Attendance, Leave &amp; HR Master Status Remain Active
              </strong>
              <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                This employee will be excluded only from salary, EOBI, fuel, and loan deductions for{' '}
                <strong>{selectedPeriod?.periodName}</strong>. They will stay <strong>ACTIVE</strong> in Daily
                Attendance, Leave Management, and Attendance Reports so absences continue to be tracked.
              </p>
            </div>
          </div>

          {holdTargetEmpResult ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 text-sm">{holdTargetEmpResult.employeeName}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {holdTargetEmpResult.employeeCode} &bull; {holdTargetEmpResult.departmentName || 'Staff'}
                  </div>
                </div>
                <div
                  className={`px-2.5 py-1 rounded-lg font-mono font-bold text-xs ${
                    Number(holdTargetEmpResult.netSalary || 0) < 0 || holdTargetEmpResult.isNegativeSalary
                      ? 'bg-rose-100 text-rose-800 border border-rose-300'
                      : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  Net: PKR {formatPKR(holdTargetEmpResult.netSalary)}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-[11px]">
                <div>
                  <span className="text-slate-500">Worked / LWP:</span>{' '}
                  <strong>
                    {holdTargetEmpResult.workedDays}d / {holdTargetEmpResult.lwpDays}d
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Loan Ded:</span>{' '}
                  <strong>PKR {formatPKR(holdTargetEmpResult.loanDeduction)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">EOBI Ded:</span>{' '}
                  <strong>PKR {formatPKR(holdTargetEmpResult.eobiDeduction)}</strong>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Select Active Employee <span className="text-red-500">*</span>
              </label>
              <EmployeeSearchSelect
                employees={availableEmployeesForHold}
                value={holdSelectedEmployeeId}
                onChange={(val) => setHoldSelectedEmployeeId(val)}
                placeholder={
                  companyEmployeesLoading
                    ? 'Loading active employees...'
                    : 'Type Employee ID or Name...'
                }
                includeDepartment
                disabled={companyEmployeesLoading}
                required
              />
            </div>
          )}

          <div>
            <label
              htmlFor="hold-exclusion-type"
              className="block text-xs font-bold text-slate-800 mb-1"
            >
              Hold / Exclusion Category <span className="text-red-500">*</span>
            </label>
            <select
              id="hold-exclusion-type"
              value={holdExclusionType}
              onChange={(e) => setHoldExclusionType(e.target.value as PayrollExclusionType)}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
            >
              <option value="LONG_ABSENCE">Long Absence (Unpaid)</option>
              <option value="UNPAID_LEAVE">Approved Unpaid Leave (LWP)</option>
              <option value="SALARY_HOLD">Salary Hold — Pending HR</option>
            </select>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={holdDeferLoans}
                onChange={(e) => setHoldDeferLoans(e.target.checked)}
                className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <span className="text-xs text-slate-700">
                <strong className="block text-slate-900">
                  Defer scheduled loan installment(s) to next month (+1 month)
                </strong>
                <span className="text-[11px] text-slate-500">
                  When checked, unpaid loan installments due from {selectedPeriod?.salaryMonth} onward shift forward by 1 month instead of remaining overdue.
                </span>
              </span>
            </label>
          </div>

          <div>
            <label
              htmlFor="hold-reason-input"
              className="block text-xs font-bold text-slate-800 mb-1"
            >
              Reason / HR Intimation Details <span className="text-red-500">*</span>
            </label>
            <textarea
              id="hold-reason-input"
              rows={3}
              placeholder="e.g., Employee absent for the full month with prior HR intimation; salary excluded to avoid negative EOBI/loan net balance."
              value={holdReason}
              onChange={(e) => {
                setHoldReason(e.target.value);
                if (holdModalError) setHoldModalError(null);
              }}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          {holdModalError && (
            <div className="bg-red-50 border border-red-200 text-red-800 text-xs px-3 py-2 rounded-lg">
              {holdModalError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsHoldModalOpen(false)}
              disabled={holdingEmployee}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmHoldEmployee}
              disabled={holdingEmployee}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 rounded-lg shadow-xs"
            >
              {holdingEmployee ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Applying Hold...
                </>
              ) : (
                <>
                  <PauseCircle className="w-3.5 h-3.5" />
                  Confirm Hold / Exclude
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
