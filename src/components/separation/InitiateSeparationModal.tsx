import React, { useState, useEffect } from 'react';
import {
  X,
  UserMinus,
  Calendar,
  AlertTriangle,
  Building2,
  FileText,
  Loader2,
  Check,
  Search,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { SeparationType } from '../../types/separation.ts';
import { formatDate } from '../../utils/dateUtils.ts';

interface InitiateSeparationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const InitiateSeparationModal: React.FC<InitiateSeparationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [employees, setEmployees] = useState<any[]>([]);
  const [activeCasesByEmpId, setActiveCasesByEmpId] = useState<Record<string, any>>({});
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [selectedEmpId, setSelectedEmpId] = useState('');
  
  const [separationType, setSeparationType] = useState<SeparationType>('RESIGNATION');
  const [proposedLastWorkingDate, setProposedLastWorkingDate] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [contractualNoticeDays, setContractualNoticeDays] = useState(30);
  const [reasonCategory, setReasonCategory] = useState('BETTER_OPPORTUNITY');
  const [reasonDetails, setReasonDetails] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchEmployees();
      fetchActiveCases();
      setSelectedEmpId('');
      setEmployeeSearch('');
      setError(null);
    }
  }, [isOpen]);

  const fetchEmployees = async () => {
    try {
      setLoadingEmployees(true);
      const res = await authFetch('/api/employees');
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.employees || data.data || []);
        setEmployees(list);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingEmployees(false);
    }
  };

  const fetchActiveCases = async () => {
    try {
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/separation/cases${q}`);
      if (res.ok) {
        const json = await res.json();
        const closedStatuses = ['REJECTED', 'WITHDRAWN', 'CANCELLED', 'COMPLETED'];
        const map: Record<string, any> = {};
        for (const c of json.data || []) {
          if (!closedStatuses.includes(c.status) && !map[c.employeeId]) {
            map[c.employeeId] = c;
          }
        }
        setActiveCasesByEmpId(map);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredEmployees = employees.filter((e) => {
    const q = employeeSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      (e.employeeId && e.employeeId.toLowerCase().includes(q)) ||
      (e.fullName && e.fullName.toLowerCase().includes(q)) ||
      (e.departmentName && e.departmentName.toLowerCase().includes(q))
    );
  });

  const selectedEmp = employees.find((e) => e.id === selectedEmpId);
  const activeCaseForSelectedEmp = selectedEmpId ? activeCasesByEmpId[selectedEmpId] : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId) {
      setError('Please select an employee.');
      return;
    }
    if (!proposedLastWorkingDate) {
      setError('Please set the proposed last working date.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      const res = await authFetch('/api/separation/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: selectedEmpId,
          companyId: selectedEmp?.companyId || selectedCompanyId,
          separationType,
          proposedLastWorkingDate,
          contractualNoticeDays: Number(contractualNoticeDays) || 30,
          reasonCategory,
          reasonDetails,
          handoverNotes,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to initiate separation case.');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to initiate separation case');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-100 text-amber-800 rounded-xl shadow-2xs">
              <UserMinus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-base">
                Initiate Employee Separation Case
              </h3>
              <p className="text-xs text-slate-500">
                Official lifecycle transition, notice management, clearance & settlement workflow
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Employee Selection */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Select Employee <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search employee by ID or name..."
                value={employeeSearch}
                onChange={(e) => setEmployeeSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
              />
            </div>
            <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 mt-1 bg-slate-50/50">
              {loadingEmployees ? (
                <div className="p-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                  <span>Loading employees...</span>
                </div>
              ) : filteredEmployees.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  No matching employees found
                </div>
              ) : (
                filteredEmployees.map((emp) => {
                  const isSelected = selectedEmpId === emp.id;
                  const existingCase = activeCasesByEmpId[emp.id];
                  return (
                    <div
                      key={emp.id}
                      onClick={() => setSelectedEmpId(emp.id)}
                      className={`p-2.5 flex items-center justify-between text-xs cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-amber-100/90 font-semibold text-amber-950 border-l-4 border-l-amber-600'
                          : 'hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200 font-bold text-slate-900">
                          {emp.employeeId}
                        </span>
                        <span>{emp.fullName}</span>
                        {emp.departmentName && (
                          <span className="text-slate-400 text-[11px]">• {emp.departmentName}</span>
                        )}
                        {existingCase && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                            Active Case: {existingCase.caseNumber}
                          </span>
                        )}
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-amber-700 shrink-0" />}
                    </div>
                  );
                })
              )}
            </div>
            {selectedEmp && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center justify-between">
                <span>Selected: <strong>{selectedEmp.fullName}</strong> ({selectedEmp.employeeId})</span>
                <span className="text-[11px] text-amber-700">{selectedEmp.companyName || 'Corporate'}</span>
              </div>
            )}
            {activeCaseForSelectedEmp && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>
                  An active separation case (<strong>{activeCaseForSelectedEmp.caseNumber}</strong> —{' '}
                  {String(activeCaseForSelectedEmp.status || '').replace(/_/g, ' ')}) already exists for this employee.
                </span>
              </div>
            )}
          </div>

          {/* 2. Separation Type & Notice Period */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Separation Type <span className="text-rose-500">*</span>
              </label>
              <select
                value={separationType}
                onChange={(e) => setSeparationType(e.target.value as SeparationType)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
              >
                <option value="RESIGNATION">Resignation (Employee Initiated)</option>
                <option value="TERMINATION">Termination (Management Initiated)</option>
                <option value="DISMISSAL">Dismissal (Disciplinary Finding)</option>
                <option value="RETIREMENT">Retirement (Superannuation)</option>
                <option value="CONTRACT_EXPIRY">Contract Expiry (Non-Renewal)</option>
                <option value="POSITION_ABOLITION">Position Abolition / Redundancy</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contractual Notice Days
              </label>
              <input
                type="number"
                min={0}
                max={180}
                value={contractualNoticeDays}
                onChange={(e) => setContractualNoticeDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* 3. Proposed Last Working Date & Reason */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Proposed Last Working Date (LWD) <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={proposedLastWorkingDate}
                onChange={(e) => setProposedLastWorkingDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason Category
              </label>
              <select
                value={reasonCategory}
                onChange={(e) => setReasonCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
              >
                <option value="BETTER_OPPORTUNITY">Better Career Opportunity</option>
                <option value="PERSONAL_FAMILY">Personal / Family Reasons</option>
                <option value="RELOCATION">Relocation / Emigration</option>
                <option value="HEALTH_MEDICAL">Health / Medical Reasons</option>
                <option value="HIGHER_STUDIES">Higher Studies</option>
                <option value="COMPENSATION">Compensation & Benefits</option>
                <option value="WORK_CULTURE">Work Culture / Conflict</option>
                <option value="RETIREMENT_AGE">Attainment of Superannuation Age</option>
                <option value="PERFORMANCE">Underperformance / Capability</option>
                <option value="MISCONDUCT">Gross Misconduct / Insubordination</option>
                <option value="REDUNDANCY">Restructuring / Redundancy</option>
                <option value="OTHER">Other Reason</option>
              </select>
            </div>
          </div>

          {proposedLastWorkingDate &&
            Math.round((new Date(proposedLastWorkingDate).getTime() - Date.now()) / 86400000) > 180 && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
                <span>
                  Proposed Last Working Date (<strong>{formatDate(proposedLastWorkingDate)}</strong>) is more than 180 days
                  from today. Please verify the year.
                </span>
              </div>
            )}

          {/* 4. Reason Details & Handover Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Detailed Reason / Background Statement
            </label>
            <textarea
              rows={2}
              value={reasonDetails}
              onChange={(e) => setReasonDetails(e.target.value)}
              placeholder="Provide context, formal justification, or employee statement..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Handover & Knowledge Transfer Notes (Optional)
            </label>
            <input
              type="text"
              value={handoverNotes}
              onChange={(e) => setHandoverNotes(e.target.value)}
              placeholder="e.g. Handover project deliverables and ERP credentials to Lead Engineer"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
            />
          </div>

          {/* Buttons */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !selectedEmpId || Boolean(activeCaseForSelectedEmp)}
              className="px-5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Initiating Case...</span>
                </>
              ) : (
                <>
                  <UserMinus className="w-4 h-4" />
                  <span>Initiate Separation Case</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
