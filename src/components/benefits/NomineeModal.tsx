import React, { useState } from 'react';
import { X, Check, Heart, AlertCircle, Users, Percent } from 'lucide-react';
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

interface NomineeModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: EmployeeOption[];
  onSubmit: (nomineeData: any) => Promise<void>;
}

export const NomineeModal: React.FC<NomineeModalProps> = ({
  isOpen,
  onClose,
  employees,
  onSubmit,
}) => {
  const activeEmployees = employees.filter((e) => !isEmployeeProfileLocked(e));
  const [employeeId, setEmployeeId] = useState(activeEmployees[0]?.id || '');
  const [nomineeName, setNomineeName] = useState('');
  const [relationship, setRelationship] = useState('Spouse');
  const [nomineeCnic, setNomineeCnic] = useState('');
  const [sharePercentage, setSharePercentage] = useState<number>(100);
  const [contactNumber, setContactNumber] = useState('');
  const [address, setAddress] = useState('');
  const [isMinor, setIsMinor] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [guardianCnic, setGuardianCnic] = useState('');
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
    if (!nomineeName || !nomineeCnic) {
      setError('Nominee Name and CNIC are required.');
      return;
    }
    if (sharePercentage <= 0 || sharePercentage > 100) {
      setError('Share percentage must be between 1% and 100%.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        employeeId: emp,
        nomineeName,
        relationship,
        nomineeCnic,
        sharePercentage: Number(sharePercentage),
        contactNumber,
        address,
        isMinor,
        guardianName: isMinor ? guardianName : null,
        guardianCnic: isMinor ? guardianCnic : null,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save nominee');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden my-8 border border-slate-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
              <Heart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-800">Add / Update Nominee</h3>
              <p className="text-2xs text-slate-500">Group Life Insurance & Death in Service Beneficiary</p>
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
                Nominee Full Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Fatima Zaheer"
                value={nomineeName}
                onChange={(e) => setNomineeName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                required
              />
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Relationship *
              </label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                <option value="Spouse">Spouse</option>
                <option value="Son">Son</option>
                <option value="Daughter">Daughter</option>
                <option value="Father">Father</option>
                <option value="Mother">Mother</option>
                <option value="Brother">Brother</option>
                <option value="Sister">Sister</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Nominee CNIC / B-Form *
              </label>
              <input
                type="text"
                placeholder="35201-XXXXXXX-X"
                value={nomineeCnic}
                onChange={(e) => setNomineeCnic(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                required
              />
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Share Percentage (%) *
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={sharePercentage}
                onChange={(e) => setSharePercentage(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Contact Phone
              </label>
              <input
                type="text"
                placeholder="+92 3XX XXXXXXX"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                Residential Address
              </label>
              <input
                type="text"
                placeholder="e.g. Lahore, Pakistan"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={isMinor}
                onChange={(e) => setIsMinor(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Nominee is a Minor (Under 18 Years)</span>
            </label>

            {isMinor && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                    Legal Guardian Name *
                  </label>
                  <input
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    required={isMinor}
                  />
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                    Guardian CNIC *
                  </label>
                  <input
                    type="text"
                    value={guardianCnic}
                    onChange={(e) => setGuardianCnic(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    required={isMinor}
                  />
                </div>
              </div>
            )}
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
              <span>{saving ? 'Saving...' : 'Save Nominee'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
