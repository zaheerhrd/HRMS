import React, { useState, useEffect } from 'react';
import {
  Calendar,
  CalendarDays,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Building2,
  DollarSign,
  Users,
  Search,
  Filter,
  RefreshCw,
  Plus,
  ArrowRight,
  TrendingUp,
  FileCheck2,
  ShieldCheck,
  ChevronRight,
  Info,
  X,
  FileText,
  RotateCcw,
  Sliders,
  BarChart3,
  Download,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext.tsx';
import { useCompany } from '../../../context/CompanyContext.tsx';
import {
  FiscalYear,
  MonthlyPeriod,
  YearEndValidationReport,
  FiscalYearReopenRequest,
  PeriodClosingPreflight,
} from '../../../types/fiscalYear.ts';
import { Modal } from '../../common/Modal.tsx';
import { formatDate } from '../../../utils/dateUtils.ts';
import { formatStatusLabel, formatModuleLabel } from '../../../utils/uiLabels.ts';

interface FiscalYearPeriodManagementViewProps {
  onNavigateToPayroll?: () => void;
}

export const FiscalYearPeriodManagementView: React.FC<FiscalYearPeriodManagementViewProps> = ({
  onNavigateToPayroll,
}) => {
  const { authFetch, dbUser } = useAuth();
  const { selectedCompanyId, selectedCompany } = useCompany();

  // Active top tab
  const [activeTab, setActiveTab] = useState<'overview' | 'periods' | 'checklist' | 'reopen' | 'reports'>('periods');

  // Fiscal Years List & Active Selection
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [selectedFiscalYearId, setSelectedFiscalYearId] = useState<string>('');
  const [activeFiscalYear, setActiveFiscalYear] = useState<FiscalYear | null>(null);
  const [periods, setPeriods] = useState<MonthlyPeriod[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Year-End Checklist Report
  const [checklistReport, setChecklistReport] = useState<YearEndValidationReport | null>(null);
  const [checklistLoading, setChecklistLoading] = useState<boolean>(false);

  // Reopen Requests List
  const [reopenRequests, setReopenRequests] = useState<FiscalYearReopenRequest[]>([]);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [isClosePeriodModalOpen, setIsClosePeriodModalOpen] = useState<boolean>(false);
  const [isCloseYearModalOpen, setIsCloseYearModalOpen] = useState<boolean>(false);
  const [isReopenRequestModalOpen, setIsReopenRequestModalOpen] = useState<boolean>(false);
  const [isApproveReopenModalOpen, setIsApproveReopenModalOpen] = useState<boolean>(false);
  const [isOpenNextModalOpen, setIsOpenNextModalOpen] = useState<boolean>(false);

  // Period Pre-Flight Closing & Rejection Modals
  const [isPreflightModalOpen, setIsPreflightModalOpen] = useState<boolean>(false);
  const [preflightData, setPreflightData] = useState<PeriodClosingPreflight | null>(null);
  const [preflightLoading, setPreflightLoading] = useState<boolean>(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState<boolean>(false);
  const [selectedRequestToReject, setSelectedRequestToReject] = useState<FiscalYearReopenRequest | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState<string>('');
  const [openingPeriodId, setOpeningPeriodId] = useState<string | null>(null);

  // Selected item for modals
  const [selectedPeriodToClose, setSelectedPeriodToClose] = useState<MonthlyPeriod | null>(null);
  const [selectedRequestToApprove, setSelectedRequestToApprove] = useState<FiscalYearReopenRequest | null>(null);

  // Form states
  const [createForm, setCreateForm] = useState({
    fiscalYearCode: 'FY-2026-27',
    fiscalYearName: 'FY 2026–2027',
    startDate: '2026-07-01',
    endDate: '2027-06-30',
    numberOfPeriods: 12,
    remarks: 'Pakistan Standard Financial Year (July to June)',
  });

  const [closePeriodRemarks, setClosePeriodRemarks] = useState<string>('');
  const [closeYearNotes, setCloseYearNotes] = useState<string>('');
  const [reopenForm, setReopenForm] = useState({
    targetType: 'MONTHLY_PERIOD' as 'FISCAL_YEAR' | 'MONTHLY_PERIOD',
    payrollPeriodId: '',
    affectedModule: 'PAYROLL' as 'PAYROLL' | 'ATTENDANCE' | 'STATUTORY' | 'ALL',
    reason: '',
  });
  const [approveNotes, setApproveNotes] = useState<string>('');

  // Toast notification
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 5000);
  };

  // Fetch Fiscal Years
  const fetchFiscalYears = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/fiscal-years?companyId=${selectedCompanyId}`);
      if (res.ok) {
        const data = await res.json();
        setFiscalYears(data);
        if (data.length > 0) {
          const current = data.find((y: FiscalYear) => y.isCurrent) || data[0];
          setSelectedFiscalYearId(current.id);
        } else {
          setActiveFiscalYear(null);
          setPeriods([]);
        }
      }
    } catch (err: any) {
      console.error('Error fetching fiscal years:', err);
      showToast('Failed to load fiscal years', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Fetch Fiscal Year Details & Periods
  const fetchFiscalYearDetails = async (fyId: string) => {
    if (!fyId) return;
    try {
      const res = await authFetch(`/api/fiscal-years/${fyId}`);
      if (res.ok) {
        const data = await res.json();
        setActiveFiscalYear(data.fiscalYear);
        setPeriods(data.periods || []);
      }
    } catch (err: any) {
      console.error('Error fetching fiscal year details:', err);
    }
  };

  // Fetch Checklist
  const fetchChecklist = async (fyId: string) => {
    if (!fyId) return;
    try {
      setChecklistLoading(true);
      const res = await authFetch(`/api/fiscal-years/${fyId}/closing-checklist`);
      if (res.ok) {
        const data = await res.json();
        setChecklistReport(data);
      }
    } catch (err: any) {
      console.error('Error fetching checklist:', err);
    } finally {
      setChecklistLoading(false);
    }
  };

  // Fetch Reopen Requests
  const fetchReopenRequests = async (fyId: string) => {
    if (!fyId) return;
    try {
      const res = await authFetch(`/api/fiscal-years/${fyId}/reopen-requests`);
      if (res.ok) {
        const data = await res.json();
        setReopenRequests(data);
      }
    } catch (err: any) {
      console.error('Error fetching reopen requests:', err);
    }
  };

  useEffect(() => {
    fetchFiscalYears();
  }, [selectedCompanyId]);

  useEffect(() => {
    if (selectedFiscalYearId) {
      fetchFiscalYearDetails(selectedFiscalYearId);
      if (activeTab === 'checklist') {
        fetchChecklist(selectedFiscalYearId);
      } else if (activeTab === 'reopen') {
        fetchReopenRequests(selectedFiscalYearId);
      }
    }
  }, [selectedFiscalYearId, activeTab]);

  // Handler: Create Fiscal Year
  const handleCreateFiscalYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId) {
      showToast('Please select a company first.', 'error');
      return;
    }

    try {
      const res = await authFetch('/api/fiscal-years', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          ...createForm,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        showToast(data.message || 'Fiscal year created successfully!', 'success');
        setIsCreateModalOpen(false);
        await fetchFiscalYears();
        setSelectedFiscalYearId(data.fiscalYear.id);
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to create fiscal year', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error creating fiscal year', 'error');
    }
  };

  const [cleaningDuplicates, setCleaningDuplicates] = useState(false);
  const handleConsolidateDuplicates = async () => {
    if (!selectedCompanyId) return;
    try {
      setCleaningDuplicates(true);
      const res = await authFetch('/api/fiscal-years/cleanup-duplicates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: selectedCompanyId }),
      });
      if (res.ok) {
        const data = await res.json();
        showToast(data.message || 'Duplicate fiscal years consolidated successfully!', 'success');
        await fetchFiscalYears();
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to consolidate duplicate fiscal years', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error consolidating duplicate fiscal years', 'error');
    } finally {
      setCleaningDuplicates(false);
    }
  };

  // Handler: Open Monthly Period (Sequential)
  const handleOpenPeriod = async (period: MonthlyPeriod) => {
    if (!selectedFiscalYearId) return;

    try {
      setOpeningPeriodId(period.id);
      const res = await authFetch(
        `/api/fiscal-years/${selectedFiscalYearId}/periods/${period.id}/open`,
        { method: 'POST' }
      );

      if (res.ok) {
        const data = await res.json();
        showToast(data.message || `Period ${period.periodName} opened!`, 'success');
        await fetchFiscalYearDetails(selectedFiscalYearId);
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to open period', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error opening period', 'error');
    } finally {
      setOpeningPeriodId(null);
    }
  };

  // Handler: Open Next Sequential Period Convenience
  const handleOpenNextSequentialPeriod = async () => {
    if (!selectedFiscalYearId) return;

    try {
      setLoading(true);
      const res = await authFetch(
        `/api/fiscal-years/${selectedFiscalYearId}/periods/open-next`,
        { method: 'POST' }
      );

      if (res.ok) {
        const data = await res.json();
        showToast(data.message || 'Next period opened!', 'success');
        await fetchFiscalYearDetails(selectedFiscalYearId);
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to open next period', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error opening next period', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Handler: Open Pre-Flight Closing Checklist Modal
  const handleInitiateClosePeriod = async (period: MonthlyPeriod) => {
    setSelectedPeriodToClose(period);
    setClosePeriodRemarks('');
    setIsPreflightModalOpen(true);
    setPreflightData(null);
    setPreflightLoading(true);

    try {
      const res = await authFetch(
        `/api/fiscal-years/${selectedFiscalYearId}/periods/${period.id}/closing-preflight`
      );
      if (res.ok) {
        const data = await res.json();
        setPreflightData(data);
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to fetch period closing preflight checks', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error running closing preflight', 'error');
    } finally {
      setPreflightLoading(false);
    }
  };

  // Handler: Execute Close Monthly Period
  const handleClosePeriodSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFiscalYearId || !selectedPeriodToClose) return;

    try {
      const res = await authFetch(
        `/api/fiscal-years/${selectedFiscalYearId}/periods/${selectedPeriodToClose.id}/close`,
        {
          method: 'POST',
          body: JSON.stringify({
            closingRemarks: closePeriodRemarks,
            forceCloseAttendance: true,
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        showToast(data.message || 'Monthly period locked and closed.', 'success');
        setIsPreflightModalOpen(false);
        setIsClosePeriodModalOpen(false);
        setSelectedPeriodToClose(null);
        setPreflightData(null);
        setClosePeriodRemarks('');
        await fetchFiscalYearDetails(selectedFiscalYearId);
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to close period', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error closing monthly period', 'error');
    }
  };

  // Handler: Close Fiscal Year
  const handleCloseFiscalYearSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFiscalYearId) return;

    try {
      const res = await authFetch(`/api/fiscal-years/${selectedFiscalYearId}/close`, {
        method: 'POST',
        body: JSON.stringify({
          closingNotes: closeYearNotes || 'Annual Year-End Close executed with complete approvals.',
          forceFinalizeOpenPeriods: false,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        showToast(data.message || 'Fiscal Year successfully closed!', 'success');
        setIsCloseYearModalOpen(false);
        setCloseYearNotes('');
        await fetchFiscalYears();
        await fetchFiscalYearDetails(selectedFiscalYearId);
        setActiveTab('overview');
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to close fiscal year', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error closing fiscal year', 'error');
    }
  };

  // Handler: Submit Reopen Request
  const handleReopenRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFiscalYearId) return;

    try {
      const res = await authFetch(`/api/fiscal-years/${selectedFiscalYearId}/reopen-request`, {
        method: 'POST',
        body: JSON.stringify(reopenForm),
      });

      if (res.ok) {
        showToast('Controlled reopening request submitted for authorization.', 'success');
        setIsReopenRequestModalOpen(false);
        setReopenForm({
          targetType: 'MONTHLY_PERIOD',
          payrollPeriodId: '',
          affectedModule: 'PAYROLL',
          reason: '',
        });
        await fetchReopenRequests(selectedFiscalYearId);
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to submit request', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error submitting reopen request', 'error');
    }
  };

  // Handler: Approve Reopening
  const handleApproveReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequestToApprove) return;

    try {
      const res = await authFetch(
        `/api/fiscal-years/reopen-requests/${selectedRequestToApprove.id}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({ actionNotes: approveNotes }),
        }
      );

      if (res.ok) {
        showToast('Reopen request approved and record unlocked for editing.', 'success');
        setIsApproveReopenModalOpen(false);
        setSelectedRequestToApprove(null);
        setApproveNotes('');
        if (selectedFiscalYearId) {
          await fetchFiscalYearDetails(selectedFiscalYearId);
          await fetchReopenRequests(selectedFiscalYearId);
        }
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to approve request', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error approving request', 'error');
    }
  };

  // Handler: Reject Reopen Request
  const handleRejectReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequestToReject) return;

    try {
      const res = await authFetch(
        `/api/fiscal-years/reopen-requests/${selectedRequestToReject.id}/reject`,
        {
          method: 'POST',
          body: JSON.stringify({ rejectionReason: rejectReasonInput }),
        }
      );

      if (res.ok) {
        showToast('Reopen request has been rejected.', 'info');
        setIsRejectModalOpen(false);
        setSelectedRequestToReject(null);
        setRejectReasonInput('');
        if (selectedFiscalYearId) {
          await fetchReopenRequests(selectedFiscalYearId);
        }
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to reject request', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error rejecting request', 'error');
    }
  };

  // Handler: Open Next Fiscal Year
  const handleOpenNextFiscalYear = async () => {
    if (!selectedFiscalYearId) return;

    try {
      const res = await authFetch('/api/fiscal-years/open-next', {
        method: 'POST',
        body: JSON.stringify({ currentFiscalYearId: selectedFiscalYearId }),
      });

      if (res.ok) {
        const data = await res.json();
        showToast(data.message || 'Next Fiscal Year successfully initialized!', 'success');
        setIsOpenNextModalOpen(false);
        await fetchFiscalYears();
        setSelectedFiscalYearId(data.nextFiscalYear.id);
        setActiveTab('periods');
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to open next fiscal year', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error opening next fiscal year', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification Banner */}
      {toast && (
        <div
          className={`flex items-center justify-between p-4 rounded-xl border shadow-xs transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-indigo-50 border-indigo-200 text-indigo-800'
          }`}
        >
          <div className="flex items-center gap-3">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            ) : (
              <Info className="w-5 h-5 text-indigo-600 shrink-0" />
            )}
            <span className="text-sm font-medium">{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-600 p-1 rounded hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
              <CalendarDays className="w-4 h-4" />
              <span>Core Administration & Control</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              Fiscal Year, Monthly Period & Year-End Closing
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Centralized annual orchestration container for 12 monthly operational periods (July to June),
              module locks, and year-end closing governance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Fiscal Year Selector Dropdown */}
            {fiscalYears.length > 0 && (
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                <span className="text-xs font-semibold text-slate-500 uppercase">Year:</span>
                <select
                  value={selectedFiscalYearId}
                  onChange={(e) => setSelectedFiscalYearId(e.target.value)}
                  className="bg-transparent text-sm font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                >
                  {fiscalYears.map((fy) => (
                    <option key={fy.id} value={fy.id}>
                      {fy.fiscalYearName} — {formatStatusLabel(fy.status)} {fy.isCurrent ? '★ Current' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Initialize Fiscal Year</span>
            </button>
          </div>
        </div>

        {/* Top Metric Strip for Selected FY */}
        {activeFiscalYear && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">Fiscal Year Status</div>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                    activeFiscalYear.status === 'OPEN'
                      ? 'bg-emerald-100 text-emerald-800'
                      : activeFiscalYear.status === 'CLOSED'
                      ? 'bg-slate-200 text-slate-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {activeFiscalYear.status === 'CLOSED' && <Lock className="w-3 h-3 mr-1" />}
                  {formatStatusLabel(activeFiscalYear.status)}
                </span>
                {activeFiscalYear.isCurrent && (
                  <span className="text-[10px] bg-indigo-100 text-indigo-700 font-bold px-1.5 py-0.5 rounded">
                    Active
                  </span>
                )}
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">Monthly Period Progress</div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                {periods.filter((p) => p.status === 'CLOSED').length} / {periods.length || 12} Closed
              </div>
              <div className="w-full bg-slate-200 h-1.5 rounded-full mt-1.5 overflow-hidden">
                <div
                  className="bg-indigo-600 h-1.5 rounded-full"
                  style={{
                    width: `${Math.round(
                      (periods.filter((p) => p.status === 'CLOSED').length / (periods.length || 12)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">Effective Date Span</div>
              <div className="text-xs font-bold text-slate-900 mt-1">
                {activeFiscalYear.startDate} → {activeFiscalYear.endDate}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">12 Consecutive Monthly Intervals</div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">Annual Gross Payroll YTD</div>
              <div className="text-sm font-bold text-emerald-700 mt-1">
                PKR {Number(activeFiscalYear.grossPayrollYtd || 0).toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Net: PKR {Number(activeFiscalYear.netPayrollYtd || 0).toLocaleString()}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Tabs Pill */}
      <div className="flex border-b border-slate-200 space-x-2">
        <button
          onClick={() => setActiveTab('periods')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
            activeTab === 'periods'
              ? 'border-indigo-600 text-indigo-600 bg-white'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>12 Monthly Periods Grid</span>
        </button>

        <button
          onClick={() => setActiveTab('checklist')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
            activeTab === 'checklist'
              ? 'border-indigo-600 text-indigo-600 bg-white'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileCheck2 className="w-4 h-4" />
          <span>Year-End Closing Checklist</span>
          {activeFiscalYear?.status === 'OPEN' && (
            <span className="w-2 h-2 rounded-full bg-amber-500 ml-1" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('overview')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
            activeTab === 'overview'
              ? 'border-indigo-600 text-indigo-600 bg-white'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>All Fiscal Years</span>
        </button>

        <button
          onClick={() => setActiveTab('reopen')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
            activeTab === 'reopen'
              ? 'border-indigo-600 text-indigo-600 bg-white'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reopen Governance & Workflow</span>
        </button>

        <button
          onClick={() => setActiveTab('reports')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
            activeTab === 'reports'
              ? 'border-indigo-600 text-indigo-600 bg-white'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Annual FY Reports</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: 12 MONTHLY PERIODS GRID                            */}
      {/* ========================================================= */}
      {activeTab === 'periods' && (
        <div className="space-y-6">
          {/* 12-Month Sequential Roadmap & Progression Banner */}
          <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-md border border-slate-800 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                    Sequential Workflow
                  </span>
                  <h4 className="text-sm font-bold text-white">
                    12-Month Sequential Lifecycle Tracker (July → June)
                  </h4>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Payroll calculation runs strictly sequentially (one active OPEN month at a time), while employee attendance stays open for upcoming months until payroll is finalized, paid, and closed.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{periods.filter((p) => p.status === 'CLOSED').length} Closed</span>
                </span>
                <span className="text-xs bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5">
                  <Unlock className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{periods.filter((p) => p.status !== 'CLOSED' && p.status !== 'DRAFT').length} Active</span>
                </span>
                <span className="text-xs bg-slate-800 text-slate-300 border border-slate-700 px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>{periods.filter((p) => p.status === 'DRAFT').length} Staged / Draft</span>
                </span>

                {periods.find((p) => p.status === 'DRAFT') && activeFiscalYear?.status !== 'CLOSED' && (
                  <button
                    onClick={handleOpenNextSequentialPeriod}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Open Next Month (#{periods.find((p) => p.status === 'DRAFT')?.sequenceNumber})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Horizontal 12-month nodes timeline */}
            <div className="overflow-x-auto pb-2 pt-1">
              <div className="min-w-[840px] flex items-center justify-between gap-1 relative">
                {periods.map((p) => {
                  const isClosed = p.operationalStatus === 'CLOSED' || p.status === 'CLOSED';
                  const isOpen = p.operationalStatus === 'OPEN';

                  return (
                    <div key={p.id} className="flex-1 flex flex-col items-center group relative min-w-[64px]">
                      {/* Step circle */}
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all shadow-xs ${
                          isClosed
                            ? 'bg-emerald-600 text-white ring-2 ring-emerald-400/40 cursor-default'
                            : isOpen
                            ? 'bg-indigo-600 text-white ring-4 ring-indigo-500/30 animate-pulse cursor-default'
                            : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed opacity-60'
                        }`}
                        title={
                          isClosed
                            ? `M${p.sequenceNumber}: CLOSED (Locked)`
                            : isOpen
                            ? `M${p.sequenceNumber}: OPEN (Current Active Month)`
                            : `M${p.sequenceNumber}: UPCOMING (Staged)`
                        }
                      >
                        {isClosed ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : isOpen ? (
                          <Unlock className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3 h-3 text-slate-500" />
                        )}
                      </div>

                      {/* Label below */}
                      <div className="mt-2 text-center">
                        <div className="text-[11px] font-bold text-slate-200">
                          {p.salaryMonth ? p.salaryMonth.split('-')[1] : ''}
                        </div>
                        <div className="text-[9px] uppercase font-semibold tracking-wider text-slate-400">
                          {p.periodName.split(' ')[0].slice(0, 3)}
                        </div>
                        <div className="mt-0.5">
                          <span
                            className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                              isClosed
                                ? 'text-emerald-400 bg-emerald-950/60'
                                : isOpen
                                ? 'text-indigo-300 bg-indigo-950/80 ring-1 ring-indigo-400/50'
                                : 'text-slate-500 bg-slate-800'
                            }`}
                          >
                            {isClosed ? 'Closed' : isOpen ? 'Open' : 'Upcoming'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
              {activeFiscalYear?.fiscalYearName || 'Fiscal Year'} — 12 Monthly Operational Cycles
            </h3>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setIsReopenRequestModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-lg text-xs font-semibold"
              >
                <Unlock className="w-3.5 h-3.5 text-amber-600" />
                <span>Request Controlled Reopening</span>
              </button>

              {onNavigateToPayroll && (
                <button
                  onClick={onNavigateToPayroll}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800"
                >
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Go to Payroll Engine</span>
                </button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 w-12 text-center">#</th>
                  <th className="py-3 px-4">Period Name</th>
                  <th className="py-3 px-4">Date Range</th>
                  <th className="py-3 px-4">Operational Status</th>
                  <th className="py-3 px-4">Payroll Status</th>
                  <th className="py-3 px-4 text-right">Processed Gross</th>
                  <th className="py-3 px-4 text-center">Sequential Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {periods.map((p) => {
                  const isClosed = p.operationalStatus === 'CLOSED' || p.status === 'CLOSED';
                  const isOpen = p.operationalStatus === 'OPEN';

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isClosed ? 'bg-slate-50/40 text-slate-500' : isOpen ? 'bg-indigo-50/20' : 'bg-slate-50/20'
                      }`}
                    >
                      <td className="py-3 px-4 text-center font-bold text-slate-700">
                        {p.sequenceNumber || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{p.periodName}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>
                          {p.startDate} → {p.endDate}
                        </div>
                        <div className="text-[10px] text-slate-400">Cutoff: {p.cutoffDate || p.endDate}</div>
                      </td>
                      {/* Operational Status Column */}
                      <td className="py-3 px-4">
                        {isOpen ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-xs">
                            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
                            <span>Open</span>
                          </span>
                        ) : isClosed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <Lock className="w-2.5 h-2.5 text-rose-500" />
                            <span>Closed</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                            <Clock className="w-2.5 h-2.5 text-slate-400" />
                            <span>Upcoming</span>
                          </span>
                        )}
                      </td>
                      {/* Payroll Status Column */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                            p.operationalStatus === 'UPCOMING'
                              ? 'bg-slate-100 text-slate-500 border border-slate-200'
                              : p.status === 'CLOSED'
                              ? 'bg-slate-100 text-slate-700 border border-slate-200'
                              : p.status === 'FINALIZED' || p.status === 'PAID'
                              ? 'bg-indigo-100 text-indigo-800'
                              : p.status === 'APPROVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'PROCESSING' || p.status === 'CALCULATED'
                              ? 'bg-amber-100 text-amber-800'
                              : p.status === 'REOPENED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {p.operationalStatus === 'UPCOMING' ? 'Upcoming' : formatStatusLabel(p.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="font-bold text-slate-900">
                          PKR {Number(p.grossPayroll || 0).toLocaleString()}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {p.totalEmployees || 0} Employees
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {isOpen ? (
                            <button
                              onClick={() => handleInitiateClosePeriod(p)}
                              className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-900 hover:bg-black text-white rounded text-[11px] font-bold transition-all shadow-xs"
                              title="Integrated Monthly Closing: locks attendance, seals payroll, and automatically opens next sequential month"
                            >
                              <Lock className="w-3 h-3 text-amber-400" />
                              <span>Close Month</span>
                            </button>
                          ) : isClosed ? (
                            <button
                              onClick={() => {
                                setReopenForm({
                                  targetType: 'MONTHLY_PERIOD',
                                  payrollPeriodId: p.id,
                                  affectedModule: 'PAYROLL',
                                  reason: '',
                                });
                                setIsReopenRequestModalOpen(true);
                              }}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold border border-slate-300 transition-colors"
                            >
                              Reopen...
                            </button>
                          ) : (
                            <span
                              className="text-[10px] text-slate-400 font-medium px-2 py-0.5 rounded bg-slate-100 border border-slate-200"
                              title="Upcoming month. Opens automatically when the current month is closed."
                            >
                              Upcoming
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {periods.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      No monthly periods found. Click &quot;Initialize Fiscal Year&quot; to automatically generate all 12 periods.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: YEAR-END CLOSING CHECKLIST & EXECUTION             */}
      {/* ========================================================= */}
      {activeTab === 'checklist' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Annual Year-End Closing Validation Checklist
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  10 mandatory audit checkpoints required before {activeFiscalYear?.fiscalYearName} can be sealed and locked.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => selectedFiscalYearId && fetchChecklist(selectedFiscalYearId)}
                  disabled={checklistLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checklistLoading ? 'animate-spin' : ''}`} />
                  <span>Re-evaluate Checklist</span>
                </button>

                {checklistReport?.allPassed && activeFiscalYear?.status !== 'CLOSED' && (
                  <button
                    onClick={() => setIsCloseYearModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
                  >
                    <Lock className="w-4 h-4" />
                    <span>CLOSE FISCAL YEAR</span>
                  </button>
                )}

                {activeFiscalYear?.status === 'CLOSED' && (
                  <button
                    onClick={() => setIsOpenNextModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
                  >
                    <CalendarDays className="w-4 h-4" />
                    <span>Open Next Fiscal Year (FY 2027–2028)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Checklist items list */}
            <div className="mt-6 space-y-3">
              {checklistReport?.items.map((item) => (
                <div
                  key={item.id}
                  className={`p-4 rounded-lg border flex items-start justify-between gap-4 transition-all ${
                    item.status === 'COMPLETE'
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : item.status === 'WARNING'
                      ? 'bg-amber-50/40 border-amber-200'
                      : 'bg-rose-50/40 border-rose-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5">
                      {item.status === 'COMPLETE' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : item.status === 'WARNING' ? (
                        <AlertTriangle className="w-5 h-5 text-amber-600" />
                      ) : (
                        <Clock className="w-5 h-5 text-rose-600" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-500 font-mono">
                          #{item.sequence}
                        </span>
                        <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/80 border border-slate-200 text-slate-600">
                          {formatModuleLabel(item.module)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{item.description}</p>
                      {item.details && (
                        <p className="text-xs text-slate-500 mt-0.5 font-medium italic">
                          Audit check: {item.details}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                        item.status === 'COMPLETE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.status === 'WARNING'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {formatStatusLabel(item.status)}
                    </span>
                    {item.metric && (
                      <div className="text-[11px] text-slate-500 mt-1 font-mono font-semibold">
                        {item.metric}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Checklist summary bar */}
            {checklistReport && (
              <div className="mt-6 p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold text-slate-500 uppercase">Checklist Status</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {checklistReport.completedChecks} of {checklistReport.totalChecks} Controls Verified
                    {checklistReport.allPassed ? ' (100% — Ready for Year-End Closure)' : ''}
                  </div>
                </div>

                {!checklistReport.allPassed && activeFiscalYear?.status !== 'CLOSED' && (
                  <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>All 12 monthly periods must be finalized/closed before sealing the Fiscal Year.</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: ALL FISCAL YEARS LIST & CARDS                      */}
      {/* ========================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Duplicate Fiscal Years Detection & Consolidation Banner */}
          {fiscalYears.some((fy, idx) =>
            fiscalYears.slice(idx + 1).some((other) => other.startDate === fy.startDate && other.endDate === fy.endDate)
          ) && (
            <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-amber-900">Duplicate Fiscal Years Detected</h4>
                  <p className="text-xs text-amber-700 mt-0.5">
                    Multiple fiscal years cover the exact same date cycle (e.g. 26-27 and FY-2026-27). This causes conflicts in Pre-HRMS loan opening balances and monthly payroll period closures.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleConsolidateDuplicates}
                disabled={cleaningDuplicates}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shrink-0 transition shadow-xs disabled:opacity-50"
              >
                {cleaningDuplicates ? 'Consolidating...' : 'Consolidate & Fix Duplicate'}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {fiscalYears.map((fy) => (
              <div
                key={fy.id}
                className={`bg-white rounded-xl border p-5 shadow-xs transition-all relative ${
                  fy.id === selectedFiscalYearId
                    ? 'border-indigo-600 ring-2 ring-indigo-50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                {fy.isCurrent && (
                  <span className="absolute top-4 right-4 text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                    Current Active FY
                  </span>
                )}

                <div className="text-xs font-bold text-slate-400 font-mono">{fy.fiscalYearCode}</div>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{fy.fiscalYearName}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {fy.startDate} to {fy.endDate}
                </p>

                <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Status:</span>
                    <span className="font-bold">{formatStatusLabel(fy.status)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Periods Closed:</span>
                    <span className="font-bold">
                      {fy.closedPeriods || 0} / {fy.numberOfPeriods || 12}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Gross Payroll YTD:</span>
                    <span className="font-bold text-emerald-700">
                      PKR {Number(fy.grossPayrollYtd || 0).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
                  <button
                    onClick={() => {
                      setSelectedFiscalYearId(fy.id);
                      setActiveTab('periods');
                    }}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
                  >
                    <span>View 12 Periods</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>

                  {fy.status === 'CLOSED' && (
                    <span className="inline-flex items-center text-xs text-slate-400 gap-1 font-semibold">
                      <Lock className="w-3 h-3" /> Sealed
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: REOPEN REQUESTS & GOVERNANCE                       */}
      {/* ========================================================= */}
      {activeTab === 'reopen' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Controlled Reopen Requests & Executive Authorization
              </h3>
              <p className="text-xs text-slate-500">
                Audited workflow for unlocking finalized or closed periods for correction.
              </p>
            </div>

            <button
              onClick={() => setIsReopenRequestModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Submit Reopen Request</span>
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                <tr>
                  <th className="py-3 px-4">Request Date</th>
                  <th className="py-3 px-4">Target Type</th>
                  <th className="py-3 px-4">Reason & Justification</th>
                  <th className="py-3 px-4">Module</th>
                  <th className="py-3 px-4">Requested By</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {reopenRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-slate-500">
                      {formatDate(req.createdAt)}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">
                      {req.targetType}
                    </td>
                    <td className="py-3 px-4 max-w-xs text-slate-700">
                      {req.reason}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-semibold">
                        {req.affectedModule}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {req.requestedByName || 'Authorized User'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                          req.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'REJECTED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {formatStatusLabel(req.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {req.status === 'PENDING' && (
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => {
                              setSelectedRequestToApprove(req);
                              setIsApproveReopenModalOpen(true);
                            }}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold shadow-xs"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => {
                              setSelectedRequestToReject(req);
                              setRejectReasonInput('');
                              setIsRejectModalOpen(true);
                            }}
                            className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}

                {reopenRequests.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No reopen requests submitted. All closed records remain securely sealed.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 5: ANNUAL FY REPORTS                                  */}
      {/* ========================================================= */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
            <h3 className="text-base font-bold text-slate-900">
              Annual Fiscal Year Financial & Compliance Summary
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Consolidated 12-month metrics for {activeFiscalYear?.fiscalYearName}.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
              <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200">
                <div className="text-xs text-emerald-700 font-bold uppercase">Total Gross Salaries (YTD)</div>
                <div className="text-xl font-extrabold text-emerald-900 mt-1">
                  PKR {Number(activeFiscalYear?.grossPayrollYtd || 0).toLocaleString()}
                </div>
                <div className="text-xs text-emerald-600 mt-1">Sum of all approved monthly payroll cycles</div>
              </div>

              <div className="p-4 bg-indigo-50 rounded-xl border border-indigo-200">
                <div className="text-xs text-indigo-700 font-bold uppercase">Total Net Disbursements (YTD)</div>
                <div className="text-xl font-extrabold text-indigo-900 mt-1">
                  PKR {Number(activeFiscalYear?.netPayrollYtd || 0).toLocaleString()}
                </div>
                <div className="text-xs text-indigo-600 mt-1">Transferred via authorized bank salary sheets</div>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="text-xs text-slate-600 font-bold uppercase">Statutory EOBI & PESSI (YTD)</div>
                <div className="text-xl font-extrabold text-slate-900 mt-1">
                  Compliant & Filed
                </div>
                <div className="text-xs text-slate-500 mt-1">12-month statutory contributions compiled</div>
              </div>
            </div>

            {/* Monthly Breakup Table */}
            <div className="mt-8">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
                Monthly Breakdown (July to June)
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Month</th>
                      <th className="py-2.5 px-3">Period Status</th>
                      <th className="py-2.5 px-3 text-right">Employees</th>
                      <th className="py-2.5 px-3 text-right">Gross (PKR)</th>
                      <th className="py-2.5 px-3 text-right">Deductions (PKR)</th>
                      <th className="py-2.5 px-3 text-right">Net (PKR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {periods.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-bold text-slate-600">{p.sequenceNumber}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{p.periodName}</td>
                        <td className="py-2.5 px-3">{formatStatusLabel(p.status)}</td>
                        <td className="py-2.5 px-3 text-right">{p.totalEmployees || 0}</td>
                        <td className="py-2.5 px-3 text-right font-medium text-emerald-800">
                          {Number(p.grossPayroll || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right text-rose-700 font-medium">
                          {Number(p.totalDeductions || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                          {Number(p.netPayroll || 0).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: CREATE FISCAL YEAR                               */}
      {/* ========================================================= */}
      {isCreateModalOpen && (
        <Modal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          title="Initialize Fiscal Year & Auto-Generate 12 Periods"
        >
          <form onSubmit={handleCreateFiscalYear} className="space-y-4">
            <div className="bg-indigo-50 border border-indigo-200 p-3 rounded-lg text-xs text-indigo-900">
              <div className="font-bold flex items-center gap-1.5">
                <Info className="w-4 h-4 text-indigo-600" />
                <span>Automatic 12-Month Period Generator</span>
              </div>
              <p className="mt-1">
                Creating this Fiscal Year will automatically instantiate exactly 12 monthly operational pay periods
                (Month 1 July through Month 12 June) and link any existing monthly records.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fiscal Year Code</label>
                <input
                  type="text"
                  required
                  value={createForm.fiscalYearCode}
                  onChange={(e) => setCreateForm({ ...createForm, fiscalYearCode: e.target.value })}
                  placeholder="e.g. FY-2026-27"
                  className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fiscal Year Title</label>
                <input
                  type="text"
                  required
                  value={createForm.fiscalYearName}
                  onChange={(e) => setCreateForm({ ...createForm, fiscalYearName: e.target.value })}
                  placeholder="e.g. FY 2026–2027"
                  className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date (Day 1)</label>
                <input
                  type="date"
                  required
                  value={createForm.startDate}
                  onChange={(e) => setCreateForm({ ...createForm, startDate: e.target.value })}
                  className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">End Date</label>
                <input
                  type="date"
                  required
                  value={createForm.endDate}
                  onChange={(e) => setCreateForm({ ...createForm, endDate: e.target.value })}
                  className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Governance Remarks</label>
              <textarea
                rows={2}
                value={createForm.remarks}
                onChange={(e) => setCreateForm({ ...createForm, remarks: e.target.value })}
                className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold"
              >
                Create & Generate 12 Periods
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: PERIOD CLOSING PRE-FLIGHT CHECKLIST & EXECUTION  */}
      {/* ========================================================= */}
      {isPreflightModalOpen && selectedPeriodToClose && (
        <Modal
          isOpen={isPreflightModalOpen}
          onClose={() => {
            setIsPreflightModalOpen(false);
            setSelectedPeriodToClose(null);
            setPreflightData(null);
          }}
          title={`Pre-Closing Validation & Lock: ${selectedPeriodToClose.periodName}`}
        >
          {preflightLoading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-3">
              <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
              <div className="text-xs font-semibold text-slate-600">
                Evaluating sequential audit integrity & statutory balances...
              </div>
            </div>
          ) : (
            <form onSubmit={handleClosePeriodSubmit} className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg text-xs space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-500">Period Sequence:</span>
                  <span className="font-bold text-slate-900">
                    Month #{selectedPeriodToClose.sequenceNumber} ({selectedPeriodToClose.salaryMonth})
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-500">Date Range:</span>
                  <span className="font-medium text-slate-700">
                    {selectedPeriodToClose.startDate} → {selectedPeriodToClose.endDate}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-500">Operational Transition:</span>
                  <span className="font-bold text-emerald-700">
                    OPEN ➔ <span className="text-rose-700">CLOSED (Locked)</span>
                  </span>
                </div>
              </div>

              {/* Sequential Next Month Opening Banner */}
              {preflightData?.nextPeriodToOpen ? (
                <div className="p-3 bg-gradient-to-r from-indigo-50 to-emerald-50 rounded-lg border border-indigo-200 text-xs">
                  <div className="font-bold text-indigo-950 flex items-center gap-1.5">
                    <Unlock className="w-4 h-4 text-emerald-600" />
                    <span>Automatic Sequential Next Month Opening</span>
                  </div>
                  <div className="text-[11px] text-indigo-900 mt-1">
                    Closing Month #{selectedPeriodToClose.sequenceNumber} will automatically activate{' '}
                    <strong>
                      Month #{preflightData.nextPeriodToOpen.sequenceNumber} ({preflightData.nextPeriodToOpen.periodName})
                    </strong>{' '}
                    as the new active <strong>OPEN</strong> month for attendance & payroll operations.
                  </div>
                </div>
              ) : preflightData?.isLastPeriodOfYear ? (
                <div className="p-3 bg-amber-50 rounded-lg border border-amber-300 text-xs">
                  <div className="font-bold text-amber-950 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-amber-700" />
                    <span>Fiscal Year Final Period Closeout</span>
                  </div>
                  <div className="text-[11px] text-amber-900 mt-1">
                    Closing Month #12 will complete all monthly cycles in this Fiscal Year, enabling official Year-End Closing.
                  </div>
                </div>
              ) : null}

              {/* Sequential Integrity Check Item */}
              <div
                className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                  preflightData?.sequentialEligible
                    ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {preflightData?.sequentialEligible ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-bold">1. Sequential Closing Order Check</div>
                  <div className="text-[11px] mt-0.5">
                    {preflightData?.sequentialEligible ? (
                      selectedPeriodToClose.sequenceNumber === 1 ? (
                        'Initial period in fiscal year. Sequential order satisfied.'
                      ) : (
                        `Preceding Month #${preflightData?.previousPeriod?.sequenceNumber} (${preflightData?.previousPeriod?.periodName}) is verified CLOSED.`
                      )
                    ) : (
                      <span className="font-bold text-rose-700">
                        {preflightData?.sequentialError || 'Sequential closing violation: previous month is not closed.'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Attendance Sheet Check */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-900">2. Attendance Records Auto-Locking</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {preflightData?.attendanceRecordsCount || 0} daily attendance logs and punch records in [
                    {selectedPeriodToClose.startDate} to {selectedPeriodToClose.endDate}] will be automatically locked against alterations.
                  </div>
                </div>
              </div>

              {/* Payroll Results & Approvals Check */}
              <div
                className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                  preflightData?.payrollCheck.isApproved
                    ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {preflightData?.payrollCheck.isApproved ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-bold">3. Payroll Batch & Executive Approvals</div>
                  <div className="text-[11px] mt-0.5">
                    {preflightData?.payrollCheck.description}
                  </div>
                  {preflightData && (
                    <div className="text-[11px] font-semibold mt-1 text-slate-700 font-mono">
                      Gross: PKR {Number(preflightData.payrollCheck.grossPayroll || 0).toLocaleString()} • Net: PKR {Number(preflightData.payrollCheck.netPayroll || 0).toLocaleString()}
                    </div>
                  )}
                </div>
              </div>

              {/* Statutory Deductions Check */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-900">4. Statutory Contributions & Taxes</div>
                  <div className="text-[11px] text-slate-600 mt-0.5 font-mono">
                    {preflightData?.statutoryCheck.description}
                  </div>
                </div>
              </div>

              {/* Payment & Disbursement Check */}
              {preflightData?.paymentCheck && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                    preflightData.paymentCheck.isFinalized && preflightData.paymentCheck.isPaid
                      ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  {preflightData.paymentCheck.isFinalized && preflightData.paymentCheck.isPaid ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-bold">5. Salary Finalization & Payment Settlement</div>
                    <div className="text-[11px] mt-0.5">{preflightData.paymentCheck.description}</div>
                  </div>
                </div>
              )}

              {/* Advisory Warnings if any */}
              {preflightData && preflightData.warnings?.length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Pre-Closing Advisory</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    {preflightData.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Blocker alert if cannot close */}
              {preflightData && !preflightData.canClose && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-lg text-xs text-rose-800 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-rose-900">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    <span>Closing Blocked — Action Required</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    {preflightData.blockers.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Closing Remarks & Digital Certification
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="e.g. Monthly payroll approved and disbursed. EOBI/PESSI reconciled. All working days audited."
                  value={closePeriodRemarks}
                  onChange={(e) => setClosePeriodRemarks(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setIsPreflightModalOpen(false);
                    setSelectedPeriodToClose(null);
                    setPreflightData(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!preflightData?.canClose}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 ${
                    preflightData?.canClose
                      ? 'bg-slate-900 hover:bg-black text-white'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Confirm Integrated Month Close & Lock Attendance</span>
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: CLOSE FISCAL YEAR                                */}
      {/* ========================================================= */}
      {isCloseYearModalOpen && activeFiscalYear && (
        <Modal
          isOpen={isCloseYearModalOpen}
          onClose={() => setIsCloseYearModalOpen(false)}
          title={`Annual Year-End Close: ${activeFiscalYear.fiscalYearName}`}
        >
          <form onSubmit={handleCloseFiscalYearSubmit} className="space-y-4">
            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg text-xs text-emerald-900">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Permanent Annual Seal</span>
              </div>
              <p className="mt-1">
                All 10 checklist controls have passed. Sealing this Fiscal Year locks all 12 monthly periods,
                records, statutory returns, and audit trails.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Executive Closing Signoff Notes
              </label>
              <textarea
                required
                rows={3}
                placeholder="e.g. Annual HR & Financial Audit complete. Books sealed for FY 2026-2027 by Board Authorization."
                value={closeYearNotes}
                onChange={(e) => setCloseYearNotes(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t">
              <button
                type="button"
                onClick={() => setIsCloseYearModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs"
              >
                Authorize & Seal Fiscal Year
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: REQUEST REOPENING                                */}
      {/* ========================================================= */}
      {isReopenRequestModalOpen && (
        <Modal
          isOpen={isReopenRequestModalOpen}
          onClose={() => setIsReopenRequestModalOpen(false)}
          title="Submit Controlled Reopening Request"
        >
          <form onSubmit={handleReopenRequestSubmit} className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg text-xs text-slate-700">
              <p>
                Reopening a locked period or closed fiscal year creates an auditable governance record.
                Executive approval is required before data modification is permitted.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target to Unlock</label>
              <select
                value={reopenForm.targetType}
                onChange={(e) =>
                  setReopenForm({
                    ...reopenForm,
                    targetType: e.target.value as 'FISCAL_YEAR' | 'MONTHLY_PERIOD',
                  })
                }
                className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
              >
                <option value="MONTHLY_PERIOD">Specific Monthly Pay Period</option>
                <option value="FISCAL_YEAR">Entire Fiscal Year</option>
              </select>
            </div>

            {reopenForm.targetType === 'MONTHLY_PERIOD' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Period</label>
                <select
                  required
                  value={reopenForm.payrollPeriodId}
                  onChange={(e) => setReopenForm({ ...reopenForm, payrollPeriodId: e.target.value })}
                  className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- Choose Period --</option>
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      Month #{p.sequenceNumber}: {p.periodName} — {formatStatusLabel(p.status)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Affected Module</label>
              <select
                value={reopenForm.affectedModule}
                onChange={(e) =>
                  setReopenForm({
                    ...reopenForm,
                    affectedModule: e.target.value as any,
                  })
                }
                className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
              >
                <option value="PAYROLL">Payroll & Deductions</option>
                <option value="ATTENDANCE">Attendance & Biometrics</option>
                <option value="STATUTORY">Statutory EOBI/PESSI</option>
                <option value="ALL">All Associated Modules</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Detailed Reason & Justification (Min 10 characters)
              </label>
              <textarea
                required
                rows={3}
                placeholder="Explain the administrative or statutory necessity for reopening this record..."
                value={reopenForm.reason}
                onChange={(e) => setReopenForm({ ...reopenForm, reason: e.target.value })}
                className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t">
              <button
                type="button"
                onClick={() => setIsReopenRequestModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold"
              >
                Submit Request
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: APPROVE REOPENING                                */}
      {/* ========================================================= */}
      {isApproveReopenModalOpen && selectedRequestToApprove && (
        <Modal
          isOpen={isApproveReopenModalOpen}
          onClose={() => setIsApproveReopenModalOpen(false)}
          title="Executive Reopening Authorization"
        >
          <form onSubmit={handleApproveReopenSubmit} className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-xs text-amber-900">
              <div className="font-bold">Authorizing Record Unlock</div>
              <p className="mt-1">
                Approving this request will immediately set the record status to REOPENED and lift editing blocks.
              </p>
            </div>

            <div className="text-xs space-y-1 bg-slate-50 p-3 rounded-lg border">
              <div>
                <span className="font-semibold text-slate-500">Requester:</span>{' '}
                <span className="font-bold">{selectedRequestToApprove.requestedByName || 'User'}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Reason:</span>{' '}
                <span className="font-bold">{selectedRequestToApprove.reason}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Module:</span>{' '}
                <span className="font-bold">{selectedRequestToApprove.affectedModule}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Authorization Notes & Instructions
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Approved by HR Director. Please recalculate and re-close by end of day."
                value={approveNotes}
                onChange={(e) => setApproveNotes(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t">
              <button
                type="button"
                onClick={() => setIsApproveReopenModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold"
              >
                Approve & Unlock Now
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ========================================================= */}
      {/* MODAL 6: OPEN NEXT FISCAL YEAR                            */}
      {/* ========================================================= */}
      {isOpenNextModalOpen && activeFiscalYear && (
        <Modal
          isOpen={isOpenNextModalOpen}
          onClose={() => setIsOpenNextModalOpen(false)}
          title="Open Successive Fiscal Year (Transition)"
        >
          <div className="space-y-4">
            <div className="bg-indigo-50 border border-indigo-200 p-3 rounded-lg text-xs text-indigo-900">
              <div className="font-bold flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-indigo-600" />
                <span>Annual Cycle Transition</span>
              </div>
              <p className="mt-1">
                Current year <strong>{activeFiscalYear.fiscalYearName}</strong> is sealed. This action will initialize
                the next annual cycle (e.g. 01-July-2027 to 30-June-2028) with 12 open monthly pay periods.
                The previous year remains historical and locked.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t">
              <button
                type="button"
                onClick={() => setIsOpenNextModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleOpenNextFiscalYear}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs"
              >
                Confirm & Open Next Fiscal Year
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ========================================================= */}
      {/* MODAL 7: REJECT REOPENING REQUEST                         */}
      {/* ========================================================= */}
      {isRejectModalOpen && selectedRequestToReject && (
        <Modal
          isOpen={isRejectModalOpen}
          onClose={() => {
            setIsRejectModalOpen(false);
            setSelectedRequestToReject(null);
            setRejectReasonInput('');
          }}
          title="Reject Reopening Authorization"
        >
          <form onSubmit={handleRejectReopenSubmit} className="space-y-4">
            <div className="bg-rose-50 border border-rose-200 p-3 rounded-lg text-xs text-rose-900">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Executive Rejection</span>
              </div>
              <p className="mt-1">
                Rejecting this request will mark it REJECTED and keep the requested records sealed and immutable.
              </p>
            </div>

            <div className="text-xs space-y-1 bg-slate-50 p-3 rounded-lg border">
              <div>
                <span className="font-semibold text-slate-500">Requester:</span>{' '}
                <span className="font-bold">{selectedRequestToReject.requestedByName || 'User'}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Target Type:</span>{' '}
                <span className="font-bold">{selectedRequestToReject.targetType}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Reason Given:</span>{' '}
                <span className="font-bold">{selectedRequestToReject.reason}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rejection Justification (Min 5 characters)
              </label>
              <textarea
                required
                rows={3}
                placeholder="State the compliance or administrative rationale for denying this reopening..."
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg p-2 focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t">
              <button
                type="button"
                onClick={() => {
                  setIsRejectModalOpen(false);
                  setSelectedRequestToReject(null);
                  setRejectReasonInput('');
                }}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!rejectReasonInput || rejectReasonInput.trim().length < 5}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
