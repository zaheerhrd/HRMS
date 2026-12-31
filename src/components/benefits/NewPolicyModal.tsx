import React, { useState } from 'react';
import { X, Check, FileText, AlertCircle } from 'lucide-react';
import { BenefitCategoryCode, BenefitCalculationMethod } from '../../types/benefit';

interface NewPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (policyData: any) => Promise<void>;
}

export const NewPolicyModal: React.FC<NewPolicyModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
}) => {
  const [policyCode, setPolicyCode] = useState('');
  const [policyName, setPolicyName] = useState('');
  const [categoryCode, setCategoryCode] = useState<BenefitCategoryCode>('MEDICAL');
  const [calculationMethod, setCalculationMethod] = useState<BenefitCalculationMethod>('FIXED_AMOUNT');
  const [monetaryValue, setMonetaryValue] = useState<number>(0);
  const [percentage, setPercentage] = useState<number>(0);
  const [annualLimit, setAnnualLimit] = useState<number>(0);
  const [employerContributionRate, setEmployerContributionRate] = useState<number>(0);
  const [employeeContributionRate, setEmployeeContributionRate] = useState<number>(0);
  const [minServiceMonths, setMinServiceMonths] = useState<number>(0);
  const [requiresConfirmation, setRequiresConfirmation] = useState<boolean>(true);
  const [eligibleGrades, setEligibleGrades] = useState<string>('ALL');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!policyCode || !policyName) {
      setError('Policy Code and Name are required.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        policyCode: policyCode.toUpperCase(),
        policyName,
        categoryCode,
        calculationMethod,
        monetaryValue: Number(monetaryValue || 0),
        percentage: Number(percentage || 0),
        annualLimit: Number(annualLimit || 0),
        employerContributionRate: Number(employerContributionRate || 0),
        employeeContributionRate: Number(employeeContributionRate || 0),
        minServiceMonths: Number(minServiceMonths || 0),
        requiresConfirmation,
        eligibleGrades: eligibleGrades || 'ALL',
        eligibleDepartments: 'ALL',
        eligibleEmployeeCategories: 'ALL',
        eligibleEmploymentTypes: 'PERMANENT',
        description,
        isActive: true,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save benefit policy');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden my-8 border border-slate-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-800">Create Benefit Policy</h3>
              <p className="text-2xs text-slate-500">Configure entitlements, eligibility and contribution rates</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Category *
              </label>
              <select
                value={categoryCode}
                onChange={(e) => setCategoryCode(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                <option value="MEDICAL">Medical OPD Reimbursement</option>
                <option value="HEALTH_INSURANCE">Health & Hospitalization Insurance</option>
                <option value="LIFE_INSURANCE">Group Life Insurance</option>
                <option value="PROVIDENT_FUND">Provident Fund (8.33% Match)</option>
                <option value="GRATUITY">Statutory Gratuity (1968 Act)</option>
                <option value="BONUS">Bonus Scheme</option>
                <option value="INCENTIVE">Production / Yield Incentive</option>
                <option value="FUEL_ALLOWANCE">Fuel Allowance</option>
                <option value="MOBILE_ALLOWANCE">Mobile Allowance</option>
                <option value="TRAVEL_ALLOWANCE">Travel & Conveyance</option>
                <option value="WELFARE_OTHER">Employee Welfare Grant</option>
              </select>
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Policy Code *
              </label>
              <input
                type="text"
                placeholder="e.g., POL-MED-EXEC"
                value={policyCode}
                onChange={(e) => setPolicyCode(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs uppercase font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
              Policy Name *
            </label>
            <input
              type="text"
              placeholder="e.g., Executive OPD Medical Reimbursement"
              value={policyName}
              onChange={(e) => setPolicyName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Calculation Method
              </label>
              <select
                value={calculationMethod}
                onChange={(e) => setCalculationMethod(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                <option value="FIXED_AMOUNT">Fixed Rupee Amount</option>
                <option value="PERCENTAGE_OF_BASIC">Percentage of Basic Salary</option>
                <option value="PERCENTAGE_OF_GROSS">Percentage of Gross Salary</option>
                <option value="REIMBURSEMENT_CAP">Reimbursement with Annual Cap</option>
                <option value="FORMULA">Formula / Litres Based</option>
                <option value="NON_MONETARY">Non-Monetary / In-Kind</option>
              </select>
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Monetary Value / Cap (Rs.)
              </label>
              <input
                type="number"
                value={monetaryValue}
                onChange={(e) => setMonetaryValue(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Percentage (%)
              </label>
              <input
                type="number"
                step="0.01"
                value={percentage}
                onChange={(e) => setPercentage(Number(e.target.value))}
                placeholder="e.g. 8.33"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                CPI Employer Contribution (%)
              </label>
              <input
                type="number"
                step="0.01"
                value={employerContributionRate}
                onChange={(e) => setEmployerContributionRate(Number(e.target.value))}
                placeholder="e.g. 8.33"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Employee Contribution (%)
              </label>
              <input
                type="number"
                step="0.01"
                value={employeeContributionRate}
                onChange={(e) => setEmployeeContributionRate(Number(e.target.value))}
                placeholder="e.g. 8.33"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Min. Service (Months)
              </label>
              <input
                type="number"
                value={minServiceMonths}
                onChange={(e) => setMinServiceMonths(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Eligible Grades
              </label>
              <input
                type="text"
                value={eligibleGrades}
                onChange={(e) => setEligibleGrades(e.target.value)}
                placeholder="ALL or 16,17,18"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={requiresConfirmation}
                  onChange={(e) => setRequiresConfirmation(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Requires Confirmed Status</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
              Description & Terms
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Policy details, rules, or hospital panel conditions..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? 'Creating...' : 'Save Policy'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
