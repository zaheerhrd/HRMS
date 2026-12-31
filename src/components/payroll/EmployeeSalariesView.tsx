import React, { useState, useEffect } from 'react';
import { Plus, Search, Users, DollarSign, Calendar, ArrowUpRight, Eye, Pencil, Trash2, Layers, CheckCircle2, Repeat, Zap, Clock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { EmployeeCompensationRecord, PayrollSettingsData, SalaryStructure, SalaryComponent } from '../../types/payroll.ts';
import { formatComponentTypeLabel } from '../../utils/uiLabels.ts';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import {
  AssignedComponentRow,
  buildStructureBreakdown,
  computePackageBreakdown,
  hydrateCompensationModalState,
  recalculateOnBasicChange,
  recalculateOnGrossChange,
  recalculateOnRowAmountChange,
} from '../../utils/salaryBreakdownHelper.ts';

export const EmployeeSalariesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [salaries, setSalaries] = useState<EmployeeCompensationRecord[]>([]);
  const [structures, setStructures] = useState<SalaryStructure[]>([]);
  const [availableComponents, setAvailableComponents] = useState<SalaryComponent[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [payrollSettings, setPayrollSettings] = useState<PayrollSettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showInactiveHistory, setShowInactiveHistory] = useState(false);

  // Selected for detail view
  const [selectedRecord, setSelectedRecord] = useState<EmployeeCompensationRecord | null>(null);

  // New Compensation Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [selectedComponentToAdd, setSelectedComponentToAdd] = useState<string>('');

  const [formData, setFormData] = useState({
    employeeId: '',
    salaryStructureId: '',
    basicSalary: '',
    grossSalary: '',
    paymentMethod: 'ONLINE_TRANSFER' as 'ONLINE_TRANSFER' | 'CASH' | 'CROSS_CHEQUE' | 'SPLIT',
    cashSalaryAllocation: '0',
    taxExemptCashAllocation: '0',
    isTaxExemptionApproved: false,
    taxExemptionApprovalRef: '',
    taxExemptionLegalBasis: '',
    isOvertimeEligible: false,
    effectiveFrom: new Date().toISOString().split('T')[0],
    remarks: '',
  });

  const [assignedComponents, setAssignedComponents] = useState<AssignedComponentRow[]>([]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const compQuery = showInactiveHistory
        ? compParam
          ? `${compParam}&includeInactive=true`
          : '?includeInactive=true'
        : compParam;
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [compRes, structRes, empRes, componentsRes, settingsRes] = await Promise.all([
        authFetch(`/api/payroll/compensation${compQuery}`),
        authFetch(`/api/payroll/structures${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
        authFetch(`/api/payroll/components${compParam}`),
        selectedCompany ? authFetch(`/api/payroll/settings?companyId=${selectedCompany.id}`) : Promise.resolve(null),
      ]);

      if (compRes.ok) {
        const cData = await compRes.json();
        setSalaries(Array.isArray(cData) ? cData : []);
      }
      if (structRes.ok) {
        const sData = await structRes.json();
        setStructures(Array.isArray(sData) ? sData : []);
      }
      if (empRes.ok) {
        const eData = await empRes.json();
        const rawList = Array.isArray(eData) ? eData : eData.employees || [];
        setEmployeesList(rawList.filter((e: any) => !isEmployeeProfileLocked(e)));
      }
      if (componentsRes.ok) {
        const compsData = await componentsRes.json();
        if (Array.isArray(compsData)) setAvailableComponents(compsData);
      }
      if (settingsRes && settingsRes.ok) {
        setPayrollSettings(await settingsRes.json());
      } else if (!selectedCompany) {
        setPayrollSettings(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany, showInactiveHistory]);

  const selectedStructure = structures.find((s) => s.id === formData.salaryStructureId);

  const handleStructureChange = (structureId: string) => {
    if (!structureId) {
      setFormData((prev) => ({ ...prev, salaryStructureId: '' }));
      return;
    }
    const struct = structures.find((s) => s.id === structureId);
    if (!struct || !struct.components || struct.components.length === 0) {
      setFormData((prev) => ({ ...prev, salaryStructureId: structureId }));
      return;
    }

    const result = buildStructureBreakdown({
      structure: struct,
      grossSalaryStr: formData.grossSalary,
      basicSalaryStr: formData.basicSalary,
    });

    setFormData((prev) => ({
      ...prev,
      salaryStructureId: structureId,
      grossSalary: result.grossSalary,
      basicSalary: result.basicSalary,
    }));
    setAssignedComponents(result.rows);
  };

  const handleGrossChange = (valStr: string) => {
    const result = recalculateOnGrossChange({
      newGrossStr: valStr,
      currentBasicStr: formData.basicSalary,
      structure: selectedStructure,
      rows: assignedComponents,
    });

    setFormData((prev) => ({
      ...prev,
      grossSalary: result.grossSalary,
      basicSalary: result.basicSalary,
    }));
    setAssignedComponents(result.rows);
  };

  const handleBasicChange = (valStr: string) => {
    const result = recalculateOnBasicChange({
      newBasicStr: valStr,
      currentGrossStr: formData.grossSalary,
      rows: assignedComponents,
    });

    setFormData((prev) => ({
      ...prev,
      grossSalary: result.grossSalary,
      basicSalary: result.basicSalary,
    }));
    setAssignedComponents(result.rows);
  };

  const handleAddCustomComponent = () => {
    if (!selectedComponentToAdd) return;
    const comp = availableComponents.find((c) => c.id === selectedComponentToAdd);
    if (!comp) return;

    if (assignedComponents.some((r) => r.componentId === comp.id)) {
      alert(`Component "${comp.componentName}" is already in the list.`);
      return;
    }

    const gross = Number(formData.grossSalary) || 0;
    const basic = Number(formData.basicSalary) || 0;
    let initialAmt = 0;
    if (comp.calculationMethod === 'PERCENTAGE') {
      const pct = Number(comp.defaultPercentage) || 0;
      const base = comp.percentageBasedOn === 'GROSS' ? gross : basic;
      initialAmt = Math.round(((base * pct) / 100) * 100) / 100;
    } else {
      initialAmt = Number(comp.defaultAmount) || 0;
    }

    const nextRows: AssignedComponentRow[] = [
      ...assignedComponents,
      {
        componentId: comp.id,
        componentName: comp.componentName,
        componentCode: comp.componentCode,
        componentType: comp.componentType,
        isRecurring: comp.isRecurring !== false,
        isTaxable: comp.isTaxable !== false,
        inGrossSalary: comp.inGrossSalary !== false,
        isProratable: comp.isProratable !== false,
        isProratableCustomized: false,
        calculationType: comp.calculationMethod === 'PERCENTAGE'
          ? (comp.percentageBasedOn === 'GROSS' ? 'PERCENTAGE_OF_GROSS' : 'PERCENTAGE_OF_BASIC')
          : 'FIXED',
        defaultValue: Number(comp.defaultPercentage || comp.defaultAmount || 0),
        amount: initialAmt,
      },
    ];
    setAssignedComponents(nextRows);
    if (comp.componentType === 'EARNING' && comp.inGrossSalary !== false) {
      const { packageTotal: nextGross } = computePackageBreakdown(nextRows, basic);
      setFormData((prev) => ({ ...prev, grossSalary: String(nextGross) }));
    }
    setSelectedComponentToAdd('');
  };

  const handleRemoveComponentRow = (index: number) => {
    const next = [...assignedComponents];
    const [removed] = next.splice(index, 1);
    setAssignedComponents(next);
    const removedBasic = removed?.componentCode === 'BASIC';
    const currentBasic = removedBasic ? 0 : (Number(formData.basicSalary) || 0);
    if (removedBasic || (removed && removed.componentType === 'EARNING' && removed.inGrossSalary !== false)) {
      const { packageTotal: nextGross } = computePackageBreakdown(next, currentBasic);
      setFormData((prev) => ({
        ...prev,
        ...(removedBasic ? { basicSalary: '0' } : {}),
        grossSalary: String(nextGross),
      }));
    }
  };

  const handleComponentAmountChange = (index: number, newAmt: string) => {
    const result = recalculateOnRowAmountChange({
      index,
      newAmountStr: newAmt,
      currentBasicStr: formData.basicSalary,
      currentGrossStr: formData.grossSalary,
      rows: assignedComponents,
    });
    setAssignedComponents(result.rows);
    setFormData((prev) => ({
      ...prev,
      basicSalary: result.basicSalary,
      grossSalary: result.grossSalary,
    }));
  };

  const handleToggleComponentProratable = (index: number) => {
    setAssignedComponents((prev) =>
      prev.map((row, idx) =>
        idx === index
          ? { ...row, isProratable: !row.isProratable, isProratableCustomized: true }
          : row
      )
    );
  };

  const handleOpenAssignModal = () => {
    setEditingCompId(null);
    const initialStructObj = structures[0];
    const initialStruct = initialStructObj?.id || '';
    const firstEmp = safeEmployees[0];
    const initialPayMethod = (firstEmp?.salaryPaymentMethod as any) || 'ONLINE_TRANSFER';

    if (initialStructObj && initialStructObj.components && initialStructObj.components.length > 0) {
      const initResult = buildStructureBreakdown({
        structure: initialStructObj,
        grossSalaryStr: '',
        basicSalaryStr: '',
      });
      setFormData({
        employeeId: firstEmp?.id || '',
        salaryStructureId: initialStruct,
        basicSalary: initResult.basicSalary,
        grossSalary: initResult.grossSalary,
        paymentMethod: initialPayMethod,
        cashSalaryAllocation: '0',
        taxExemptCashAllocation: '0',
        isTaxExemptionApproved: false,
        taxExemptionApprovalRef: '',
        taxExemptionLegalBasis: '',
        isOvertimeEligible: false,
        effectiveFrom: new Date().toISOString().split('T')[0],
        remarks: '',
      });
      setAssignedComponents(initResult.rows);
    } else {
      setFormData({
        employeeId: firstEmp?.id || '',
        salaryStructureId: initialStruct,
        basicSalary: '',
        grossSalary: '',
        paymentMethod: initialPayMethod,
        cashSalaryAllocation: '0',
        taxExemptCashAllocation: '0',
        isTaxExemptionApproved: false,
        taxExemptionApprovalRef: '',
        taxExemptionLegalBasis: '',
        isOvertimeEligible: false,
        effectiveFrom: new Date().toISOString().split('T')[0],
        remarks: '',
      });
      setAssignedComponents([]);
    }
    setIsModalOpen(true);
  };

  const handleOpenEditCompensation = (record: EmployeeCompensationRecord) => {
    setEditingCompId(record.id);
    const resolvedPayMethod: 'ONLINE_TRANSFER' | 'CASH' | 'CROSS_CHEQUE' | 'SPLIT' =
      record.paymentMethod === 'CASH'
        ? 'CASH'
        : record.paymentMethod === 'CROSS_CHEQUE'
        ? 'CROSS_CHEQUE'
        : Number(record.cashSalaryAllocation || 0) > 0 || record.paymentMethod === 'SPLIT'
        ? 'SPLIT'
        : 'ONLINE_TRANSFER';

    const matchedStructure = structures.find((s) => s.id === record.salaryStructureId);

    if (record.components && record.components.length > 0) {
      const hydrated = hydrateCompensationModalState({
        recordedGrossSalary: record.grossSalary,
        recordedBasicSalary: record.basicSalary,
        recordComponents: record.components,
        structure: matchedStructure,
      });

      setFormData({
        employeeId: record.employeeId,
        salaryStructureId: record.salaryStructureId || '',
        basicSalary: hydrated.basicSalary,
        grossSalary: hydrated.grossSalary,
        paymentMethod: resolvedPayMethod,
        cashSalaryAllocation: record.cashSalaryAllocation || '0',
        taxExemptCashAllocation: record.taxExemptCashAllocation || '0',
        isTaxExemptionApproved: Boolean(record.isTaxExemptionApproved),
        taxExemptionApprovalRef: record.taxExemptionApprovalRef || '',
        taxExemptionLegalBasis: record.taxExemptionLegalBasis || '',
        isOvertimeEligible: Boolean(record.isOvertimeEligible),
        effectiveFrom: new Date().toISOString().split('T')[0],
        remarks: record.remarks || '',
      });
      setAssignedComponents(hydrated.rows);
    } else if (matchedStructure && matchedStructure.components && matchedStructure.components.length > 0) {
      const built = buildStructureBreakdown({
        structure: matchedStructure,
        grossSalaryStr: String(record.grossSalary || ''),
        basicSalaryStr: String(record.basicSalary || ''),
      });
      setFormData({
        employeeId: record.employeeId,
        salaryStructureId: record.salaryStructureId || '',
        basicSalary: built.basicSalary,
        grossSalary: built.grossSalary,
        paymentMethod: resolvedPayMethod,
        cashSalaryAllocation: record.cashSalaryAllocation || '0',
        taxExemptCashAllocation: record.taxExemptCashAllocation || '0',
        isTaxExemptionApproved: Boolean(record.isTaxExemptionApproved),
        taxExemptionApprovalRef: record.taxExemptionApprovalRef || '',
        taxExemptionLegalBasis: record.taxExemptionLegalBasis || '',
        isOvertimeEligible: Boolean(record.isOvertimeEligible),
        effectiveFrom: new Date().toISOString().split('T')[0],
        remarks: record.remarks || '',
      });
      setAssignedComponents(built.rows);
    } else {
      setFormData({
        employeeId: record.employeeId,
        salaryStructureId: record.salaryStructureId || '',
        basicSalary: record.basicSalary || '',
        grossSalary: record.grossSalary || '',
        paymentMethod: resolvedPayMethod,
        cashSalaryAllocation: record.cashSalaryAllocation || '0',
        taxExemptCashAllocation: record.taxExemptCashAllocation || '0',
        isTaxExemptionApproved: Boolean(record.isTaxExemptionApproved),
        taxExemptionApprovalRef: record.taxExemptionApprovalRef || '',
        taxExemptionLegalBasis: record.taxExemptionLegalBasis || '',
        isOvertimeEligible: Boolean(record.isOvertimeEligible),
        effectiveFrom: new Date().toISOString().split('T')[0],
        remarks: record.remarks || '',
      });
      setAssignedComponents([]);
    }

    setIsModalOpen(true);
  };

  const handleCreateCompensation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return alert('Select a company');
    try {
      const res = await authFetch('/api/payroll/compensation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          companyId: selectedCompany.id,
          components: assignedComponents.map((c) => ({
            componentId: c.componentId,
            amount: Number(c.amount) || 0,
            isProratable: c.isProratableCustomized ? c.isProratable : null,
          })),
        }),
      });
      if (res.ok) {
        setIsModalOpen(false);
        setEditingCompId(null);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to set salary');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const safeSalaries = Array.isArray(salaries) ? salaries : [];
  const safeEmployees = Array.isArray(employeesList) ? employeesList : [];
  const isCashTaxExemptPolicyActive = payrollSettings?.exemptCashSalaryFromIncomeTax !== false;

  const filtered = safeSalaries.filter(
    (s) =>
      (s.employeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.employeeCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.departmentName && s.departmentName.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const {
    basic: enteredBasic,
    totalAllowances,
    packageTotal,
  } = computePackageBreakdown(assignedComponents, Number(formData.basicSalary) || 0);
  const enteredGross = Number(formData.grossSalary) || 0;
  const varianceVsGross = Math.round((enteredGross - packageTotal) * 100) / 100;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            <span>Employee Salaries (Compensation Master)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Current contracted salary records linked to Employee Master with full allowance breakdown (HRA, Utility, Special Allowance) and historical effective dating.
          </p>
        </div>

        <button
          onClick={handleOpenAssignModal}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Assign New Salary</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by employee ID, name, department..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showInactiveHistory}
              onChange={(e) => setShowInactiveHistory(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Show Inactive (History)</span>
          </label>
          <div className="text-xs text-slate-500 font-medium">
            {showInactiveHistory ? 'Records (incl. Inactive):' : 'Active Compensation Records:'}{' '}
            <span className="font-bold text-slate-900">{filtered.length}</span>
          </div>
        </div>
      </div>

      {/* Salaries Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase tracking-wider font-semibold border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Department & Title</th>
                <th className="px-4 py-3">Basic Salary</th>
                <th className="px-4 py-3">Contract Gross</th>
                <th className="px-4 py-3">Cash Salary Allocation</th>
                <th className="px-4 py-3">Disbursement Mode</th>
                <th className="px-4 py-3">Tax-Exempt Cash Basis</th>
                <th className="px-4 py-3">Overtime Entitled</th>
                <th className="px-4 py-3">Effective Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-slate-400">
                    Loading compensation records...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-slate-400">
                    No compensation records found.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const cashAlloc = Number(s.cashSalaryAllocation || 0);
                  const taxExempt = Number(s.taxExemptCashAllocation || 0);
                  const isExemptApproved = Boolean(s.isTaxExemptionApproved);
                  const isSplit = cashAlloc > 0 && cashAlloc < Number(s.grossSalary || 0);

                  const isInactiveEmp = isEmployeeProfileLocked({
                    status: (s as any).employeeStatus,
                    employmentStatus: (s as any).employmentStatus,
                  });

                  return (
                    <tr key={s.id} className={`transition-colors ${isInactiveEmp ? 'bg-slate-50/70 opacity-80' : 'hover:bg-slate-50/80'}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">{s.employeeName}</span>
                          {isInactiveEmp && (
                            <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-slate-200 text-slate-700 border border-slate-300">
                              Inactive
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">{s.employeeCode}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800">{s.departmentName}</div>
                        <div className="text-[11px] text-slate-400">{s.designationTitle}</div>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        Rs. {Math.round(Number(s.basicSalary)).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-indigo-700">
                        Rs. {Math.round(Number(s.grossSalary)).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {s.paymentMethod === 'CASH' ? (
                          <div>
                            <span className="font-bold text-amber-700">
                              {cashAlloc > 0 ? `Rs. ${Math.round(cashAlloc).toLocaleString()}` : '100% Net Pay'}
                            </span>
                            <span className="block text-[10px] text-slate-400">Cash Register</span>
                          </div>
                        ) : s.paymentMethod === 'CROSS_CHEQUE' ? (
                          <span className="text-slate-500">Cross Cheque</span>
                        ) : cashAlloc > 0 ? (
                          <div>
                            <span className="font-bold text-amber-700">
                              Rs. {Math.round(cashAlloc).toLocaleString()}
                            </span>
                            <span className="block text-[10px] text-slate-400">Allocated in Cash</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono">Rs. 0 (100% Bank)</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {s.paymentMethod === 'CROSS_CHEQUE' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            CROSS CHEQUE
                          </span>
                        ) : s.paymentMethod === 'CASH' || (!isSplit && cashAlloc > 0) ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            100% CASH
                          </span>
                        ) : isSplit || cashAlloc > 0 ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            SPLIT (Cash + Bank)
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            ONLINE BANK TRANSFER
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {s.paymentMethod === 'CASH' && isCashTaxExemptPolicyActive ? (
                          <div>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Exempt (Cash Policy)
                            </span>
                            <span className="block text-[10px] text-emerald-600 font-semibold mt-0.5">
                              ✓ 0 Income Tax in Payroll
                            </span>
                          </div>
                        ) : taxExempt > 0 ? (
                          <div>
                            <span className="font-mono font-bold text-emerald-700">
                              Rs. {Math.round(taxExempt).toLocaleString()}
                            </span>
                            {isExemptApproved ? (
                              <span className="block text-[10px] text-emerald-600 font-semibold">
                                ✓ Authorized ({s.taxExemptionApprovalRef || 'Approved'})
                              </span>
                            ) : (
                              <span className="block text-[10px] text-rose-600 font-semibold">
                                ⚠ Pending Approval
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">— Fully Taxable —</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {s.isOvertimeEligible ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ✓ Entitled
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                            Not Entitled
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 font-mono">{s.effectiveFrom}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isInactiveEmp && (
                            <button
                              onClick={() => handleOpenEditCompensation(s)}
                              className="px-2.5 py-1 text-xs text-slate-700 hover:text-indigo-700 font-semibold bg-slate-100 hover:bg-indigo-50 rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer border border-slate-200"
                              title="Edit / Adjust Salary Components"
                            >
                              <Pencil className="w-3.5 h-3.5 text-slate-500" />
                              <span>Edit Salary</span>
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedRecord(s)}
                            className="px-2.5 py-1 text-xs text-indigo-600 hover:text-indigo-800 font-semibold bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer"
                            title="View Itemized Breakdown"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Breakdown</span>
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

      {/* Detail Breakdown Modal */}
      {selectedRecord && (
        <Modal
          isOpen={Boolean(selectedRecord)}
          onClose={() => setSelectedRecord(null)}
          title={`Compensation Breakdown — ${selectedRecord.employeeName} (${selectedRecord.employeeCode})`}
          maxWidth="xl"
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold">Basic Salary</span>
                <p className="font-mono font-bold text-slate-900 text-sm">
                  Rs. {Number(selectedRecord.basicSalary).toLocaleString()}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold">Contract Gross</span>
                <p className="font-mono font-bold text-indigo-700 text-sm">
                  Rs. {Number(selectedRecord.grossSalary).toLocaleString()}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold">Cash Salary Allocation</span>
                <p className="font-mono font-bold text-amber-700 text-sm">
                  {selectedRecord.paymentMethod === 'CASH' && Number(selectedRecord.cashSalaryAllocation || 0) === 0
                    ? '100% of Net Pay'
                    : `Rs. ${Number(selectedRecord.cashSalaryAllocation || 0).toLocaleString()}`}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold">Disbursement Method</span>
                <p className="font-bold text-slate-900 text-sm">
                  {selectedRecord.paymentMethod === 'CROSS_CHEQUE'
                    ? 'Cross Cheque'
                    : selectedRecord.paymentMethod === 'CASH'
                    ? 'Cash'
                    : Number(selectedRecord.cashSalaryAllocation || 0) > 0
                    ? 'Split (Cash + Bank)'
                    : 'Bank Transfer'}
                </p>
              </div>
            </div>

            {/* Tax Exemption Card */}
            <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-emerald-700" />
                  Tax-Exempt Cash Salary Basis Configuration
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    selectedRecord.paymentMethod === 'CASH' && isCashTaxExemptPolicyActive
                      ? 'bg-emerald-100 text-emerald-800'
                      : selectedRecord.isTaxExemptionApproved
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {selectedRecord.paymentMethod === 'CASH' && isCashTaxExemptPolicyActive
                    ? 'EXEMPT BY PAYROLL POLICY'
                    : selectedRecord.isTaxExemptionApproved
                    ? 'APPROVED EXEMPTION'
                    : 'NOT AUTHORIZED'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-semibold">
                    Approved Exempt Amount
                  </span>
                  <strong className="text-emerald-900 font-mono text-sm">
                    {selectedRecord.paymentMethod === 'CASH' && isCashTaxExemptPolicyActive
                      ? '100% (Cash Policy Rule)'
                      : `Rs. ${Number(selectedRecord.taxExemptCashAllocation || 0).toLocaleString()}`}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-semibold">
                    Approval Reference #
                  </span>
                  <span className="text-slate-800 font-mono font-medium">
                    {selectedRecord.paymentMethod === 'CASH' && isCashTaxExemptPolicyActive
                      ? 'Payroll Settings Policy'
                      : selectedRecord.taxExemptionApprovalRef || 'None specified'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-semibold">
                    Legal / Statutory Basis
                  </span>
                  <span className="text-slate-800 font-medium">
                    {selectedRecord.paymentMethod === 'CASH' && isCashTaxExemptPolicyActive
                      ? 'Cash payment method excluded from Income Tax'
                      : selectedRecord.taxExemptionLegalBasis || 'Standard statutory taxable rules apply'}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-emerald-800 pt-1">
                {selectedRecord.paymentMethod === 'CASH' && isCashTaxExemptPolicyActive
                  ? 'Note: Income Tax is not calculated or deducted because Payment Method is Cash and the Payroll Settings Cash exemption rule is active.'
                  : 'Note: Taxable Salary Basis = Applicable Taxable Salary − Approved Tax-Exempt Cash Amount.'}
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-700 mb-2">Itemized Allowances & Earnings</h4>
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-700 uppercase">
                    <tr>
                      <th className="px-3 py-2">Component</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    <tr className="bg-indigo-50/20 font-bold">
                      <td className="px-3 py-2 text-slate-900">Basic Pay Component</td>
                      <td className="px-3 py-2 text-indigo-700">Base</td>
                      <td className="px-3 py-2 font-mono text-right text-slate-900">
                        Rs. {Number(selectedRecord.basicSalary).toLocaleString()}
                      </td>
                    </tr>
                    {selectedRecord.components && selectedRecord.components.length > 0 ? (
                      selectedRecord.components.map((c) => {
                        const rowProratable =
                          c.link.isProratable !== null && c.link.isProratable !== undefined
                            ? Boolean(c.link.isProratable)
                            : c.component.isProratable !== false;
                        return (
                          <tr key={c.link.id}>
                            <td className="px-3 py-2 font-semibold text-slate-800">
                              <span>{c.component.componentName}</span>
                              {c.component.componentCode !== 'BASIC' && c.component.componentType === 'EARNING' && (
                                <span
                                  className={`ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                    rowProratable
                                      ? 'bg-slate-100 text-slate-600'
                                      : 'bg-teal-50 text-teal-800 border border-teal-200'
                                  }`}
                                >
                                  {rowProratable ? 'Working-Days Linked' : 'Fixed (Full Pay)'}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-emerald-700">{formatComponentTypeLabel(c.component.componentType)}</td>
                            <td className="px-3 py-2 font-mono text-right text-slate-900">
                              Rs. {Number(c.link.amount).toLocaleString()}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={3} className="px-3 py-4 text-center text-slate-400">
                          Allowances assigned through standard structure ratio.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800">
              <span className="font-bold">Historical Integrity Guarantee:</span> Modifying or adjusting salary generates
              a new effective-dated record. Past pay slips, finalized payroll, and ledger audits remain immutable.
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal to Assign/Update Compensation */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingCompId(null);
        }}
        title={editingCompId ? 'Edit / Adjust Employee Salary & Component Breakdown' : 'Assign Employee Salary & Allowances Package'}
        maxWidth="3xl"
      >
        <form onSubmit={handleCreateCompensation} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Select Employee *</label>
              <EmployeeSearchSelect
                employees={safeEmployees}
                value={formData.employeeId}
                onChange={(val) => setFormData({ ...formData, employeeId: val })}
                disabled={Boolean(editingCompId)}
                placeholder="Search employee by ID or name..."
                size="sm"
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Salary Structure Template *</label>
              <select
                value={formData.salaryStructureId}
                onChange={(e) => handleStructureChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
              >
                <option value="">Custom Package / Direct</option>
                {structures.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.structureName} ({s.components?.length || 0} components)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Gross Salary (PKR) *</label>
              <input
                type="number"
                required
                step="0.01"
                placeholder="e.g. 200000"
                value={formData.grossSalary}
                onChange={(e) => handleGrossChange(e.target.value)}
                onWheel={(e) => e.currentTarget.blur()}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono text-xs focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Contracted gross remuneration (drives structure percentages & allowances).</span>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Basic Salary (PKR) *</label>
              <input
                type="number"
                required
                step="0.01"
                placeholder="e.g. 120000"
                value={formData.basicSalary}
                onChange={(e) => handleBasicChange(e.target.value)}
                onWheel={(e) => e.currentTarget.blur()}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono text-xs focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Auto-calculated from structure percentage (e.g. 60% of Gross), or customized.</span>
            </div>
          </div>

          {/* ITEMISED SALARY ALLOWANCES & COMPONENTS (HRA, UTILITY, SPECIAL ALLOWANCE, ETC.) */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div>
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  <span>Salary Structure Components & Allowances (HRA, Utility, Special Allowance)</span>
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  All figures synchronize automatically whenever you update Gross Salary, Basic Salary, or any component amount.
                </p>
              </div>
            </div>

            {/* Components Table inside Modal */}
            {assignedComponents.length === 0 ? (
              <div className="p-4 bg-white border border-dashed border-slate-300 rounded-xl text-center space-y-1">
                <p className="text-slate-500 font-medium">No allowances attached to this salary package yet.</p>
                <p className="text-[11px] text-slate-400">Select a Salary Structure above, or add components (e.g. HRA, Utility Allowance) using the selector below.</p>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-50 text-[10px] font-semibold text-slate-700 uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-2.5 py-2">Component</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Recurrence</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Taxability</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Working Days</th>
                      <th className="px-2.5 py-2 w-32 text-right whitespace-nowrap">Amount (PKR)</th>
                      <th className="px-2 py-2 w-9 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {assignedComponents.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/60">
                        <td className="px-2.5 py-2 font-semibold text-slate-900">
                          {row.componentName}
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          {row.isRecurring ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded whitespace-nowrap">
                              <Repeat className="w-2.5 h-2.5" /> Recurring
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded whitespace-nowrap">
                              <Zap className="w-2.5 h-2.5 text-amber-600" /> One-Time
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          {row.isTaxable ? (
                            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded whitespace-nowrap">
                              Taxable
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded whitespace-nowrap">
                              Exempt
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          {row.componentCode === 'BASIC' || row.componentType !== 'EARNING' ? (
                            <span className="text-[10px] font-medium text-slate-500 whitespace-nowrap">Attendance Base</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleComponentProratable(idx)}
                              title={
                                row.isProratable
                                  ? 'Linked to working days (prorated by absences/LWP). Click to switch to Fixed Full Pay.'
                                  : 'Fixed full pay (NOT linked to working days; paid in full even on partial days). Click to link to working days.'
                              }
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded border cursor-pointer transition-colors whitespace-nowrap ${
                                row.isProratable
                                  ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                  : 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
                              }`}
                            >
                              {row.isProratable ? 'Prorated (Days)' : 'Fixed (Full Pay)'}
                            </button>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-right">
                          <input
                            type="number"
                            step="0.01"
                            value={row.amount}
                            onChange={(e) => handleComponentAmountChange(idx, e.target.value)}
                            onWheel={(e) => e.currentTarget.blur()}
                            className="w-28 px-2.5 py-1 text-right font-mono font-bold text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveComponentRow(idx)}
                            title="Remove allowance"
                            className="text-rose-500 hover:text-rose-700 font-bold p-1 hover:bg-rose-50 rounded cursor-pointer"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Add Extra Component Dropdown */}
            <div className="flex items-center gap-2 pt-1 min-w-0">
              <select
                value={selectedComponentToAdd}
                onChange={(e) => setSelectedComponentToAdd(e.target.value)}
                className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-medium"
              >
                <option value="">-- Add another component (e.g. HRA, Utility, Special Allowance, Conveyance) --</option>
                {availableComponents
                  .filter((ac) => ac.componentCode !== 'BASIC')
                  .map((ac) => (
                    <option key={ac.id} value={ac.id}>
                      {ac.componentName} — {formatComponentTypeLabel(ac.componentType)} ({ac.isRecurring !== false ? 'Recurring' : 'One-Time'}, {ac.isProratable !== false ? 'Working-Days Linked' : 'Fixed Full Pay'})
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={handleAddCustomComponent}
                disabled={!selectedComponentToAdd}
                className="shrink-0 whitespace-nowrap px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed font-semibold rounded-xl text-xs transition-colors cursor-pointer border border-indigo-200 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Allowance</span>
              </button>
            </div>

            {/* Reconciliation summary banner */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 text-[11px]">
              <div className="p-2 bg-white rounded-lg border border-slate-200">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Basic Salary</span>
                <span className="font-mono font-bold text-slate-800">Rs. {enteredBasic.toLocaleString()}</span>
              </div>
              <div className="p-2 bg-white rounded-lg border border-slate-200">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Total Allowances</span>
                <span className="font-mono font-bold text-indigo-700">Rs. {totalAllowances.toLocaleString()}</span>
              </div>
              <div className="p-2 bg-white rounded-lg border border-slate-200">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Package Sum</span>
                <span className="font-mono font-bold text-emerald-800">Rs. {packageTotal.toLocaleString()}</span>
              </div>
              <div className={`p-2 rounded-lg border ${varianceVsGross === 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                <span className="block text-[10px] uppercase font-bold">Gross Check</span>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono font-bold">
                    {varianceVsGross === 0 ? '✓ Balanced' : `Diff: Rs. ${varianceVsGross.toLocaleString()}`}
                  </span>
                </div>
              </div>
            </div>
          </div>

            {/* SECTION: Salary Disbursement Method & Cash Allocation */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div>
                <label className="block font-bold text-slate-800 uppercase tracking-wider text-[11px] mb-1.5">
                  Salary Disbursement / Payment Method *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({
                        ...formData,
                        paymentMethod: 'ONLINE_TRANSFER',
                        cashSalaryAllocation: '0',
                        taxExemptCashAllocation: '0',
                        isTaxExemptionApproved: false,
                      });
                    }}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      formData.paymentMethod === 'ONLINE_TRANSFER'
                        ? 'bg-blue-50 border-blue-400 ring-2 ring-blue-500/20 text-blue-950 font-bold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block text-xs">Bank Transfer</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFormData({
                        ...formData,
                        paymentMethod: 'CASH',
                        cashSalaryAllocation: '0',
                        taxExemptCashAllocation: '0',
                        isTaxExemptionApproved: false,
                      });
                    }}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      formData.paymentMethod === 'CASH'
                        ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-500/20 text-amber-950 font-bold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block text-xs">Cash</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFormData({
                        ...formData,
                        paymentMethod: 'CROSS_CHEQUE',
                        cashSalaryAllocation: '0',
                        taxExemptCashAllocation: '0',
                        isTaxExemptionApproved: false,
                      });
                    }}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      formData.paymentMethod === 'CROSS_CHEQUE'
                        ? 'bg-purple-50 border-purple-400 ring-2 ring-purple-500/20 text-purple-950 font-bold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block text-xs">Cross Cheque</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFormData({
                        ...formData,
                        paymentMethod: 'SPLIT',
                        cashSalaryAllocation: formData.cashSalaryAllocation === '0' ? '50000' : formData.cashSalaryAllocation,
                        taxExemptCashAllocation: formData.taxExemptCashAllocation === '0' ? '50000' : formData.taxExemptCashAllocation,
                        isTaxExemptionApproved: true,
                      });
                    }}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      formData.paymentMethod === 'SPLIT'
                        ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-500/20 text-emerald-950 font-bold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block text-xs">Split (Cash + Bank)</span>
                  </button>
                </div>
              </div>

              {formData.paymentMethod === 'CASH' && (
                <div
                  className={`p-3 rounded-lg border text-[11px] ${
                    isCashTaxExemptPolicyActive
                      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                      : 'bg-amber-50/80 border-amber-200 text-amber-950'
                  }`}
                >
                  <span className="font-bold block">
                    {isCashTaxExemptPolicyActive
                      ? '100% Cash Disbursement — Exempt from Income Tax (Payroll Policy Active)'
                      : '100% Cash Disbursement — Standard Income Tax Applies (Policy Off)'}
                  </span>
                  <span className="block mt-0.5">
                    {isCashTaxExemptPolicyActive
                      ? 'Full net salary will be disbursed via physical Cash Register, and Income Tax will NOT be calculated or deducted (Rs. 0) per Payroll Settings.'
                      : 'Full net salary will be disbursed via physical Cash Register. Cash Income Tax Exemption is currently unchecked in Payroll Settings, so FBR Income Tax slabs apply.'}
                  </span>
                </div>
              )}

              {formData.paymentMethod === 'SPLIT' && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Cash Salary
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="e.g. 50000"
                        value={formData.cashSalaryAllocation}
                        onChange={(e) => {
                          const val = e.target.value;
                          const shouldSync = !formData.taxExemptCashAllocation || formData.taxExemptCashAllocation === '0' || formData.taxExemptCashAllocation === formData.cashSalaryAllocation;
                          setFormData({
                            ...formData,
                            cashSalaryAllocation: val,
                            taxExemptCashAllocation: shouldSync ? val : formData.taxExemptCashAllocation,
                            isTaxExemptionApproved: Number(val) > 0 ? true : formData.isTaxExemptionApproved,
                          });
                        }}
                        onWheel={(e) => e.currentTarget.blur()}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono text-xs bg-white focus:ring-2 focus:ring-amber-500/20"
                      />
                      <span className="text-[11px] text-slate-500 mt-1 block">
                        Specified amount will be paid in cash; remainder via bank transfer.
                      </span>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Tax-Exempt
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.taxExemptCashAllocation}
                        onChange={(e) => setFormData({ ...formData, taxExemptCashAllocation: e.target.value })}
                        onWheel={(e) => e.currentTarget.blur()}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono text-xs bg-white focus:ring-2 focus:ring-amber-500/20"
                      />
                      <span className="text-[11px] text-emerald-700 font-medium mt-1 block">
                        ✓ Taxable Basis = Gross Salary − Rs. {Number(formData.taxExemptCashAllocation || formData.cashSalaryAllocation || 0).toLocaleString()} cash exemption.
                      </span>
                    </div>
                  </div>

                  {/* Tax Exemption Approval Details for Split */}
                  <div className="pt-2 border-t border-amber-200/60 space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={formData.isTaxExemptionApproved}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFormData({
                            ...formData,
                            isTaxExemptionApproved: checked,
                            taxExemptCashAllocation: checked && (!formData.taxExemptCashAllocation || formData.taxExemptCashAllocation === '0') ? formData.cashSalaryAllocation : formData.taxExemptCashAllocation,
                          });
                        }}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                      />
                      <span>Tax Exemption on Cash Portion Active</span>
                    </label>

                    {formData.isTaxExemptionApproved && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">
                            Approval Reference # (Optional)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. AUTH-EXEMPT-2026-FBR"
                            value={formData.taxExemptionApprovalRef}
                            onChange={(e) => setFormData({ ...formData, taxExemptionApprovalRef: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">
                            Legal Basis / Statutory Clause (Optional)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Approved Tax-Exempt Cash Compensation"
                            value={formData.taxExemptionLegalBasis}
                            onChange={(e) => setFormData({ ...formData, taxExemptionLegalBasis: e.target.value })}
                            className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {formData.paymentMethod === 'CROSS_CHEQUE' && (
                <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-lg text-[11px] text-purple-900">
                  <span className="font-bold">Cross Cheque Settlement:</span> This employee's salary will be earmarked for company cross-cheque issuance. They will be excluded from automated electronic bank transfer advice sheets.
                </div>
              )}

              {formData.paymentMethod === 'ONLINE_TRANSFER' && (
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-[11px] text-blue-900">
                  <span className="font-bold">Online Bank Transfer:</span> 100% of final net take-home pay is automatically batched into Corporate Bank Salary Sheets using the employee's configured bank account &amp; IBAN.
                </div>
              )}
            </div>

            {/* SECTION: Overtime Entitlement */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-indigo-600 shrink-0" />
                <div className="flex items-center gap-2">
                  <label htmlFor="compIsOvertimeEligible" className="text-xs font-bold text-slate-900 cursor-pointer">
                    Overtime Entitlement / Eligibility
                  </label>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                    formData.isOvertimeEligible ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                  }`}>
                    {formData.isOvertimeEligible ? 'Entitled' : 'Not Entitled'}
                  </span>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  id="compIsOvertimeEligible"
                  type="checkbox"
                  checked={formData.isOvertimeEligible}
                  onChange={(e) => setFormData({ ...formData, isOvertimeEligible: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Effective Date *</label>
            <input
              type="date"
              required
              value={formData.effectiveFrom}
              onChange={(e) => setFormData({ ...formData, effectiveFrom: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Remarks / Justification</label>
            <textarea
              rows={2}
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
              placeholder="e.g. Approved cash salary split agreement..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold shadow-xs cursor-pointer"
            >
              {editingCompId ? 'Update Compensation Record' : 'Save Compensation Record'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
