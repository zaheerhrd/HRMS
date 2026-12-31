import React, { useState, useEffect, useRef } from 'react';
import {
  SlidersHorizontal,
  Plus,
  Search,
  CheckCircle2,
  DollarSign,
  AlertCircle,
  FileText,
  ArrowUpRight,
  ArrowDownRight,
  Tag,
  Info,
  Layers,
  Upload,
  Download,
  FileSpreadsheet,
  AlertTriangle,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import {
  PayrollAdjustment,
  PayrollPeriod,
  SalaryComponent,
  formatPayrollPeriodLabel,
  selectDefaultPayrollPeriod,
  sortPayrollPeriodsChronologically,
} from '../../types/payroll.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import {
  formatAdjustmentAmountDisplay,
  formatAdjustmentSummaryTotal,
} from '../../utils/payrollDisplayFormatters.ts';

export const PayrollAdjustmentsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany, companies } = useCompany();

  const [adjustments, setAdjustments] = useState<PayrollAdjustment[]>([]);
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [salaryComponentsList, setSalaryComponentsList] = useState<SalaryComponent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'EARNING' | 'DEDUCTION'>('ALL');
  const [periodFilter, setPeriodFilter] = useState<string>('ALL');
  const [adjustmentToDelete, setAdjustmentToDelete] = useState<PayrollAdjustment | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Single Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    employeeId: '',
    payrollPeriodId: '',
    adjustmentType: 'EARNING' as 'EARNING' | 'DEDUCTION',
    componentId: '',
    customComponentName: '',
    amount: '5000',
    reason: '',
  });

  // Bulk Upload State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadPeriodId, setUploadPeriodId] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadParsedRows, setUploadParsedRows] = useState<any[]>([]);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{
    success: boolean;
    importedCount?: number;
    failedCount?: number;
    errors?: string[];
    message?: string;
  } | null>(null);
  const [uploadCompanyId, setUploadCompanyId] = useState<string>('ALL');
  const [allOrgEmployees, setAllOrgEmployees] = useState<any[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [adjRes, periodRes, empRes, compRes, allEmpRes] = await Promise.all([
        authFetch(`/api/payroll/adjustments${compParam}`),
        authFetch(`/api/payroll/periods${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
        authFetch(`/api/payroll/components${compParam}`),
        authFetch('/api/employees?activeOnly=true'),
      ]);

      if (adjRes.ok) {
        const d = await adjRes.json();
        setAdjustments(Array.isArray(d) ? d : []);
      }
      if (allEmpRes.ok) {
        const ad = await allEmpRes.json();
        const rawAll = Array.isArray(ad) ? ad : ad.employees || [];
        setAllOrgEmployees(rawAll.filter((e: any) => !isEmployeeProfileLocked(e)));
      }
      if (periodRes.ok) {
        const pData = await periodRes.json();
        const pArr = sortPayrollPeriodsChronologically(Array.isArray(pData) ? pData : []);
        setPeriods(pArr);
        if (pArr.length > 0) {
          const exists =
            formData.payrollPeriodId &&
            pArr.some((p) => p.id === formData.payrollPeriodId);
          if (!exists) {
            const def = selectDefaultPayrollPeriod(pArr);
            if (def) {
              setFormData((prev) => ({ ...prev, payrollPeriodId: def.id }));
              setUploadPeriodId((curr) => (curr && pArr.some((p) => p.id === curr) ? curr : def.id));
            }
          }
        } else {
          setFormData((prev) => ({ ...prev, payrollPeriodId: '' }));
          setUploadPeriodId('');
        }
      }
      if (empRes.ok) {
        const d = await empRes.json();
        const rawList = Array.isArray(d) ? d : d.employees || [];
        setEmployeesList(rawList.filter((e: any) => !isEmployeeProfileLocked(e)));
      }
      if (compRes.ok) {
        const cData = await compRes.json();
        setSalaryComponentsList(Array.isArray(cData) ? cData : []);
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

  const safeAdjustments = Array.isArray(adjustments) ? adjustments : [];
  const safePeriods = Array.isArray(periods) ? periods : [];
  const safeEmployees = Array.isArray(employeesList) ? employeesList : [];

  // Only list employees who joined on or before the selected Target Period's end date
  const selectedTargetPeriod = safePeriods.find((p) => p.id === formData.payrollPeriodId);
  const eligibleEmployeesForPeriod = safeEmployees.filter((emp) => {
    if (!selectedTargetPeriod?.endDate || !emp.joiningDate) return true;
    return String(emp.joiningDate).substring(0, 10) <= String(selectedTargetPeriod.endDate).substring(0, 10);
  });

  // Filter salary components based on selected adjustment type
  const relevantComponents = salaryComponentsList.filter((c) => {
    if (formData.adjustmentType === 'EARNING') {
      return (
        c.componentType === 'EARNING' &&
        !['BASIC', 'GROSS'].includes((c.componentCode || '').toUpperCase())
      );
    } else {
      return (
        c.componentType === 'DEDUCTION' &&
        !['EOBI', 'PESSI'].includes((c.componentCode || '').toUpperCase())
      );
    }
  });

  const handleOpenModal = (presetType?: 'EARNING' | 'DEDUCTION') => {
    const adjType = presetType || 'EARNING';
    const firstPeriod = safePeriods.find((p) => p.id === formData.payrollPeriodId) || safePeriods[0];
    const firstEmp =
      safeEmployees.find((emp) => {
        if (!firstPeriod?.endDate || !emp.joiningDate) return true;
        return String(emp.joiningDate).substring(0, 10) <= String(firstPeriod.endDate).substring(0, 10);
      }) || safeEmployees[0];

    // Pick first matching component if available
    const matching = salaryComponentsList.filter((c) =>
      adjType === 'EARNING'
        ? c.componentType === 'EARNING' && !['BASIC', 'GROSS'].includes((c.componentCode || '').toUpperCase())
        : c.componentType === 'DEDUCTION' && !['EOBI', 'PESSI'].includes((c.componentCode || '').toUpperCase())
    );

    setFormError(null);
    setFormData({
      employeeId: firstEmp?.id || '',
      payrollPeriodId: firstPeriod?.id || '',
      adjustmentType: adjType,
      componentId: matching[0]?.id || '',
      customComponentName: '',
      amount: '5000',
      reason: '',
    });
    setIsModalOpen(true);
  };

  const handleTypeChange = (newType: 'EARNING' | 'DEDUCTION') => {
    const matching = salaryComponentsList.filter((c) =>
      newType === 'EARNING'
        ? c.componentType === 'EARNING' && !['BASIC', 'GROSS'].includes((c.componentCode || '').toUpperCase())
        : c.componentType === 'DEDUCTION' && !['EOBI', 'PESSI'].includes((c.componentCode || '').toUpperCase())
    );

    setFormData((prev) => ({
      ...prev,
      adjustmentType: newType,
      componentId: matching[0]?.id || '',
      customComponentName: '',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!selectedCompany) {
      setFormError('Please select a company first.');
      return;
    }

    const parsedAmount = Number(formData.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount === 0) {
      setFormError('Adjustment amount must be a non-zero number (e.g. 500 or -10).');
      return;
    }

    let finalComponentName = '';
    let finalComponentId = formData.componentId;

    if (formData.componentId === 'CUSTOM') {
      finalComponentId = '';
      finalComponentName = formData.customComponentName.trim();
      if (!finalComponentName) {
        setFormError('Please specify the exact custom component / deduction name.');
        return;
      }
    } else {
      const selectedComp = salaryComponentsList.find((c) => c.id === formData.componentId);
      finalComponentName = selectedComp?.componentName || '';
    }

    try {
      const res = await authFetch('/api/payroll/adjustments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: formData.employeeId,
          payrollPeriodId: formData.payrollPeriodId,
          companyId: selectedCompany.id,
          adjustmentType: formData.adjustmentType,
          componentId: finalComponentId || null,
          componentName: finalComponentName || null,
          amount: parsedAmount,
          reason: formData.reason,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setFormError(null);
        setActionBanner({
          type: 'success',
          message: `Saved ${finalComponentName || 'payroll'} adjustment (${parsedAmount > 0 ? `+${parsedAmount}` : parsedAmount} PKR). Recalculate any open draft batch to reflect this update.`,
        });
        fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        setFormError(err.error || 'Failed to save payroll adjustment');
      }
    } catch (err: any) {
      console.error(err);
      setFormError(err.message || 'An error occurred while saving the adjustment');
    }
  };

  const handleConfirmDeleteAdjustment = async () => {
    if (!adjustmentToDelete) return;
    const target = adjustmentToDelete;
    try {
      setDeletingId(target.id);
      setActionBanner(null);
      const res = await authFetch(`/api/payroll/adjustments/${target.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionBanner({
          type: 'error',
          message: data.error || 'Failed to remove payroll adjustment.',
        });
        setAdjustmentToDelete(null);
        return;
      }

      setAdjustments((prev) => prev.filter((a) => a.id !== target.id));
      setAdjustmentToDelete(null);
      setActionBanner({
        type: 'success',
        message: `Removed ${target.adjustmentNumber} (${target.componentName || target.reason} for ${target.employeeName}). Any unposted draft batch for ${target.periodName} has been marked for recalculation.`,
      });
      await fetchData();
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        message: err?.message || 'Error removing payroll adjustment.',
      });
      setAdjustmentToDelete(null);
    } finally {
      setDeletingId(null);
    }
  };

  // Template Download Handler
  const handleDownloadTemplate = (format: 'xlsx' | 'csv') => {
    // Generate realistic sample rows matching actual employee codes if available
    const sampleEmp1 = safeEmployees[0];
    const sampleEmp2 = safeEmployees[1] || safeEmployees[0];
    const sampleEmp3 = safeEmployees[2] || safeEmployees[0];

    const sampleData = [
      {
        'Employee Code': sampleEmp1?.employeeId || 'EMP-1001',
        'Employee Name (Reference Only)': sampleEmp1?.fullName || 'Muhammad Ali',
        'Adjustment Type (EARNING or DEDUCTION)': 'EARNING',
        'Category / Component Name': 'Sales Incentive',
        'Amount (PKR)': 15000,
        'Reason / Description': 'Q3 Sales target over-achievement incentive',
      },
      {
        'Employee Code': sampleEmp2?.employeeId || 'EMP-1002',
        'Employee Name (Reference Only)': sampleEmp2?.fullName || 'Fatima Noor',
        'Adjustment Type (EARNING or DEDUCTION)': 'DEDUCTION',
        'Category / Component Name': 'Disciplinary Fine',
        'Amount (PKR)': 3500,
        'Reason / Description': 'Safety compliance violation notice #SV-2026-44',
      },
      {
        'Employee Code': sampleEmp3?.employeeId || 'EMP-1003',
        'Employee Name (Reference Only)': sampleEmp3?.fullName || 'Tariq Mehmood',
        'Adjustment Type (EARNING or DEDUCTION)': 'EARNING',
        'Category / Component Name': 'Project Bonus',
        'Amount (PKR)': 25000,
        'Reason / Description': 'ERP system milestone rollout completion bonus',
      },
      {
        'Employee Code': sampleEmp1?.employeeId || 'EMP-1001',
        'Employee Name (Reference Only)': sampleEmp1?.fullName || 'Muhammad Ali',
        'Adjustment Type (EARNING or DEDUCTION)': 'DEDUCTION',
        'Category / Component Name': 'Canteen Deduction',
        'Amount (PKR)': 2200,
        'Reason / Description': 'Monthly executive mess lunch subscription',
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    ws['!cols'] = [
      { wch: 18 }, // Employee Code
      { wch: 32 }, // Employee Name
      { wch: 38 }, // Type
      { wch: 30 }, // Category
      { wch: 16 }, // Amount
      { wch: 48 }, // Reason
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PayrollAdjustments');

    if (format === 'xlsx') {
      XLSX.writeFile(wb, 'payroll_adjustments_template.xlsx');
    } else {
      XLSX.writeFile(wb, 'payroll_adjustments_template.csv', { bookType: 'csv' });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
  };

  const processFile = (file: File) => {
    setUploadFile(file);
    setUploadResult(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const buffer = event.target?.result as ArrayBuffer;
        const isCsv = file.name.toLowerCase().endsWith('.csv');
        const workbook = await XLSX.readWorkbook(buffer, { type: 'array', isCsv });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rawJson: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });

        if (!rawJson || rawJson.length === 0) {
          setUploadResult({ success: false, message: 'The uploaded spreadsheet is empty or has no data rows.' });
          setUploadParsedRows([]);
          return;
        }

        // Map and validate rows
        const parsed = rawJson.map((row, index) => {
          const keys = Object.keys(row);
          const findKey = (...terms: string[]) => {
            return keys.find((k) =>
              terms.some((t) =>
                k.toLowerCase().replace(/[^a-z0-9]/g, '').includes(t.toLowerCase().replace(/[^a-z0-9]/g, ''))
              )
            );
          };

          const empCodeKey = findKey('employeecode', 'empcode', 'employeeid', 'empid', 'staffcode') || keys[0];
          const typeKey = findKey('type', 'adjustmenttype', 'adjtype', 'earningdeduction');
          const compKey = findKey('category', 'componentname', 'component', 'allowancedeductionname', 'adjustmentname', 'itemname', 'title');
          const amountKey = findKey('amount', 'value', 'pkr', 'adjustamount');
          const reasonKey = findKey('reason', 'description', 'remarks', 'note', 'justification');

          const rawEmpCode = String(row[empCodeKey || ''] || '').trim();
          const rawType = String(row[typeKey || ''] || '').trim().toUpperCase();
          const rawComp = String(row[compKey || ''] || '').trim();
          const rawAmount = String(row[amountKey || ''] || '').replace(/[^0-9.-]/g, '').trim();
          const rawReason = String(row[reasonKey || ''] || '').trim();

          // Match employee in pool (multi-entity aware) by code, UUID, or full name
          const targetPool = allOrgEmployees.length > 0 ? allOrgEmployees : safeEmployees;
          const matchedEmp = targetPool.find(
            (emp) =>
              (emp.employeeId && emp.employeeId.trim().toLowerCase() === rawEmpCode.toLowerCase()) ||
              (emp.id && emp.id === rawEmpCode) ||
              (emp.fullName && emp.fullName.trim().toLowerCase() === rawEmpCode.toLowerCase())
          );

          // Normalize type: Allow various human formats
          let finalType: 'EARNING' | 'DEDUCTION' = 'EARNING';
          let isTypeValid = false;
          if (['EARNING', 'EARNINGS', 'ALLOWANCE', 'ALLOWANCES', 'INCENTIVE', 'BONUS', 'CREDIT', '+'].some((t) => rawType.includes(t))) {
            finalType = 'EARNING';
            isTypeValid = true;
          } else if (['DEDUCTION', 'DEDUCTIONS', 'FINE', 'PENALTY', 'RECOVERY', 'DEBIT', '-'].some((t) => rawType.includes(t))) {
            finalType = 'DEDUCTION';
            isTypeValid = true;
          }

          const parsedNum = parseFloat(rawAmount);
          const isAmountValid = !isNaN(parsedNum) && isFinite(parsedNum) && parsedNum !== 0;

          const errors: string[] = [];
          if (!rawEmpCode) errors.push('Missing employee code');
          else if (!matchedEmp) errors.push(`Employee code "${rawEmpCode}" not found`);

          if (!isTypeValid) errors.push('Invalid type (must be EARNING or DEDUCTION)');
          if (!isAmountValid) errors.push('Amount must be a non-zero number');
          if (!rawComp && !rawReason) errors.push('Category or reason required');

          return {
            rowNumber: index + 1,
            employeeCode: rawEmpCode,
            matchedEmployee: matchedEmp || null,
            employeeName: matchedEmp ? matchedEmp.fullName : (row['Employee Name (Reference Only)'] || rawEmpCode || '—'),
            departmentName: matchedEmp?.departmentName || matchedEmp?.department?.departmentName || '—',
            adjustmentType: finalType,
            componentName: rawComp || (finalType === 'EARNING' ? 'Special Allowance' : 'General Deduction'),
            amount: isAmountValid ? parsedNum : 0,
            amountStr: rawAmount,
            reason: rawReason || rawComp || 'Bulk uploaded adjustment',
            isValid: errors.length === 0,
            errors,
          };
        });

        setUploadParsedRows(parsed);
      } catch (err: any) {
        setUploadResult({ success: false, message: 'Failed to parse file: ' + err.message });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleBulkSubmit = async () => {
    if (!selectedCompany) return alert('Please select a company');
    if (!uploadPeriodId) return alert('Please select a payroll period');

    const validRows = uploadParsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      return alert('No valid adjustment records to import.');
    }

    try {
      setUploadLoading(true);
      setUploadResult(null);

      const payload = {
        companyId: uploadCompanyId === 'ALL' ? null : uploadCompanyId,
        payrollPeriodId: uploadPeriodId,
        adjustments: validRows.map((r) => ({
          employeeId: r.matchedEmployee?.id,
          employeeCode: r.employeeCode,
          adjustmentType: r.adjustmentType,
          componentName: r.componentName,
          amount: r.amount,
          reason: r.reason,
        })),
      };

      const res = await authFetch('/api/payroll/adjustments/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok) {
        setUploadResult({
          success: true,
          importedCount: data.importedCount,
          failedCount: data.failedCount,
          errors: data.errors,
          message: `Successfully imported ${data.importedCount} adjustment(s) into payroll!`,
        });
        fetchData();
        setUploadParsedRows([]);
        setUploadFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
      } else {
        setUploadResult({
          success: false,
          message: data.error || 'Failed to upload adjustments',
        });
      }
    } catch (err: any) {
      setUploadResult({
        success: false,
        message: err.message || 'An unexpected error occurred during upload',
      });
    } finally {
      setUploadLoading(false);
    }
  };

  // Metrics
  const periodFilteredAdjustments = safeAdjustments.filter(
    (a) => periodFilter === 'ALL' || a.payrollPeriodId === periodFilter
  );

  const filteredAdjustments = periodFilteredAdjustments.filter((a) => {
    const matchesSearch =
      (a.employeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.employeeCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.adjustmentNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.componentName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.reason || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = typeFilter === 'ALL' || a.adjustmentType === typeFilter;
    return matchesSearch && matchesType;
  });

  const totalEarnings = periodFilteredAdjustments
    .filter((a) => a.adjustmentType === 'EARNING')
    .reduce((acc, a) => acc + (Number(a.amount) || 0), 0);

  const totalDeductions = periodFilteredAdjustments
    .filter((a) => a.adjustmentType === 'DEDUCTION')
    .reduce((acc, a) => acc + (Number(a.amount) || 0), 0);

  const netImpact = totalEarnings - totalDeductions;

  const formatSignedAdjustmentDisplay = (adjType: 'EARNING' | 'DEDUCTION', rawAmount: number | string) =>
    formatAdjustmentAmountDisplay(adjType, rawAmount);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-indigo-600" />
            <span>Payroll Adjustments &amp; Variable Recoveries</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Record exact named allowances (incentives, commissions, bonuses) and deductions (fines, loss recoveries, mess deductions) with auditable approval tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setIsUploadModalOpen(true);
              setUploadResult(null);
              if (!uploadPeriodId && safePeriods.length > 0) {
                setUploadPeriodId(safePeriods[0].id);
              }
            }}
            className="flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-indigo-600" />
            <span>Upload Adjustments (Excel/CSV)</span>
          </button>
          <button
            onClick={() => handleOpenModal('DEDUCTION')}
            className="flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer"
          >
            <ArrowDownRight className="w-4 h-4 text-rose-600" />
            <span>Add Deduction / Fine (-)</span>
          </button>
          <button
            onClick={() => handleOpenModal('EARNING')}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Allowance / Incentive (+)</span>
          </button>
        </div>
      </div>

      {/* Action Status Banner */}
      {actionBanner && (
        <div
          className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 text-xs ${
            actionBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {actionBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{actionBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-slate-500 hover:text-slate-800 font-semibold px-2 py-0.5 rounded"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">Total Adjustments</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{periodFilteredAdjustments.length} Records</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {periodFilter === 'ALL' ? 'All cycle entries' : 'Selected cycle entries'}
          </div>
        </div>

        <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-emerald-800 font-semibold uppercase tracking-wider flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" />
            Total Allowances / Credits
          </div>
          <div className="text-xl font-mono font-bold text-emerald-700 mt-1">
            {formatAdjustmentSummaryTotal(totalEarnings)}
          </div>
          <div className="text-[11px] text-emerald-600 mt-0.5">Incentives, bonuses, commissions</div>
        </div>

        <div className="bg-rose-50/60 border border-rose-200 rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-rose-800 font-semibold uppercase tracking-wider flex items-center gap-1">
            <ArrowDownRight className="w-3.5 h-3.5" />
            Total Deductions / Debits
          </div>
          <div className={`text-xl font-mono font-bold mt-1 ${totalDeductions >= 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
            {formatAdjustmentSummaryTotal(totalDeductions)}
          </div>
          <div className="text-[11px] text-rose-600 mt-0.5">Fines, tax adjustments, recoveries</div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">Net Payout Impact</div>
          <div className={`text-xl font-mono font-bold mt-1 ${netImpact >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {formatAdjustmentSummaryTotal(netImpact)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Net addition to batch payroll</div>
        </div>
      </div>

      {/* Info Callout */}
      <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3.5 flex items-start gap-3 text-xs text-indigo-900">
        <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong className="font-semibold text-indigo-950">How to use Exact Allowances &amp; Deductions:</strong>
          <span className="ml-1">
            For <strong>monthly one-off items</strong> (e.g. Sales Incentive, Project Bonus, Damage Recovery, Disciplinary Fine), use the <strong>New Adjustment</strong> form below and pick the exact category. For <strong>permanent recurring components</strong> (e.g. monthly fixed allowance, recurring provident fund), configure them in the <strong>Components Master</strong> tab to attach to Salary Structures.
          </span>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by employee, code, reason, component..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50/50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <select
            aria-label="Filter by payroll period"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50/50 text-slate-700 font-medium focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Periods ({safeAdjustments.length})</option>
            {safePeriods.map((p) => (
              <option key={p.id} value={p.id}>
                {formatPayrollPeriodLabel(p)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 self-end lg:self-auto">
          <button
            onClick={() => setTypeFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              typeFilter === 'ALL'
                ? 'bg-slate-800 text-white shadow-2xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            }`}
          >
            All Types ({periodFilteredAdjustments.length})
          </button>
          <button
            onClick={() => setTypeFilter('EARNING')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 ${
              typeFilter === 'EARNING'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
            }`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            Allowances (+)
          </button>
          <button
            onClick={() => setTypeFilter('DEDUCTION')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 ${
              typeFilter === 'DEDUCTION'
                ? 'bg-rose-600 text-white shadow-2xs'
                : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200'
            }`}
          >
            <ArrowDownRight className="w-3.5 h-3.5" />
            Deductions (-)
          </button>
        </div>
      </div>

      {/* Adjustments Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100/80 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              <th className="py-2.5 px-3">Adjustment #</th>
              <th className="py-2.5 px-3">Employee</th>
              <th className="py-2.5 px-3">Period</th>
              <th className="py-2.5 px-3">Exact Component / Category</th>
              <th className="py-2.5 px-3 text-center">Type</th>
              <th className="py-2.5 px-3 text-right">Amount (PKR)</th>
              <th className="py-2.5 px-3">Reason / Audit Trail</th>
              <th className="py-2.5 px-3 text-center">Status</th>
              <th className="py-2.5 px-3 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAdjustments.map((adj) => {
              const isEarning = adj.adjustmentType === 'EARNING';
              const displayName = adj.componentName || (isEarning ? 'Allowance / Incentive' : 'Penalty / Recovery');
              const linkedPeriod = safePeriods.find((p) => p.id === adj.payrollPeriodId);
              const periodStatus = String(linkedPeriod?.status || '').toUpperCase();
              const isLockedPeriod = Boolean(
                linkedPeriod?.isLocked ||
                  periodStatus === 'FINALIZED' ||
                  periodStatus === 'PAID' ||
                  periodStatus === 'CLOSED'
              );

              return (
                <tr key={adj.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 px-3 font-mono font-medium text-slate-700">{adj.adjustmentNumber}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{adj.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{adj.employeeCode}</div>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-600">{adj.periodName}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                        isEarning
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                    >
                      <Tag className="w-3 h-3" />
                      {displayName}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded font-bold text-[10px] uppercase ${
                        isEarning ? 'bg-emerald-100/70 text-emerald-800' : 'bg-rose-100/70 text-rose-800'
                      }`}
                    >
                      {isEarning ? '+ Earning' : '- Deduction'}
                    </span>
                  </td>
                  <td className={`py-2.5 px-3 text-right font-mono font-bold text-xs ${formatSignedAdjustmentDisplay(adj.adjustmentType, adj.amount).colorClass}`}>
                    {formatSignedAdjustmentDisplay(adj.adjustmentType, adj.amount).text}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 max-w-xs truncate" title={adj.reason}>
                    {adj.reason}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      {formatStatusLabel(adj.status)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <button
                      type="button"
                      disabled={isLockedPeriod || deletingId === adj.id}
                      onClick={() => setAdjustmentToDelete(adj)}
                      aria-label={`Remove adjustment ${adj.adjustmentNumber}`}
                      title={
                        isLockedPeriod
                          ? 'Cannot remove adjustment from a finalized or locked period'
                          : 'Remove adjustment'
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </td>
                </tr>
              );
            })}
            {filteredAdjustments.length === 0 && (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-1">
                    <FileText className="w-6 h-6 text-slate-300" />
                    <span>No payroll adjustments found matching the selected filter.</span>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ========================================================================= */}
      {/* NEW ADJUSTMENT MODAL WITH EXACT DEDUCTION / ALLOWANCE NAMES */}
      {/* ========================================================================= */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="New Payroll Adjustment">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Select Employee *
              </label>
              <EmployeeSearchSelect
                employees={eligibleEmployeesForPeriod}
                value={formData.employeeId}
                onChange={(val) => setFormData({ ...formData, employeeId: val })}
                placeholder="Search employee by ID or name..."
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Target Period *
              </label>
              <select
                value={formData.payrollPeriodId}
                onChange={(e) => {
                  const nextPeriodId = e.target.value;
                  const nextPeriod = safePeriods.find((p) => p.id === nextPeriodId);
                  const currentEmp = safeEmployees.find((emp) => emp.id === formData.employeeId);
                  const stillEligible =
                    !currentEmp ||
                    !nextPeriod?.endDate ||
                    !currentEmp.joiningDate ||
                    String(currentEmp.joiningDate).substring(0, 10) <= String(nextPeriod.endDate).substring(0, 10);
                  setFormData({
                    ...formData,
                    payrollPeriodId: nextPeriodId,
                    employeeId: stillEligible ? formData.employeeId : '',
                  });
                }}
                required
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
              >
                {safePeriods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatPayrollPeriodLabel(p)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Adjustment Type *
              </label>
              <select
                value={formData.adjustmentType}
                onChange={(e) => handleTypeChange(e.target.value as 'EARNING' | 'DEDUCTION')}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white font-semibold focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
              >
                <option value="EARNING">Addition / Allowance / Incentive (+)</option>
                <option value="DEDUCTION">Deduction / Fine / Recovery (-)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Adjustment Amount (PKR) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={formData.amount}
                onChange={(e) => {
                  setFormData({ ...formData, amount: e.target.value });
                  if (formError) setFormError(null);
                }}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white font-mono font-semibold focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                placeholder="e.g. 5000 or -10"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Enter positive to add, or negative (e.g. -10) to reduce a system deduction.
              </p>
            </div>
          </div>

          {/* EXACT DEDUCTION / ALLOWANCE NAME SELECTION */}
          <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200 space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-800 uppercase flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-indigo-600" />
                  <span>
                    Exact {formData.adjustmentType === 'EARNING' ? 'Allowance / Incentive' : 'Deduction / Recovery'} Name *
                  </span>
                </label>
                <span className="text-[11px] text-slate-500">Pick from component catalog or enter custom</span>
              </div>

              <select
                value={formData.componentId}
                onChange={(e) => {
                  const val = e.target.value;
                  const selectedComp = salaryComponentsList.find((c) => c.id === val);
                  setFormData({
                    ...formData,
                    componentId: val,
                    customComponentName: '',
                    reason:
                      formData.reason ||
                      (selectedComp ? `${selectedComp.componentName} adjustment` : ''),
                  });
                }}
                className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white font-medium focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
              >
                <optgroup
                  label={
                    formData.adjustmentType === 'EARNING'
                      ? 'Configured Salary Allowances / Earnings'
                      : 'Configured Deductions / Recoveries'
                  }
                >
                  {relevantComponents.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.componentName}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Custom Specified Category">
                  <option value="CUSTOM">+ Specify Custom Name (Enter Below)</option>
                </optgroup>
              </select>
            </div>

            {/* Custom Component Name Input if user chose CUSTOM */}
            {formData.componentId === 'CUSTOM' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Custom {formData.adjustmentType === 'EARNING' ? 'Allowance' : 'Deduction'} Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.customComponentName}
                  onChange={(e) => setFormData({ ...formData, customComponentName: e.target.value })}
                  placeholder={
                    formData.adjustmentType === 'EARNING'
                      ? 'e.g. Sales Target Commission, Special Project Incentive, Travel Arrears'
                      : 'e.g. Broken Equipment Fine, Canteen Meal Deduction, Advance Salary Recovery'
                  }
                  className="w-full p-2.5 border border-indigo-300 rounded-lg text-sm bg-white font-medium focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
                <span className="text-[11px] text-indigo-700 mt-1 block">
                  This exact name will be saved in the catalog and will appear on the salary calculation page and salary slip.
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Auditable Reason / Details *
            </label>
            <input
              type="text"
              required
              value={formData.reason}
              onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
              placeholder={
                formData.adjustmentType === 'EARNING'
                  ? 'e.g. Q2 Sales target achievement approved by Head of Sales'
                  : 'e.g. Replacement fee for lost safety helmet & warehouse badge'
              }
              className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
            />
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              Provide justification or approval reference number for payroll compliance and audit logs.
            </span>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-5 py-2 text-white rounded-lg text-sm font-semibold shadow-xs transition-colors ${
                formData.adjustmentType === 'EARNING'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {formData.adjustmentType === 'EARNING' ? 'Save Allowance (+)' : 'Save Deduction (-)'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ========================================================================= */}
      {/* BULK UPLOAD ADJUSTMENTS MODAL (EXCEL / CSV) */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isUploadModalOpen}
        onClose={() => {
          setIsUploadModalOpen(false);
          setUploadResult(null);
        }}
        title="Upload Payroll Adjustments & Variable Items"
        subtitle="Bulk import allowances, sales incentives, project bonuses, damage recoveries, or fines via Excel (.xlsx) or CSV"
        maxWidth="4xl"
      >
        <div className="space-y-5">
          {/* Top Controls: Legal Entity, Payroll Period & Template Download */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Target Legal Entity
              </label>
              <select
                value={uploadCompanyId}
                onChange={(e) => setUploadCompanyId(e.target.value)}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-xs bg-white font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                <option value="ALL">🌐 Auto-Detect / All Entities</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    🏢 {c.companyName} ({c.companyCode})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Match employees across all entities or select specific entity.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Target Payroll Period *
              </label>
              <select
                value={uploadPeriodId}
                onChange={(e) => setUploadPeriodId(e.target.value)}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-xs bg-white font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                <option value="">-- Select Payroll Period --</option>
                {safePeriods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatPayrollPeriodLabel(p)}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                The imported allowances and deductions will be assigned directly to this period.
              </p>
            </div>

            <div className="flex flex-col justify-between">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Download Standard Template
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate('xlsx')}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate('csv')}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-indigo-600" />
                  <span>CSV (.csv)</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Template pre-populates company employee codes with sample allowances and deductions.
              </p>
            </div>
          </div>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx, .xls, .csv"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Drag & Drop File Upload Area */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const file = e.dataTransfer.files?.[0];
              if (file) processFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
              uploadFile
                ? 'border-indigo-400 bg-indigo-50/40'
                : 'border-slate-300 hover:border-indigo-400 bg-slate-50/50 hover:bg-indigo-50/20'
            }`}
          >
            {uploadFile ? (
              <div className="flex flex-col items-center justify-center gap-2">
                <div className="w-12 h-12 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 shadow-2xs">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800">{uploadFile.name}</p>
                  <p className="text-xs text-slate-500">
                    {(uploadFile.size / 1024).toFixed(1)} KB • {uploadParsedRows.length} rows detected
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs font-medium text-indigo-600 hover:text-indigo-800 underline">
                    Click to choose a different file
                  </span>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setUploadFile(null);
                      setUploadParsedRows([]);
                      setUploadResult(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-xs text-rose-600 hover:text-rose-800 font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2">
                <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Click to browse or drag and drop Excel (.xlsx) / CSV file
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Columns: Employee Code, Adjustment Type, Category / Component Name, Amount, Reason
                  </p>
                </div>
                <span className="inline-block px-3 py-1 bg-white border border-slate-200 text-slate-700 text-xs font-medium rounded-md shadow-2xs mt-1">
                  Browse File
                </span>
              </div>
            )}
          </div>

          {/* Feedback & Result Message */}
          {uploadResult && (
            <div
              className={`p-4 rounded-xl border flex items-start gap-3 text-xs ${
                uploadResult.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {uploadResult.success ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className="font-semibold">{uploadResult.message}</p>
                {uploadResult.errors && uploadResult.errors.length > 0 && (
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] text-rose-700">
                    {uploadResult.errors.slice(0, 5).map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                    {uploadResult.errors.length > 5 && (
                      <li>...and {uploadResult.errors.length - 5} more errors</li>
                    )}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Live Validation & Preview Grid */}
          {uploadParsedRows.length > 0 && (
            <div className="space-y-3">
              {/* Validation Summary Metrics */}
              {(() => {
                const validRows = uploadParsedRows.filter((r) => r.isValid);
                const invalidRows = uploadParsedRows.filter((r) => !r.isValid);
                const totalAdditions = validRows
                  .filter((r) => r.adjustmentType === 'EARNING')
                  .reduce((sum, r) => sum + r.amount, 0);
                const totalDeductions = validRows
                  .filter((r) => r.adjustmentType === 'DEDUCTION')
                  .reduce((sum, r) => sum + r.amount, 0);

                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="bg-slate-100/80 p-2.5 rounded-lg border border-slate-200">
                      <span className="text-slate-500 block text-[10px] uppercase font-bold">Total Rows</span>
                      <span className="text-base font-bold text-slate-800">{uploadParsedRows.length}</span>
                    </div>
                    <div className="bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                      <span className="text-emerald-800 block text-[10px] uppercase font-bold">Ready to Import</span>
                      <span className="text-base font-bold text-emerald-700">{validRows.length} Valid</span>
                    </div>
                    <div className={`p-2.5 rounded-lg border ${invalidRows.length > 0 ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                      <span className="block text-[10px] uppercase font-bold">Invalid / Ignored</span>
                      <span className="text-base font-bold">{invalidRows.length} Rows</span>
                    </div>
                    <div className="bg-indigo-50 p-2.5 rounded-lg border border-indigo-200">
                      <span className="text-indigo-800 block text-[10px] uppercase font-bold">Net Payout Impact</span>
                      <span className="text-sm font-bold font-mono text-indigo-900">
                        {totalAdditions >= totalDeductions ? '+' : '-'} Rs. {Math.abs(totalAdditions - totalDeductions).toLocaleString()}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Scrollable Preview Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-100 z-10 border-b border-slate-200 text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                    <tr>
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Employee</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Category / Component</th>
                      <th className="py-2 px-3 text-right">Amount (PKR)</th>
                      <th className="py-2 px-3">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {uploadParsedRows.map((row) => {
                      const isEarning = row.adjustmentType === 'EARNING';
                      return (
                        <tr
                          key={row.rowNumber}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            !row.isValid ? 'bg-rose-50/40' : ''
                          }`}
                        >
                          <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">{row.rowNumber}</td>
                          <td className="py-2 px-3">
                            {row.isValid ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                Valid
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-md"
                                title={row.errors.join('; ')}
                              >
                                <AlertTriangle className="w-3 h-3 text-rose-600" />
                                {row.errors[0]}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900">{row.employeeName}</div>
                            <div className="text-[10px] font-mono text-slate-400">{row.employeeCode}</div>
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                                isEarning ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {isEarning ? '+ EARNING' : '- DEDUCTION'}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-700">{row.componentName}</td>
                          <td className={`py-2 px-3 text-right font-mono font-bold ${formatSignedAdjustmentDisplay(row.adjustmentType, row.amount || 0).colorClass}`}>
                            {formatSignedAdjustmentDisplay(row.adjustmentType, row.amount || 0).text}
                          </td>
                          <td className="py-2 px-3 text-slate-500 max-w-xs truncate" title={row.reason}>
                            {row.reason}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Modal Footer Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsUploadModalOpen(false);
                setUploadResult(null);
                setUploadParsedRows([]);
                setUploadFile(null);
              }}
              className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={
                  uploadLoading ||
                  !uploadPeriodId ||
                  uploadParsedRows.filter((r) => r.isValid).length === 0
                }
                onClick={handleBulkSubmit}
                className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                {uploadLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Importing Adjustments...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      Import{' '}
                      {uploadParsedRows.filter((r) => r.isValid).length > 0
                        ? `${uploadParsedRows.filter((r) => r.isValid).length} Valid Adjustments`
                        : 'Adjustments'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* CONFIRM REMOVAL MODAL */}
      {/* ========================================================================= */}
      <Modal
        isOpen={Boolean(adjustmentToDelete)}
        onClose={() => {
          if (!deletingId) setAdjustmentToDelete(null);
        }}
        title="Remove Payroll Adjustment"
        subtitle="This action permanently deletes the adjustment entry and marks unposted draft payrolls for recalculation."
      >
        {adjustmentToDelete && (
          <div className="space-y-4">
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 text-xs space-y-1.5 text-slate-700">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Adjustment #:</span>
                <span className="font-mono font-semibold text-slate-900">{adjustmentToDelete.adjustmentNumber}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Employee:</span>
                <span className="font-semibold text-slate-900">
                  {adjustmentToDelete.employeeName} ({adjustmentToDelete.employeeCode})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Period:</span>
                <span className="font-medium text-slate-900">{adjustmentToDelete.periodName}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Category / Component:</span>
                <span className="font-semibold text-slate-900">
                  {adjustmentToDelete.componentName || adjustmentToDelete.componentCode || 'Manual Adjustment'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Amount:</span>
                <span className={`font-mono font-bold ${formatSignedAdjustmentDisplay(adjustmentToDelete.adjustmentType, adjustmentToDelete.amount || 0).colorClass}`}>
                  {formatSignedAdjustmentDisplay(adjustmentToDelete.adjustmentType, adjustmentToDelete.amount || 0).text}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Reason:</span>
                <span className="text-right font-medium text-slate-800">{adjustmentToDelete.reason}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => setAdjustmentToDelete(null)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={handleConfirmDeleteAdjustment}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingId ? 'Removing...' : 'Confirm Remove'}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
