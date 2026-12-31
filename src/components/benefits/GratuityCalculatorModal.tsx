import React, { useState, useEffect } from 'react';
import { X, Calculator, Check, AlertCircle, ShieldCheck, DollarSign, Calendar } from 'lucide-react';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';

interface EmployeeOption {
  id: string;
  employeeCode: string;
  fullName: string;
  basicSalary?: number;
  dateOfJoining?: string;
  departmentName?: string;
}

interface GratuityCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: EmployeeOption[];
  onSaveCalculation: (data: any) => Promise<void>;
}

export const GratuityCalculatorModal: React.FC<GratuityCalculatorModalProps> = ({
  isOpen,
  onClose,
  employees,
  onSaveCalculation,
}) => {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(employees[0]?.id || '');
  const [joiningDate, setJoiningDate] = useState<string>('2021-01-15');
  const [calculationDate, setCalculationDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [basicSalary, setBasicSalary] = useState<number>(65000);
  const [daysPerYear, setDaysPerYear] = useState<number>(30);
  const [taxExemptionLimit, setTaxExemptionLimit] = useState<number>(200000);
  const [saving, setSaving] = useState(false);

  // When selected employee changes, populate their details
  useEffect(() => {
    if (selectedEmployeeId) {
      const emp = employees.find((e) => e.id === selectedEmployeeId);
      if (emp) {
        if (emp.dateOfJoining) setJoiningDate(emp.dateOfJoining.split('T')[0]);
        if (emp.basicSalary) setBasicSalary(emp.basicSalary);
      }
    }
  }, [selectedEmployeeId, employees]);

  if (!isOpen) return null;

  // Calculation Logic (West Pakistan Standing Orders 1968: 30 days basic pay per year)
  const join = new Date(joiningDate);
  const end = new Date(calculationDate);
  const diffTime = Math.max(0, end.getTime() - join.getTime());
  const totalDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  const completedYears = Math.floor(totalDays / 365.25);
  const remainingDays = totalDays - Math.floor(completedYears * 365.25);
  const fractionalMonths = Math.floor(remainingDays / 30.42);

  const isEligible = totalDays >= 365; // Minimum 1 year required

  // Standard Pakistan statutory formula: (Basic Salary / 30) * 30 * Years = Basic Salary * (completedYears + (fractionalMonths >= 6 ? 1 : 0))
  // Or exact fractional: (completedYears + fractionalMonths/12)
  const effectiveYears = completedYears + (fractionalMonths >= 6 ? 1 : 0);
  const grossGratuity = isEligible ? Math.round(basicSalary * (daysPerYear / 30) * effectiveYears) : 0;
  const taxExemptPortion = Math.min(grossGratuity, taxExemptionLimit);
  const taxablePortion = Math.max(0, grossGratuity - taxExemptPortion);
  const estimatedTax = Math.round(taxablePortion * 0.1); // estimated 10% average tax
  const netPayable = grossGratuity - estimatedTax;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveCalculation({
        employeeId: selectedEmployeeId || employees[0]?.id,
        calculationDate,
        joiningDate,
        totalServiceDays: totalDays,
        completedYears,
        fractionalMonths,
        lastDrawnBasicSalary: basicSalary,
        daysPerYearOfService: daysPerYear,
        estimatedGratuityAmount: grossGratuity,
        taxExemptPortion,
        taxablePortion,
        taxDeductionAmount: estimatedTax,
        netPayableAmount: netPayable,
        status: 'ACCRUED_LIABILITY',
        isSeparationSettlement: false,
        calculationNotes: `30-Day Standing Orders 1968 formula applied. Effective Years: ${effectiveYears} (Completed: ${completedYears}, Fractional Mos: ${fractionalMonths}).`,
      });
      onClose();
    } catch (err: any) {
      alert(err.message || 'Failed to save calculation');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden my-8 border border-slate-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-purple-50/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-800">
                Statutory Gratuity Actuarial Simulator
              </h3>
              <p className="text-2xs text-purple-700 font-medium">
                Standing Orders Ordinance 1968 (30 Days Basic Salary Formula)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Employee Picker */}
          <div>
            <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
              Select Employee
            </label>
            <EmployeeSearchSelect
              employees={employees}
              value={selectedEmployeeId}
              onChange={(val) => setSelectedEmployeeId(val)}
              placeholder="Search employee by ID or name..."
              emptyLabel="Select Employee"
              includeInactive
            />
          </div>

          {/* Input Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Date of Joining *
              </label>
              <input
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Calculation / End Date *
              </label>
              <input
                type="date"
                value={calculationDate}
                onChange={(e) => setCalculationDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Last Drawn Basic (PKR) *
              </label>
              <input
                type="number"
                value={basicSalary}
                onChange={(e) => setBasicSalary(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Statutory Formula Breakdown Card */}
          <div className="bg-gradient-to-br from-purple-50 to-indigo-50/50 p-4 rounded-xl border border-purple-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-purple-900">Computed Service Tenure:</span>
              <span className="text-xs font-bold text-slate-800">
                {completedYears} Years, {fractionalMonths} Months ({totalDays} Days)
              </span>
            </div>

            {!isEligible ? (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  Employee has less than 12 months service ({totalDays} days). Under Standing Orders Act 1968, minimum 1 continuous year is mandatory for gratuity eligibility.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-purple-200/60 text-center">
                <div className="bg-white p-2.5 rounded-lg border border-purple-100 shadow-2xs">
                  <p className="text-2xs text-slate-500">Effective Years</p>
                  <p className="text-base font-bold text-purple-700 mt-0.5">{effectiveYears} Yrs</p>
                  <p className="text-3xs text-slate-400">&gt;6 mos rounded up</p>
                </div>

                <div className="bg-white p-2.5 rounded-lg border border-purple-100 shadow-2xs">
                  <p className="text-2xs text-slate-500">Gross Liability</p>
                  <p className="text-base font-bold text-slate-800 mt-0.5">
                    Rs. {grossGratuity.toLocaleString()}
                  </p>
                  <p className="text-3xs text-slate-400">Basic × Years</p>
                </div>

                <div className="bg-white p-2.5 rounded-lg border border-purple-100 shadow-2xs">
                  <p className="text-2xs text-slate-500">FBR Tax Exempt</p>
                  <p className="text-base font-bold text-emerald-600 mt-0.5">
                    Rs. {taxExemptPortion.toLocaleString()}
                  </p>
                  <p className="text-3xs text-slate-400">Up to Rs. 200,000</p>
                </div>

                <div className="bg-white p-2.5 rounded-lg border border-purple-100 shadow-2xs">
                  <p className="text-2xs text-slate-500">Net Final Payable</p>
                  <p className="text-base font-bold text-purple-800 mt-0.5">
                    Rs. {netPayable.toLocaleString()}
                  </p>
                  <p className="text-3xs text-slate-400">After WHT deduction</p>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!isEligible || saving}
              onClick={handleSave}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Record Accrued Liability'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
