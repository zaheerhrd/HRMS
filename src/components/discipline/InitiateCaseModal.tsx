import React, { useState, useEffect } from 'react';
import { X, AlertTriangle, Shield, User, Building, Calendar, FileText, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { DisciplineMisconductCategory, DisciplinaryCaseSource, PriorityLevel, ConfidentialityTier } from '../../types/discipline.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';

interface InitiateCaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  categories: DisciplineMisconductCategory[];
}

export const InitiateCaseModal: React.FC<InitiateCaseModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  categories,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [employeeId, setEmployeeId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sourceType, setSourceType] = useState<DisciplinaryCaseSource>('MANAGEMENT');
  const [allegedViolation, setAllegedViolation] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().split('T')[0]);
  const [incidentLocation, setIncidentLocation] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('MEDIUM');
  const [confidentialityLevel, setConfidentialityLevel] = useState<ConfidentialityTier>('CONFIDENTIAL');

  useEffect(() => {
    if (isOpen) {
      fetchEmployees();
    }
  }, [isOpen, selectedCompanyId]);

  const fetchEmployees = async () => {
    try {
      setLoadingEmployees(true);
      const url = selectedCompanyId ? `/api/employees?companyId=${selectedCompanyId}` : '/api/employees';
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setEmployeesList(Array.isArray(data) ? data : data.data || []);
      }
    } catch (err: any) {
      console.warn('Failed to load employees for discipline case:', err);
    } finally {
      setLoadingEmployees(false);
    }
  };

  const handleCategoryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const cId = e.target.value;
    setCategoryId(cId);
    const selected = categories.find((c) => c.id === cId);
    if (selected) {
      setConfidentialityLevel(selected.confidentialityDefault || 'CONFIDENTIAL');
      if (selected.severity === 'GROSS_MISCONDUCT') {
        setPriority('CRITICAL');
      } else if (selected.severity === 'MAJOR') {
        setPriority('HIGH');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!employeeId) {
      setError('Please select an employee');
      return;
    }
    if (!allegedViolation.trim()) {
      setError('Alleged violation title is required');
      return;
    }
    if (!description.trim()) {
      setError('Detailed description is required');
      return;
    }

    try {
      setSubmitting(true);
      const selectedEmp = employeesList.find((emp) => emp.id === employeeId);
      const companyId = selectedEmp?.companyId || selectedCompanyId;

      const res = await authFetch('/api/discipline/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          employeeId,
          categoryId: categoryId || null,
          sourceType,
          allegedViolation,
          incidentDate,
          incidentLocation,
          description,
          priority,
          confidentialityLevel,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to initiate disciplinary case');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error creating disciplinary case');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-2xl w-full p-6 text-slate-200 shadow-2xl relative my-8">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-red-500/20 text-red-400 flex items-center justify-center font-bold">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Initiate Disciplinary Case</h2>
              <p className="text-xs text-slate-400">Record a formal allegation or policy violation under due process</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-900/30 border border-red-500/40 rounded-lg text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Employee Under Allegation <span className="text-red-400">*</span>
              </label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={employeeId}
                onChange={(val) => setEmployeeId(val)}
                placeholder="Search employee by ID or name..."
                emptyLabel="-- Select Employee --"
                theme="dark"
                size="sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Violation / Misconduct Category
              </label>
              <select
                value={categoryId}
                onChange={handleCategoryChange}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
              >
                <option value="">-- Select Category --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.categoryName} ({c.severity})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Case Source</label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
              >
                <option value="MANAGEMENT">Management Referral</option>
                <option value="SUPERVISOR">Supervisor Report</option>
                <option value="ATTENDANCE">Attendance Violation</option>
                <option value="SECURITY">Security / Surveillance</option>
                <option value="EMPLOYEE_RELATIONS">Employee Relations Escalation</option>
                <option value="SAFETY">EHS / Safety Incident</option>
                <option value="QUALITY">Quality Non-Conformance</option>
                <option value="AUDIT">Internal Audit</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Incident Date <span className="text-red-400">*</span></label>
              <input
                type="date"
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Incident Location</label>
              <input
                type="text"
                placeholder="e.g. Warehouse Bay 2, Plant Floor"
                value={incidentLocation}
                onChange={(e) => setIncidentLocation(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Alleged Violation / Title <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Refusal of lawful duty instruction and disruptive conduct"
              value={allegedViolation}
              onChange={(e) => setAllegedViolation(e.target.value)}
              required
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Factual Incident Description <span className="text-red-400">*</span>
            </label>
            <textarea
              rows={4}
              placeholder="State objective facts: date, time, individuals involved, what transpired without prejudicial conclusions..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Confidentiality Tier</label>
              <select
                value={confidentialityLevel}
                onChange={(e) => setConfidentialityLevel(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
              >
                <option value="NORMAL">Normal</option>
                <option value="CONFIDENTIAL">Confidential (HR & Investigator Only)</option>
                <option value="HIGHLY_CONFIDENTIAL">Highly Confidential (Restricted Access)</option>
                <option value="RESTRICTED">Restricted Legal Case</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {submitting ? 'Initiating...' : 'Initiate Case'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
