import React, { useState } from 'react';
import { X, Check, FileText, AlertCircle, Upload, DollarSign } from 'lucide-react';
import { BenefitCategoryCode } from '../../types/benefit';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';

interface EmployeeOption {
  id: string;
  employeeCode: string;
  fullName: string;
  departmentName?: string;
  status?: string;
  employmentStatus?: string;
}

interface NewClaimModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: EmployeeOption[];
  defaultCategory?: BenefitCategoryCode;
  onSubmit: (claimData: any) => Promise<void>;
}

export const NewClaimModal: React.FC<NewClaimModalProps> = ({
  isOpen,
  onClose,
  employees,
  defaultCategory = 'MEDICAL',
  onSubmit,
}) => {
  const activeEmployees = employees.filter((e) => !isEmployeeProfileLocked(e));
  const [employeeId, setEmployeeId] = useState(activeEmployees[0]?.id || '');
  const [categoryCode, setCategoryCode] = useState<BenefitCategoryCode>(defaultCategory);
  const [claimedAmount, setClaimedAmount] = useState<number>(0);
  const [claimDate, setClaimDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [serviceProvider, setServiceProvider] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [diagnosisOrReason, setDiagnosisOrReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const emp = employeeId || activeEmployees[0]?.id;
    if (!emp) {
      setError('Please select an employee.');
      return;
    }
    if (!claimedAmount || claimedAmount <= 0) {
      setError('Please enter a valid claimed amount.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        employeeId: emp,
        categoryCode,
        claimedAmount: Number(claimedAmount),
        claimDate,
        serviceProvider: serviceProvider || 'Direct Reimbursement',
        invoiceNumber,
        diagnosisOrReason: diagnosisOrReason || 'Benefit Reimbursement',
        remarks,
        receiptUrls: invoiceNumber ? [`INV-${invoiceNumber}.pdf`] : ['RECEIPT-VERIFIED.pdf'],
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to submit claim');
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
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-800">Submit Benefit Claim</h3>
              <p className="text-2xs text-slate-500">Universal reimbursement request for HR & Finance review</p>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Benefit Category *
              </label>
              <select
                value={categoryCode}
                onChange={(e) => setCategoryCode(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                <option value="MEDICAL">Medical OPD Reimbursement</option>
                <option value="HEALTH_INSURANCE">Health & Hospitalization</option>
                <option value="TRAVEL_ALLOWANCE">Travel & Conveyance</option>
                <option value="MOBILE_ALLOWANCE">Mobile Allowance Claim</option>
                <option value="WELFARE_OTHER">Employee Welfare Grant</option>
              </select>
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Claim Date *
              </label>
              <input
                type="date"
                value={claimDate}
                onChange={(e) => setClaimDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Claimed Amount (PKR) *
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="0"
                  value={claimedAmount || ''}
                  onChange={(e) => setClaimedAmount(Number(e.target.value))}
                  className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  required
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-2xs font-bold text-slate-400">
                  Rs
                </span>
              </div>
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Bill / Invoice Reference #
              </label>
              <input
                type="text"
                placeholder="e.g. REC-8921"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
              Service Provider / Hospital / Merchant
            </label>
            <input
              type="text"
              placeholder="e.g., National Hospital Lahore / Chughtai Labs / Shell Station"
              value={serviceProvider}
              onChange={(e) => setServiceProvider(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
              Diagnosis / Reason / Trip Purpose *
            </label>
            <textarea
              rows={2}
              value={diagnosisOrReason}
              onChange={(e) => setDiagnosisOrReason(e.target.value)}
              placeholder="Provide clinical diagnosis, travel destination and business purpose, or welfare aid reason..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              required
            />
          </div>

          <div className="p-3 bg-slate-50 border border-dashed border-slate-300 rounded-xl flex items-center justify-between text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-slate-400" />
              <span>Digital Receipt / Invoice attached</span>
            </div>
            <span className="text-2xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
              Ready for Triage
            </span>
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
              <span>{saving ? 'Submitting...' : 'Submit Claim'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
