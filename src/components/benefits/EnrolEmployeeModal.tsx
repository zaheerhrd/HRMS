import React, { useState } from 'react';
import { X, Check, ShieldCheck, AlertCircle, User } from 'lucide-react';
import { BenefitPolicy } from '../../types/benefit';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';

interface EmployeeOption {
  id: string;
  employeeCode: string;
  fullName: string;
  departmentName?: string;
  basicSalary?: number;
  status?: string;
  employmentStatus?: string;
}

interface EnrolEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: EmployeeOption[];
  policies: BenefitPolicy[];
  initialEmployeeId?: string;
  initialPolicyId?: string;
  onEnrol: (enrolmentData: any) => Promise<void>;
}

export const EnrolEmployeeModal: React.FC<EnrolEmployeeModalProps> = ({
  isOpen,
  onClose,
  employees,
  policies,
  initialEmployeeId,
  initialPolicyId,
  onEnrol,
}) => {
  const activeEmployees = employees.filter((e) => !isEmployeeProfileLocked(e));
  const [employeeId, setEmployeeId] = useState(initialEmployeeId || activeEmployees[0]?.id || '');
  const [policyId, setPolicyId] = useState(initialPolicyId || policies[0]?.id || '');
  const [optedAmount, setOptedAmount] = useState<number>(0);
  const [employeeContribution, setEmployeeContribution] = useState<number>(0);
  const [employerContribution, setEmployerContribution] = useState<number>(0);
  const [dependantCount, setDependantCount] = useState<number>(0);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-calculate suggested contributions when policy or employee changes
  React.useEffect(() => {
    const selPolicy = policies.find((p) => p.id === policyId);
    const selEmp = employees.find((e) => e.id === employeeId);
    if (selPolicy) {
      if (selPolicy.monetaryValue > 0) {
        setOptedAmount(selPolicy.monetaryValue);
      }
      if (selPolicy.categoryCode === 'PROVIDENT_FUND' && selEmp?.basicSalary) {
        const pfShare = Math.round(selEmp.basicSalary * 0.0833);
        setEmployeeContribution(pfShare);
        setEmployerContribution(pfShare);
        setOptedAmount(selEmp.basicSalary);
      } else if (selPolicy.employeeContributionRate > 0 && selEmp?.basicSalary) {
        setEmployeeContribution(Math.round((selEmp.basicSalary * selPolicy.employeeContributionRate) / 100));
        setEmployerContribution(Math.round((selEmp.basicSalary * selPolicy.employerContributionRate) / 100));
      }
    }
  }, [policyId, employeeId, policies, employees]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const emp = employeeId || activeEmployees[0]?.id;
    const pol = policyId || policies[0]?.id;

    if (!emp || !pol) {
      setError('Please select both an employee and a policy.');
      return;
    }

    setSaving(true);
    try {
      await onEnrol({
        employeeId: emp,
        policyId: pol,
        optedAmount: Number(optedAmount || 0),
        employeeContribution: Number(employeeContribution || 0),
        employerContribution: Number(employerContribution || 0),
        dependantCount: Number(dependantCount || 0),
        remarks,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to enrol employee');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden my-8 border border-slate-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-800">Enrol Employee in Benefit Policy</h3>
              <p className="text-2xs text-slate-500">Initiate coverage and set monthly payroll deductions</p>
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

          <div>
            <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
              Select Employee *
            </label>
            <EmployeeSearchSelect
              employees={employees}
              value={employeeId}
              onChange={(val) => setEmployeeId(val)}
              placeholder="Search employee by ID or name..."
              emptyLabel="Select Employee"
              required
            />
          </div>

          <div>
            <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
              Benefit Policy *
            </label>
            <select
              value={policyId}
              onChange={(e) => setPolicyId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              required
            >
              {policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.policyName} ({p.policyCode}) [{p.categoryCode}]
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Opted Amount / Cap
              </label>
              <input
                type="number"
                value={optedAmount}
                onChange={(e) => setOptedAmount(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Monthly Employee Share
              </label>
              <input
                type="number"
                value={employeeContribution}
                onChange={(e) => setEmployeeContribution(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-indigo-600 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Monthly CPI Share
              </label>
              <input
                type="number"
                value={employerContribution}
                onChange={(e) => setEmployerContribution(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-purple-600 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
              Covered Dependants Count
            </label>
            <input
              type="number"
              min="0"
              max="10"
              value={dependantCount}
              onChange={(e) => setDependantCount(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
              Remarks & Policy Notes
            </label>
            <input
              type="text"
              placeholder="e.g. Enrolled per employment contract Section 4"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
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
              <span>{saving ? 'Enrolling...' : 'Confirm Enrolment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
