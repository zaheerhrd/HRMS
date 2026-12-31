import React, { useState, useEffect } from 'react';
import {
  Fuel,
  Calculator,
  Calendar,
  Layers,
  Search,
  Filter,
  Plus,
  Edit,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  DollarSign,
  TrendingUp,
  Sliders,
  RefreshCw,
  Clock,
  User,
  ArrowRight,
  ShieldAlert,
  Percent,
  Building,
  Eye,
  SlidersHorizontal,
  Info,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  EmployeeFuelAllocation,
  MonthlyFuelRate,
  FuelCalculationRecord,
  FuelAllowanceSettingsData,
  PayrollPeriod,
} from '../../types/payroll.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface FuelAllowanceManagementViewProps {
  initialTab?: 'dashboard' | 'allocations' | 'rates' | 'calculate' | 'history' | 'reports' | 'settings';
}

export const FuelAllowanceManagementView: React.FC<FuelAllowanceManagementViewProps> = ({
  initialTab = 'dashboard',
}) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeTab, setActiveTab] = useState<'dashboard' | 'allocations' | 'rates' | 'calculate' | 'history' | 'reports' | 'settings'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Dashboard state
  const [dashboardMetrics, setDashboardMetrics] = useState<any>(null);

  // Allocations state
  const [allocations, setAllocations] = useState<EmployeeFuelAllocation[]>([]);
  const [isAllocationModalOpen, setIsAllocationModalOpen] = useState(false);
  const [editingAllocation, setEditingAllocation] = useState<EmployeeFuelAllocation | null>(null);
  const [allocationFormData, setAllocationFormData] = useState({
    employeeId: '',
    fuelType: 'PETROL',
    allocatedLitres: '',
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
    status: 'ACTIVE',
    remarks: '',
  });

  // Rates state
  const [rates, setRates] = useState<MonthlyFuelRate[]>([]);
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);
  const [editingRate, setEditingRate] = useState<MonthlyFuelRate | null>(null);
  const [rateFormData, setRateFormData] = useState({
    salaryMonth: new Date().toISOString().slice(0, 7),
    payrollPeriodId: '',
    fuelType: 'PETROL',
    ratePerLitre: '',
    effectiveDate: new Date().toISOString().split('T')[0],
    remarks: 'Monthly regulated fuel price (Rs./Litre)',
    status: 'APPROVED',
  });
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };
  const [rateModalError, setRateModalError] = useState<string | null>(null);
  const [submittingRate, setSubmittingRate] = useState(false);

  const formatToISODate = (val: string): string => {
    if (!val) return '';
    const clean = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
    const ymdMatch = clean.match(/^(\d{4})\s*[-/]\s*(\d{1,2})\s*[-/]\s*(\d{1,2})/);
    if (ymdMatch) {
      const y = ymdMatch[1];
      const m = String(parseInt(ymdMatch[2], 10)).padStart(2, '0');
      const d = String(parseInt(ymdMatch[3], 10)).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    const dmyMatch = clean.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2,4})/);
    if (dmyMatch) {
      let p1 = parseInt(dmyMatch[1], 10);
      let p2 = parseInt(dmyMatch[2], 10);
      let y = dmyMatch[3];
      if (y.length === 2) y = `20${y}`;
      let day = String(p1).padStart(2, '0');
      let month = String(p2).padStart(2, '0');
      if (p1 <= 12 && p2 > 12) {
        month = String(p1).padStart(2, '0');
        day = String(p2).padStart(2, '0');
      }
      return `${y}-${month}-${day}`;
    }
    const d = new Date(clean);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }
    return clean;
  };

  // Calculation & History state
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [calculations, setCalculations] = useState<FuelCalculationRecord[]>([]);
  const [isCalculating, setIsCalculating] = useState(false);

  // Manual Adjustment Modal
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [selectedCalcForAdjust, setSelectedCalcForAdjust] = useState<FuelCalculationRecord | null>(null);
  const [adjustmentAmount, setAdjustmentAmount] = useState('0');
  const [adjustmentRemarks, setAdjustmentRemarks] = useState('');

  // Settings state
  const [settings, setSettings] = useState<FuelAllowanceSettingsData | null>(null);
  const [settingsFormData, setSettingsFormData] = useState({
    defaultFuelType: 'PETROL',
    roundingRule: 'NEAREST_WHOLE_RUPEE',
    prorationBasis: 'CALENDAR_DAYS',
    includeApprovedLeaveInPayableDays: true,
    includeWeeklyOffsInPayableDays: true,
    includeHolidaysInPayableDays: true,
    autoIncludeInPayroll: true,
    requireApprovalForRate: false,
    requireApprovalForAllocation: false,
    remarks: '',
  });

  // Reports state
  const [reportData, setReportData] = useState<any>(null);
  const [reportType, setReportType] = useState('MONTHLY_CALCULATION');

  // Employees master for dropdowns
  const [employeesList, setEmployeesList] = useState<Array<{ id: string; fullName: string; employeeId: string; departmentName?: string }>>([]);

  const fetchPeriods = async () => {
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/periods${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setPeriods(data);
        if (data.length > 0) {
          const exists = data.some((p: any) => p.id === selectedPeriodId);
          if (!selectedPeriodId || !exists) {
            const july = data.find((p: any) => p.salaryMonth === '2026-07');
            setSelectedPeriodId(july ? july.id : data[0].id);
          }
        } else {
          setSelectedPeriodId('');
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchEmployees = async () => {
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/employees${compParam}`);
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.employees || data.data || [];
        setEmployeesList(list);
      }
    } catch (e) {
      console.error('Failed to load employees for fuel allocation:', e);
    }
  };

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/fuel/dashboard${compParam}`);
      if (res.ok) {
        setDashboardMetrics(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchAllocations = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/fuel/allocations${compParam}`);
      if (res.ok) {
        setAllocations(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchRates = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/fuel/rates${compParam}`);
      if (res.ok) {
        setRates(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchCalculations = async (periodId?: string) => {
    const pid = periodId || selectedPeriodId;
    if (!pid) return;
    try {
      setLoading(true);
      const compParam = selectedCompany ? `&companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/fuel/calculations?payrollPeriodId=${pid}${compParam}`);
      if (res.ok) {
        setCalculations(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchSettings = async (silent = false) => {
    if (!selectedCompany) return;
    try {
      if (!silent) setLoading(true);
      const res = await authFetch(`/api/payroll/fuel/settings?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setSettings(data);
        setSettingsFormData({
          defaultFuelType: data.defaultFuelType || 'PETROL',
          roundingRule: data.roundingRule || 'NEAREST_WHOLE_RUPEE',
          prorationBasis: data.prorationBasis || 'CALENDAR_DAYS',
          includeApprovedLeaveInPayableDays: data.includeApprovedLeaveInPayableDays !== false,
          includeWeeklyOffsInPayableDays: data.includeWeeklyOffsInPayableDays !== false,
          includeHolidaysInPayableDays: data.includeHolidaysInPayableDays !== false,
          autoIncludeInPayroll: data.autoIncludeInPayroll !== false,
          requireApprovalForRate: Boolean(data.requireApprovalForRate),
          requireApprovalForAllocation: Boolean(data.requireApprovalForAllocation),
          remarks: data.remarks || '',
        });
      }
    } catch (e) {
      console.error(e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchReports = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const periodParam = selectedPeriodId ? `&payrollPeriodId=${selectedPeriodId}` : '';
      const res = await authFetch(`/api/payroll/fuel/reports${compParam}&reportType=${reportType}${periodParam}`);
      if (res.ok) {
        setReportData(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPeriods();
    fetchEmployees();
    fetchSettings(true);
  }, [selectedCompany]);

  useEffect(() => {
    if (activeTab === 'dashboard') fetchDashboardData();
    else if (activeTab === 'allocations') {
      fetchAllocations();
      fetchEmployees();
    }
    else if (activeTab === 'rates') fetchRates();
    else if (activeTab === 'calculate' || activeTab === 'history') fetchCalculations();
    else if (activeTab === 'reports') fetchReports();
    else if (activeTab === 'settings') fetchSettings();
  }, [activeTab, selectedCompany, selectedPeriodId]);

  // Run Monthly Fuel Allowance Calculation
  const handleTriggerCalculation = async () => {
    if (!selectedPeriodId || !selectedCompany) {
      showToast('Select payroll period and company', 'error');
      return;
    }
    try {
      setIsCalculating(true);
      const res = await authFetch('/api/payroll/fuel/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          payrollPeriodId: selectedPeriodId,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        showToast(data.message || 'Fuel calculation executed successfully', 'success');
        fetchCalculations(selectedPeriodId);
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to calculate fuel', 'error');
      }
    } catch (e: any) {
      showToast(e.message || 'Error executing calculation', 'error');
    } finally {
      setIsCalculating(false);
    }
  };

  // Save Allocation
  const handleSaveAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) {
      showToast('Please select a company', 'error');
      return;
    }
    if (!allocationFormData.employeeId) {
      showToast('Please select an employee', 'error');
      return;
    }

    const fromIso = formatToISODate(allocationFormData.effectiveFrom);
    if (!fromIso || !/^\d{4}-\d{2}-\d{2}$/.test(fromIso)) {
      showToast('Effective From date must be valid (YYYY-MM-DD or DD - MM - YYYY)', 'error');
      return;
    }

    const toIso = allocationFormData.effectiveTo ? formatToISODate(allocationFormData.effectiveTo) : null;
    const numLitres = Number(allocationFormData.allocatedLitres);
    if (isNaN(numLitres) || numLitres <= 0) {
      showToast('Monthly fuel allocation must be a valid positive number', 'error');
      return;
    }

    try {
      const url = editingAllocation
        ? `/api/payroll/fuel/allocations/${editingAllocation.id}`
        : '/api/payroll/fuel/allocations';
      const method = editingAllocation ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          employeeId: allocationFormData.employeeId,
          fuelType: allocationFormData.fuelType || 'PETROL',
          allocatedLitres: numLitres,
          effectiveFrom: fromIso,
          effectiveTo: toIso || null,
          status: allocationFormData.status || 'ACTIVE',
          remarks: allocationFormData.remarks?.trim() || null,
        }),
      });

      if (res.ok) {
        setIsAllocationModalOpen(false);
        setEditingAllocation(null);
        showToast('Fuel allocation saved successfully', 'success');
        fetchAllocations();
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to save allocation', 'error');
      }
    } catch (e: any) {
      showToast(e.message || 'Error saving allocation', 'error');
    }
  };

  // Save Rate
  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setRateModalError(null);
    if (!selectedCompany) {
      const msg = 'Please select a company before saving fuel rate.';
      setRateModalError(msg);
      showToast(msg, 'error');
      return;
    }

    const isoDate = formatToISODate(rateFormData.effectiveDate);
    const numPrice = Number(rateFormData.ratePerLitre);

    if (isNaN(numPrice) || numPrice <= 0) {
      setRateModalError('Fuel Price per Litre must be a valid positive number');
      return;
    }
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      setRateModalError('Effective Date must be a valid date (e.g. YYYY-MM-DD or DD - MM - YYYY)');
      return;
    }

    try {
      setSubmittingRate(true);
      const url = editingRate ? `/api/payroll/fuel/rates/${editingRate.id}` : '/api/payroll/fuel/rates';
      const method = editingRate ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          payrollPeriodId: rateFormData.payrollPeriodId?.trim() || null,
          salaryMonth: (rateFormData.salaryMonth && rateFormData.salaryMonth.trim()) || isoDate.slice(0, 7),
          fuelType: rateFormData.fuelType || 'PETROL',
          ratePerLitre: numPrice,
          effectiveDate: isoDate,
          remarks: rateFormData.remarks?.trim() || null,
          status: rateFormData.status || 'APPROVED',
        }),
      });

      if (res.ok) {
        setIsRateModalOpen(false);
        setEditingRate(null);
        setRateModalError(null);
        showToast(editingRate ? 'Monthly fuel price updated successfully.' : 'Monthly fuel price saved successfully.', 'success');
        fetchRates();
      } else {
        const err = await res.json();
        const errMsg = err.error || 'Failed to save rate';
        setRateModalError(errMsg);
        showToast(errMsg, 'error');
      }
    } catch (e: any) {
      const errMsg = e.message || 'Network error occurred while saving fuel rate';
      setRateModalError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setSubmittingRate(false);
    }
  };

  // Save Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) {
      showToast('Please select a company', 'error');
      return;
    }
    try {
      const res = await authFetch('/api/payroll/fuel/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...settingsFormData,
          companyId: selectedCompany.id,
        }),
      });

      if (res.ok) {
        showToast('Fuel allowance settings saved successfully', 'success');
        fetchSettings();
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to save settings', 'error');
      }
    } catch (e: any) {
      showToast(e.message || 'Error saving settings', 'error');
    }
  };

  // Save Manual Adjustment
  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCalcForAdjust) return;
    try {
      const res = await authFetch(`/api/payroll/fuel/calculations/${selectedCalcForAdjust.id}/adjust`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adjustmentAmount: Number(adjustmentAmount),
          remarks: adjustmentRemarks,
        }),
      });

      if (res.ok) {
        setIsAdjustModalOpen(false);
        setSelectedCalcForAdjust(null);
        showToast('Fuel adjustment applied successfully', 'success');
        fetchCalculations(selectedPeriodId);
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to apply adjustment', 'error');
      }
    } catch (e: any) {
      showToast(e.message || 'Error applying adjustment', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <Fuel className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-slate-800">Fuel Allowance Management & Payroll Integration</h2>
              <p className="text-xs text-slate-500">
                Attendance-based fuel allowance formula: (Allocated Litres × Monthly Fuel Rate) × Eligible Payable Days ÷{' '}
                {settings?.prorationBasis === 'WORKING_DAYS' ? 'Scheduled Working Days' : 'Calendar Days'}
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 text-xs">
            <Calendar className="w-4 h-4 text-slate-500" />
            <span className="text-slate-500 font-medium">Period:</span>
            <select
              value={selectedPeriodId}
              onChange={(e) => setSelectedPeriodId(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 focus:outline-hidden"
            >
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.periodName}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => {
              if (activeTab === 'allocations') {
                fetchEmployees();
                setEditingAllocation(null);
                setAllocationFormData({
                  employeeId: employeesList[0]?.id || '',
                  fuelType: 'PETROL',
                  allocatedLitres: '100',
                  effectiveFrom: '2026-07-01',
                  effectiveTo: '',
                  status: 'ACTIVE',
                  remarks: 'Corporate fuel quota entitlement',
                });
                setIsAllocationModalOpen(true);
              } else if (activeTab === 'rates') {
                setEditingRate(null);
                const curP = periods.find((p) => p.id === selectedPeriodId);
                setRateFormData({
                  salaryMonth: curP?.salaryMonth || '2026-07',
                  payrollPeriodId: curP?.id || '',
                  fuelType: 'PETROL',
                  ratePerLitre: '350',
                  effectiveDate: curP?.startDate || '2026-07-01',
                  remarks: 'Applicable monthly fuel rate',
                  status: 'APPROVED',
                });
                setIsRateModalOpen(true);
              } else {
                handleTriggerCalculation();
              }
            }}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs cursor-pointer"
          >
            {activeTab === 'allocations' && <><Plus className="w-4 h-4" /> New Allocation</>}
            {activeTab === 'rates' && <><Plus className="w-4 h-4" /> Add Monthly Rate</>}
            {activeTab !== 'allocations' && activeTab !== 'rates' && (
              <><Calculator className="w-4 h-4" /> Calculate Fuel</>
            )}
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 gap-1 overflow-x-auto text-xs">
        {[
          { key: 'dashboard', label: 'Fuel Dashboard', icon: TrendingUp },
          { key: 'allocations', label: 'Employee Fuel Allocations', icon: User },
          { key: 'rates', label: 'Monthly Fuel Rates', icon: DollarSign },
          { key: 'calculate', label: 'Monthly Fuel Calculation', icon: Calculator },
          { key: 'history', label: 'Fuel Allowance History', icon: Clock },
          { key: 'reports', label: 'Fuel Allowance Reports', icon: FileText },
          { key: 'settings', label: 'Fuel Settings', icon: Sliders },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-2 px-4 py-2.5 font-semibold transition-all border-b-2 shrink-0 cursor-pointer ${
                isActive
                  ? 'border-emerald-600 text-emerald-800 bg-emerald-50/40'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-emerald-600' : 'text-slate-400'}`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && dashboardMetrics && (
        <div className="space-y-6">
          {/* Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500 block">Eligible Employees</span>
              <div className="text-2xl font-bold text-slate-800 mt-1">
                {dashboardMetrics.metrics.totalEmployeesAllocated}
              </div>
              <span className="text-[11px] text-emerald-600 font-medium mt-1 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Active Monthly Entitlements
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500 block">Total Allocated Fuel</span>
              <div className="text-2xl font-bold text-indigo-700 mt-1 font-mono">
                {dashboardMetrics.metrics.totalLitresAllocated.toLocaleString()} <span className="text-sm font-sans font-normal text-slate-500">Litres</span>
              </div>
              <span className="text-[11px] text-slate-400 block mt-1">
                Monthly corporate fuel quota
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500 block">Current Monthly Fuel Price</span>
              <div className="text-2xl font-bold text-emerald-700 mt-1 font-mono">
                Rs. {dashboardMetrics.metrics.currentFuelRate} <span className="text-sm font-sans font-normal text-slate-500">/ Litre</span>
              </div>
              <span className="text-[11px] text-slate-500 block mt-1">
                Applicable month: <strong className="text-slate-800">{dashboardMetrics.metrics.currentRateMonth}</strong>
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500 block">Calculated Fuel Allowance</span>
              <div className="text-2xl font-bold text-slate-900 mt-1 font-mono">
                Rs. {dashboardMetrics.metrics.totalFuelPayableYTD.toLocaleString()}
              </div>
              <span className="text-[11px] text-slate-500 block mt-1">
                Integrated into Payroll compensation
              </span>
            </div>
          </div>

          {/* Quick Tables: Recent Rates & Recent Calculations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recent Fuel Rates */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
                <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-emerald-600" /> Applicable Monthly Fuel Rates
                </h3>
                <button
                  onClick={() => setActiveTab('rates')}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Manage Rates →
                </button>
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Month</th>
                    <th className="py-2.5 px-4">Fuel Type</th>
                    <th className="py-2.5 px-4 text-right">Price per Litre</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dashboardMetrics.latestRates.map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4 font-semibold text-slate-800">{r.salaryMonth}</td>
                      <td className="py-2.5 px-4">{r.fuelType}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                        Rs. {Number(r.ratePerLitre).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          {formatStatusLabel(r.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Recent Fuel Calculations */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
                <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-indigo-600" /> Recent Calculations in Payroll
                </h3>
                <button
                  onClick={() => setActiveTab('calculate')}
                  className="text-xs font-semibold text-indigo-700 hover:underline"
                >
                  View Details →
                </button>
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Employee</th>
                    <th className="py-2.5 px-4 text-center">Litres</th>
                    <th className="py-2.5 px-4 text-center">Days (Pay/Cal)</th>
                    <th className="py-2.5 px-4 text-right">Payable Fuel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dashboardMetrics.recentCalculations.slice(0, 5).map((c: any) => (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4">
                        <span className="font-semibold text-slate-900 block">{c.employeeName}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{c.employeeCode}</span>
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono">{Number(c.allocatedLitres)}L</td>
                      <td className="py-2.5 px-4 text-center font-mono">
                        {Number(c.eligiblePayableDays)} / {c.calendarDays}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">
                        Rs. {Number(c.finalPayableAllowance).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  {dashboardMetrics.recentCalculations.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400">
                        No calculations recorded yet. Run calculation for the current period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EMPLOYEE FUEL ALLOCATIONS */}
      {activeTab === 'allocations' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center gap-4 bg-white p-4 rounded-xl border border-slate-200">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search employee name or code..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              />
            </div>
            <button
              onClick={() => {
                fetchEmployees();
                setEditingAllocation(null);
                setAllocationFormData({
                  employeeId: employeesList[0]?.id || '',
                  fuelType: 'PETROL',
                  allocatedLitres: '100',
                  effectiveFrom: '2026-07-01',
                  effectiveTo: '',
                  status: 'ACTIVE',
                  remarks: '',
                });
                setIsAllocationModalOpen(true);
              }}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Assign Fuel Allocation
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Department / Designation</th>
                  <th className="py-3 px-4">Fuel Type</th>
                  <th className="py-3 px-4 text-center">Allocated Litres</th>
                  <th className="py-3 px-4">Effective From</th>
                  <th className="py-3 px-4">Effective To</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allocations
                  .filter(
                    (a) =>
                      a.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      a.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase())
                  )
                  .map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <strong className="text-slate-900 block">{a.employeeName}</strong>
                        <span className="text-[11px] text-slate-400 font-mono">{a.employeeCode}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <span>{a.departmentName || '—'}</span>
                        <span className="block text-slate-400 text-[11px]">{a.designationTitle || '—'}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                          {a.fuelType}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="text-sm font-bold font-mono text-emerald-700">
                          {Number(a.allocatedLitres).toFixed(0)} <span className="text-[10px] text-slate-500 font-normal">Litres</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-mono">{a.effectiveFrom}</td>
                      <td className="py-3 px-4 text-slate-500 font-mono">{a.effectiveTo || 'Ongoing'}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            a.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {formatStatusLabel(a.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setEditingAllocation(a);
                              setAllocationFormData({
                                employeeId: a.employeeId,
                                fuelType: a.fuelType,
                                allocatedLitres: a.allocatedLitres,
                                effectiveFrom: a.effectiveFrom,
                                effectiveTo: a.effectiveTo || '',
                                status: a.status,
                                remarks: a.remarks || '',
                              });
                              setIsAllocationModalOpen(true);
                            }}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded"
                            title="Edit Allocation"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                {allocations.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                      No fuel allocations recorded yet. Click "Assign Fuel Allocation" to entitle an employee.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: MONTHLY FUEL RATES */}
      {activeTab === 'rates' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <h3 className="text-sm font-bold text-slate-800">Monthly Regulated Fuel Prices (PKR / Litre)</h3>
            <p className="text-xs text-slate-500">
              Rates are specific to each payroll month and prevent silent changes to historical periods.
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Payroll Month</th>
                  <th className="py-3 px-4">Fuel Type</th>
                  <th className="py-3 px-4 text-right">Price per Litre (PKR)</th>
                  <th className="py-3 px-4">Effective Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Remarks / Reference</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rates.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">{r.salaryMonth}</strong>
                      <span className="text-[11px] text-slate-400">{r.periodName || '—'}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        {r.fuelType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-800 text-sm">
                      Rs. {Number(r.ratePerLitre).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-slate-700 font-mono">{formatDate(r.effectiveDate)}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 max-w-xs truncate">{r.remarks || '—'}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => {
                          setEditingRate(r);
                          setRateFormData({
                            salaryMonth: r.salaryMonth,
                            payrollPeriodId: r.payrollPeriodId || '',
                            fuelType: r.fuelType,
                            ratePerLitre: r.ratePerLitre,
                            effectiveDate: r.effectiveDate,
                            remarks: r.remarks || '',
                            status: r.status,
                          });
                          setIsRateModalOpen(true);
                        }}
                        className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded"
                        title="Edit Rate"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: MONTHLY FUEL CALCULATION & REVIEW */}
      {activeTab === 'calculate' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex justify-between items-center gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                Period Calculation: {periods.find((p) => p.id === selectedPeriodId)?.periodName || 'Selected Period'}
              </h3>
              <p className="text-xs text-slate-500">
                Attendance-linked calculations automatically generated for all allocated employees.
              </p>
            </div>
            <button
              onClick={handleTriggerCalculation}
              disabled={isCalculating}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCalculating ? 'animate-spin' : ''}`} />
              {isCalculating ? 'Calculating...' : 'Recalculate Fuel Allowances'}
            </button>
          </div>

          {/* Calculations Detail Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4 text-center">Allocated Litres</th>
                  <th className="py-3 px-4 text-right">Rate / Litre</th>
                  <th className="py-3 px-4 text-right">Full Monthly Allowance</th>
                  <th className="py-3 px-4 text-center">
                    {settings?.prorationBasis === 'WORKING_DAYS' ? 'Working Days' : 'Month Days'}
                  </th>
                  <th className="py-3 px-4 text-center">Payable Days</th>
                  <th className="py-3 px-4 text-center">Deducted Days</th>
                  <th className="py-3 px-4 text-right">Adjustment</th>
                  <th className="py-3 px-4 text-right bg-emerald-50/50 text-emerald-950 font-bold">
                    Final Payable Fuel (PKR)
                  </th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calculations.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">{c.employeeName}</strong>
                      <span className="text-[11px] text-slate-400 font-mono">{c.employeeCode}</span>
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-semibold">
                      {Number(c.allocatedLitres)}L
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700">
                      Rs. {Number(c.ratePerLitre).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-800">
                      Rs. {Number(c.fullMonthlyAllowance).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-center font-mono">{c.calendarDays}</td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-slate-900">
                      {Number(c.eligiblePayableDays).toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-rose-700 font-semibold">
                      {Number(c.absentDaysDeducted) > 0 ? `-${Number(c.absentDaysDeducted)}` : '0'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600">
                      {Number(c.adjustmentAmount) !== 0 ? `Rs. ${Number(c.adjustmentAmount).toLocaleString()}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-extrabold text-emerald-800 text-sm bg-emerald-50/30">
                      Rs. {Number(c.finalPayableAllowance).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          c.calculationStatus === 'FLAGGED_FOR_REVIEW'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {c.calculationStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => {
                          setSelectedCalcForAdjust(c);
                          setAdjustmentAmount(c.adjustmentAmount || '0');
                          setAdjustmentRemarks(c.adjustmentRemarks || '');
                          setIsAdjustModalOpen(true);
                        }}
                        className="p-1 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded"
                        title="Adjust Amount"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {calculations.length === 0 && (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-400">
                      No fuel calculations found for this period. Click "Recalculate Fuel Allowances" above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: HISTORY & AUDIT */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Fuel Calculation Audit & Payment History</h3>
            <p className="text-xs text-slate-500">
              Traceable records preserving original rate, allocation, days count, and final payment amount.
            </p>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {calculations.map((c) => (
              <div key={c.id} className="py-3 flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <strong className="text-slate-900 text-sm">{c.employeeName}</strong>
                    <span className="font-mono text-slate-400 text-[11px]">{c.employeeCode}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] bg-slate-100 font-semibold">{c.salaryMonth}</span>
                  </div>
                  <p className="text-slate-500 mt-0.5 font-mono text-[11px]">
                    Formula Trace: ({Number(c.allocatedLitres)}L × Rs. {Number(c.ratePerLitre)}) = Rs. {Number(c.fullMonthlyAllowance).toLocaleString()} × {c.eligiblePayableDays} / {c.calendarDays} days
                  </p>
                  {c.remarks && <p className="text-slate-400 text-[11px] italic mt-0.5">{c.remarks}</p>}
                </div>
                <div className="text-right">
                  <div className="font-mono text-base font-bold text-emerald-800">
                    Rs. {Number(c.finalPayableAllowance).toLocaleString()}
                  </div>
                  <span className="text-[10px] text-slate-400 block">
                    Calculated: {new Date(c.calculatedAt).toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: REPORTS */}
      {activeTab === 'reports' && reportData && (
        <div className="space-y-6">
          {/* Department Breakdown Cards */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
            <h3 className="text-sm font-bold text-slate-800 mb-3">Fuel Allowance by Department / Location</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {reportData.departmentSummary?.map((d: any, idx: number) => (
                <div key={idx} className="bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                  <span className="text-xs font-semibold text-slate-700 block truncate">{d.departmentName}</span>
                  <div className="text-lg font-bold font-mono text-emerald-800 mt-1">
                    Rs. {Number(d.totalPayable).toLocaleString()}
                  </div>
                  <span className="text-[11px] text-slate-500 block mt-0.5">
                    {d.count} employee(s) • {d.totalLitres} Litres
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Full Report Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
              <h3 className="text-sm font-bold text-slate-800">Detailed Fuel Allowance Report</h3>
              <span className="text-xs text-slate-500 font-mono">
                Total Records: {reportData.records?.length || 0}
              </span>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Period</th>
                  <th className="py-2.5 px-4">Employee</th>
                  <th className="py-2.5 px-4">Department</th>
                  <th className="py-2.5 px-4 text-center">Allocated Litres</th>
                  <th className="py-2.5 px-4 text-right">Rate</th>
                  <th className="py-2.5 px-4 text-center">Payable / Cal Days</th>
                  <th className="py-2.5 px-4 text-right font-bold text-slate-900">Total Payable Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.records?.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 font-mono">{r.salaryMonth}</td>
                    <td className="py-2.5 px-4">
                      <strong className="text-slate-900 block">{r.employeeName}</strong>
                      <span className="text-[11px] text-slate-400 font-mono">{r.employeeCode}</span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{r.departmentName}</td>
                    <td className="py-2.5 px-4 text-center font-mono">{Number(r.allocatedLitres)}L</td>
                    <td className="py-2.5 px-4 text-right font-mono">Rs. {Number(r.ratePerLitre)}</td>
                    <td className="py-2.5 px-4 text-center font-mono">
                      {Number(r.eligiblePayableDays)} / {r.calendarDays}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-800">
                      Rs. {Number(r.finalPayableAllowance).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: SETTINGS */}
      {activeTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6 max-w-2xl">
          <div>
            <h3 className="text-base font-bold text-slate-800">Fuel Allowance Calculation Configuration</h3>
            <p className="text-xs text-slate-500 mt-1">
              Configure currency rounding rules, proration policies, and payroll integration preferences.
            </p>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Attendance Proration Basis</label>
              <select
                value={settingsFormData.prorationBasis}
                onChange={(e) => setSettingsFormData({ ...settingsFormData, prorationBasis: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="CALENDAR_DAYS">
                  Calendar Days Basis (Payable Worked Days ÷ Calendar Days — Aligned with Payroll)
                </option>
                <option value="WORKING_DAYS">
                  Scheduled Working Days Basis (Actual Duty Days ÷ Working Days Excluding Weekly Offs & Holidays)
                </option>
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Currency Rounding Rule</label>
              <select
                value={settingsFormData.roundingRule}
                onChange={(e) => setSettingsFormData({ ...settingsFormData, roundingRule: e.target.value as any })}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="NEAREST_WHOLE_RUPEE">Round to Nearest Whole Pakistani Rupee (e.g. Rs. 33,871)</option>
                <option value="TWO_DECIMALS">Two Decimal Precision (e.g. Rs. 33,870.97)</option>
                <option value="CEIL">Round Up / Ceiling</option>
                <option value="FLOOR">Round Down / Floor</option>
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Default Fuel Type</label>
              <select
                value={settingsFormData.defaultFuelType}
                onChange={(e) => setSettingsFormData({ ...settingsFormData, defaultFuelType: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="PETROL">Petrol / Super Motor Gasoline</option>
                <option value="DIESEL">High Speed Diesel (HSD)</option>
                <option value="HIGH_OCTANE">High Octane (HOBC)</option>
                <option value="CNG">Compressed Natural Gas (CNG)</option>
              </select>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsFormData.autoIncludeInPayroll}
                  onChange={(e) => setSettingsFormData({ ...settingsFormData, autoIncludeInPayroll: e.target.checked })}
                  className="rounded text-emerald-600"
                />
                <span className="font-semibold text-slate-800">Automatically include fuel allowance during payroll processing</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsFormData.includeWeeklyOffsInPayableDays}
                  onChange={(e) => setSettingsFormData({ ...settingsFormData, includeWeeklyOffsInPayableDays: e.target.checked })}
                  className="rounded text-emerald-600"
                />
                <span className="text-slate-700">Include weekly offs in eligible payable days</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsFormData.includeHolidaysInPayableDays}
                  onChange={(e) => setSettingsFormData({ ...settingsFormData, includeHolidaysInPayableDays: e.target.checked })}
                  className="rounded text-emerald-600"
                />
                <span className="text-slate-700">Include gazetted public holidays in eligible payable days</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsFormData.includeApprovedLeaveInPayableDays}
                  onChange={(e) => setSettingsFormData({ ...settingsFormData, includeApprovedLeaveInPayableDays: e.target.checked })}
                  className="rounded text-emerald-600"
                />
                <span className="text-slate-700">Include approved paid leave in eligible payable days</span>
              </label>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Remarks / Policy Notes</label>
              <textarea
                rows={2}
                value={settingsFormData.remarks}
                onChange={(e) => setSettingsFormData({ ...settingsFormData, remarks: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg"
                placeholder="Policy remarks..."
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-xs"
            >
              Save Configuration
            </button>
          </div>
        </form>
      )}

      {/* MODAL: ASSIGN FUEL ALLOCATION */}
      <Modal
        isOpen={isAllocationModalOpen}
        onClose={() => setIsAllocationModalOpen(false)}
        title={editingAllocation ? 'Edit Employee Fuel Allocation' : 'Assign Employee Fuel Allocation'}
      >
        <form onSubmit={handleSaveAllocation} className="space-y-4 text-xs">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Employee <span className="text-rose-500">*</span>
            </label>
            <EmployeeSearchSelect
              employees={employeesList}
              value={allocationFormData.employeeId}
              onChange={(val) => setAllocationFormData({ ...allocationFormData, employeeId: val })}
              placeholder="Search employee by ID or name..."
              emptyLabel="-- Select Employee --"
              disabled={!!editingAllocation}
              required
            />
            {employeesList.length === 0 && (
              <p className="text-[11px] text-amber-600 mt-1">No employees loaded. Fetching directory...</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Monthly Fuel Allocation (Litres)</label>
              <input
                type="number"
                min="1"
                step="0.5"
                value={allocationFormData.allocatedLitres}
                onChange={(e) => setAllocationFormData({ ...allocationFormData, allocatedLitres: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold"
                required
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Fuel Type</label>
              <select
                value={allocationFormData.fuelType}
                onChange={(e) => setAllocationFormData({ ...allocationFormData, fuelType: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="PETROL">Petrol</option>
                <option value="DIESEL">Diesel</option>
                <option value="HIGH_OCTANE">High Octane</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Effective From</label>
              <input
                type="date"
                value={allocationFormData.effectiveFrom}
                onChange={(e) => setAllocationFormData({ ...allocationFormData, effectiveFrom: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg font-mono"
                required
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Effective To (Optional)</label>
              <input
                type="date"
                value={allocationFormData.effectiveTo}
                onChange={(e) => setAllocationFormData({ ...allocationFormData, effectiveTo: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Status</label>
            <select
              value={allocationFormData.status}
              onChange={(e) => setAllocationFormData({ ...allocationFormData, status: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded-lg bg-white"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Remarks</label>
            <textarea
              rows={2}
              value={allocationFormData.remarks}
              onChange={(e) => setAllocationFormData({ ...allocationFormData, remarks: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded-lg"
              placeholder="e.g. Mr. Zaheer Executive fuel entitlement (100 Litres/month)"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAllocationModalOpen(false)}
              className="px-3 py-1.5 border border-slate-200 rounded-lg text-slate-600 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold shadow-xs"
            >
              Save Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: MONTHLY FUEL RATE */}
      <Modal
        isOpen={isRateModalOpen}
        onClose={() => {
          setIsRateModalOpen(false);
          setRateModalError(null);
        }}
        title={editingRate ? 'Edit Monthly Fuel Rate' : 'Enter Applicable Monthly Fuel Price'}
      >
        <form onSubmit={handleSaveRate} className="space-y-4 text-xs">
          {rateModalError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{rateModalError}</span>
              </div>
              <button
                type="button"
                onClick={() => setRateModalError(null)}
                className="text-rose-500 hover:text-rose-700 p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Payroll Month</label>
              <input
                type="text"
                placeholder="YYYY-MM (e.g. 2026-07)"
                value={rateFormData.salaryMonth}
                onChange={(e) => setRateFormData({ ...rateFormData, salaryMonth: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold"
                required
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Fuel Type</label>
              <select
                value={rateFormData.fuelType}
                onChange={(e) => setRateFormData({ ...rateFormData, fuelType: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="PETROL">Petrol</option>
                <option value="DIESEL">Diesel</option>
                <option value="HIGH_OCTANE">High Octane</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Fuel Price per Litre (PKR)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                placeholder="e.g. 350.00"
                value={rateFormData.ratePerLitre}
                onChange={(e) => setRateFormData({ ...rateFormData, ratePerLitre: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold text-emerald-800"
                required
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Effective Date</label>
              <input
                type="date"
                value={rateFormData.effectiveDate}
                onChange={(e) => setRateFormData({ ...rateFormData, effectiveDate: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg font-mono"
                required
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Remarks / Reference</label>
            <textarea
              rows={2}
              value={rateFormData.remarks}
              onChange={(e) => setRateFormData({ ...rateFormData, remarks: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded-lg"
              placeholder="e.g. Regulated monthly retail fuel price notification"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsRateModalOpen(false);
                setRateModalError(null);
              }}
              className="px-3 py-1.5 border border-slate-200 rounded-lg text-slate-600 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingRate}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-semibold shadow-xs flex items-center gap-1.5"
            >
              {submittingRate ? 'Saving...' : 'Save Fuel Rate'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: MANUAL CALCULATION ADJUSTMENT */}
      <Modal
        isOpen={isAdjustModalOpen}
        onClose={() => setIsAdjustModalOpen(false)}
        title="Adjust Employee Fuel Allowance"
      >
        <form onSubmit={handleSaveAdjustment} className="space-y-4 text-xs">
          {selectedCalcForAdjust && (
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
              <span className="font-bold text-slate-900 block">{selectedCalcForAdjust.employeeName}</span>
              <div className="text-[11px] text-slate-500 font-mono">
                Original Unrounded: Rs. {Number(selectedCalcForAdjust.unroundedPayableAllowance).toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                Currently Payable: Rs. {Number(selectedCalcForAdjust.finalPayableAllowance).toLocaleString()}
              </div>
            </div>
          )}

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Adjustment Amount (+ or - PKR)</label>
            <input
              type="number"
              step="1"
              value={adjustmentAmount}
              onChange={(e) => setAdjustmentAmount(e.target.value)}
              className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold"
              required
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Adjustment Justification / Reason</label>
            <textarea
              rows={2}
              value={adjustmentRemarks}
              onChange={(e) => setAdjustmentRemarks(e.target.value)}
              className="w-full p-2 border border-slate-200 rounded-lg"
              placeholder="Reason for fuel adjustment..."
              required
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAdjustModalOpen(false)}
              className="px-3 py-1.5 border border-slate-200 rounded-lg text-slate-600 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold shadow-xs"
            >
              Apply Adjustment
            </button>
          </div>
        </form>
      </Modal>

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
              : toast.type === 'error'
              ? 'bg-rose-50 text-rose-900 border-rose-300'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-700 ml-2"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
