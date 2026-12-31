import React, { useState } from 'react';
import { Modal } from '../common/Modal.tsx';
import { Employee, EmploymentStatusType } from '../../types/hrms.ts';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface EmployeeStatusChangeModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: Employee | null;
  onSave: (newStatus: EmploymentStatusType, changeReason: string, effectiveDate: string, remarks?: string) => Promise<void>;
}

const statusOptions: { value: EmploymentStatusType; label: string; desc: string }[] = [
  { value: 'CONFIRMED', label: 'Confirmed Employee', desc: 'Successfully completed probationary period' },
  { value: 'PROBATION', label: 'On Probation', desc: 'Initial probationary evaluation phase' },
  { value: 'ACTIVE', label: 'Active Regular', desc: 'Standard active workforce member' },
  { value: 'NOTICE_PERIOD', label: 'On Notice Period', desc: 'Serving mandatory resignation or separation notice' },
  { value: 'SUSPENDED', label: 'Suspended', desc: 'Temporarily suspended pending disciplinary inquiry' },
  { value: 'ON_LEAVE', label: 'On Extended Leave', desc: 'Long-term medical, maternity, or sabbatical leave' },
  { value: 'RESIGNED', label: 'Resigned / Relieved', desc: 'Separated via voluntary resignation' },
  { value: 'TERMINATED', label: 'Terminated', desc: 'Employment terminated by employer' },
  { value: 'RETIRED', label: 'Retired', desc: 'Superannuation retirement reached' },
  { value: 'CONTRACT_EXPIRED', label: 'Contract Expired', desc: 'Fixed-term employment agreement ended' },
  { value: 'INACTIVE', label: 'Inactive / Dormant', desc: 'Deactivated from active payroll' },
];

export const EmployeeStatusChangeModal: React.FC<EmployeeStatusChangeModalProps> = ({
  isOpen,
  onClose,
  employee,
  onSave,
}) => {
  const [newStatus, setNewStatus] = useState<EmploymentStatusType>('CONFIRMED');
  const [effectiveDate, setEffectiveDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [changeReason, setChangeReason] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (employee) {
      if (employee.employmentStatus === 'PROBATION') {
        setNewStatus('CONFIRMED');
        setChangeReason('Satisfactory completion of probation period');
      } else {
        setNewStatus(employee.employmentStatus);
        setChangeReason('');
      }
      setEffectiveDate(new Date().toISOString().split('T')[0]);
      setRemarks('');
      setError(null);
    }
  }, [employee, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeReason.trim()) {
      setError('Please provide a mandatory reason for this employment status change.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      await onSave(newStatus, changeReason.trim(), effectiveDate, remarks.trim() || undefined);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to update employment status');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!employee) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Change Employment Status"
      subtitle={`Update status transition for ${employee.fullName} (${employee.employeeId})`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex items-center justify-between text-xs">
          <div>
            <span className="text-slate-500 font-medium">Current Status:</span>{' '}
            <span className="font-semibold text-slate-800 px-2 py-0.5 rounded bg-white border border-slate-200 ml-1">
              {formatStatusLabel(employee.employmentStatus)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 font-medium">Joining Date:</span>{' '}
            <span className="font-medium text-slate-700 ml-1">{formatDate(employee.joiningDate)}</span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
            New Employment Status *
          </label>
          <select
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value as EmploymentStatusType)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            required
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — ({opt.desc})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
            {['RESIGNED', 'TERMINATED', 'RETIRED', 'CONTRACT_EXPIRED', 'INACTIVE'].includes(newStatus)
              ? 'Last Working Day (Effective Date) *'
              : 'Effective Date *'}
          </label>
          <input
            type="date"
            value={effectiveDate}
            onChange={(e) => setEffectiveDate(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            required
          />
          {['RESIGNED', 'TERMINATED', 'RETIRED', 'CONTRACT_EXPIRED', 'INACTIVE'].includes(newStatus) && (
            <p className="text-[11px] text-amber-700 mt-1">
              Saved as Last Working Day — attendance &amp; salary will automatically cut off after this date.
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
            Reason for Status Change *
          </label>
          <input
            type="text"
            value={changeReason}
            onChange={(e) => setChangeReason(e.target.value)}
            placeholder="e.g. Completed 6-month probation review, Tendered 30-day resignation notice"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            required
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Required for statutory personnel records and historical audit compliance.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
            Additional Comments / Remarks
          </label>
          <textarea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Optional additional context regarding HR committee decision..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isSubmitting ? 'Recording...' : 'Confirm Status Change'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
