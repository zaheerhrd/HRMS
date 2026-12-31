import React, { useState, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERCaseType, ERConfidentialityLevel, ERPriority } from '../../types/er.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';

interface NewCaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  defaultCaseType?: ERCaseType;
}

export const NewCaseModal: React.FC<NewCaseModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  defaultCaseType = 'COMPLAINT',
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [caseType, setCaseType] = useState<ERCaseType>(defaultCaseType);
  const [employeeId, setEmployeeId] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [incidentDate, setIncidentDate] = useState('');
  const [incidentLocation, setIncidentLocation] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [respondentEmployeeId, setRespondentEmployeeId] = useState('');
  const [respondentName, setRespondentName] = useState('');
  const [confidentialityLevel, setConfidentialityLevel] = useState<ERConfidentialityLevel>('NORMAL');
  const [priority, setPriority] = useState<ERPriority>('MEDIUM');
  const [desiredOutcome, setDesiredOutcome] = useState('');

  // Dropdown lists
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [categoriesList, setCategoriesList] = useState<any[]>([]);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCaseType(defaultCaseType);
      resetForm();
      loadMetadata();
    }
  }, [isOpen, defaultCaseType, selectedCompanyId]);

  const resetForm = () => {
    setEmployeeId('');
    setIsAnonymous(false);
    setCategoryId('');
    setSubject('');
    setDescription('');
    setIncidentDate('');
    setIncidentLocation('');
    setDepartmentId('');
    setRespondentEmployeeId('');
    setRespondentName('');
    setConfidentialityLevel('NORMAL');
    setPriority('MEDIUM');
    setDesiredOutcome('');
    setError(null);
  };

  const loadMetadata = async () => {
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const [empRes, catRes, deptRes] = await Promise.all([
        authFetch(`/api/employees${compParam}`),
        authFetch(`/api/er/categories${compParam}`),
        authFetch(`/api/departments${compParam}`),
      ]);

      if (empRes.ok) {
        const empJson = await empRes.json();
        setEmployeesList(Array.isArray(empJson) ? empJson : empJson?.employees || empJson?.data || []);
      }
      if (catRes.ok) {
        const catJson = await catRes.json();
        setCategoriesList(Array.isArray(catJson) ? catJson : catJson?.data || catJson?.categories || []);
      }
      if (deptRes.ok) {
        const deptJson = await deptRes.json();
        setDepartmentsList(Array.isArray(deptJson) ? deptJson : deptJson?.data || deptJson?.departments || []);
      }
    } catch (err: any) {
      console.error('Error loading metadata for ER case:', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId) {
      setError('Please select an active company first');
      return;
    }
    if (!subject.trim() || !description.trim()) {
      setError('Subject and detailed description are required');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await authFetch('/api/er/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompanyId,
          caseType,
          employeeId: isAnonymous ? null : employeeId || null,
          isAnonymous,
          categoryId: categoryId || null,
          subject: subject.trim(),
          description: description.trim(),
          incidentDate: incidentDate || null,
          incidentLocation: incidentLocation?.trim() || null,
          departmentId: departmentId || null,
          respondentEmployeeId: respondentEmployeeId || null,
          respondentName: respondentName?.trim() || null,
          confidentialityLevel,
          priority,
          desiredOutcome: desiredOutcome?.trim() || null,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to submit case');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Log New {caseType === 'GRIEVANCE' ? 'Employee Grievance' : caseType === 'CONFLICT' ? 'Workplace Conflict' : 'Employee Complaint'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Secure, auditable intake with confidentiality tier enforcement
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Case Type Segmented Control */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Case Type</label>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['COMPLAINT', 'GRIEVANCE', 'CONFLICT'] as const).map((type) => (
                <button
                  type="button"
                  key={type}
                  onClick={() => setCaseType(type)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    caseType === type ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          {/* Complainant Selection & Anonymous Toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">Complainant / Grievant</label>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => setIsAnonymous(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-0"
                  />
                  <span>Anonymous</span>
                </label>
              </div>
              <EmployeeSearchSelect
                employees={employeesList}
                value={employeeId}
                onChange={(val) => setEmployeeId(val)}
                placeholder="Search employee by ID or name..."
                emptyLabel={isAnonymous ? 'Identity Redacted (Anonymous)' : 'Select Employee...'}
                disabled={isAnonymous}
                size="sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800 [color-scheme:light]"
              >
                <option value="">Select Category...</option>
                {categoriesList
                  .filter((c) => c.categoryType === caseType || c.categoryType === 'GENERAL')
                  .map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.categoryName} ({cat.defaultSlaDays}d SLA)
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Subject */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Subject / Allegation Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Inappropriate conduct during shift briefing"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Detailed Description <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              placeholder="Specify factual details, dates, specific words spoken, sequence of events..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
            />
          </div>

          {/* Respondent & Incident Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Respondent Employee (if applicable)</label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={respondentEmployeeId}
                onChange={(val) => setRespondentEmployeeId(val)}
                placeholder="Search respondent by ID or name..."
                emptyLabel="None / Not an employee"
                allowClear
                size="sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">External Person Name (if outside master)</label>
              <input
                type="text"
                placeholder="Name or role"
                value={respondentName}
                onChange={(e) => setRespondentName(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Incident Date</label>
              <input
                type="date"
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Incident Location</label>
              <input
                type="text"
                placeholder="e.g. Line 2 Assembly, Floor 3"
                value={incidentLocation}
                onChange={(e) => setIncidentLocation(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800 [color-scheme:light]"
              >
                <option value="">Select Department...</option>
                {departmentsList.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.departmentName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Priority & Confidentiality */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ERPriority)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800 [color-scheme:light]"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Confidentiality Level</label>
              <select
                value={confidentialityLevel}
                onChange={(e) => setConfidentialityLevel(e.target.value as ERConfidentialityLevel)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800 [color-scheme:light]"
              >
                <option value="NORMAL">NORMAL (Departmental / Standard)</option>
                <option value="CONFIDENTIAL">CONFIDENTIAL (HR & Assigned Officers)</option>
                <option value="HIGHLY_CONFIDENTIAL">HIGHLY CONFIDENTIAL (Discretionary / Harassment)</option>
                <option value="RESTRICTED">RESTRICTED (Director / Executive Only)</option>
              </select>
            </div>
          </div>

          {/* Desired Outcome */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Desired Outcome / Settlement Expectation
            </label>
            <input
              type="text"
              placeholder="e.g. Apology, reassignment, overtime recalculation, mediation"
              value={desiredOutcome}
              onChange={(e) => setDesiredOutcome(e.target.value)}
              className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
            />
          </div>

          {/* Footer Action Buttons */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {isSubmitting ? 'Logging Case...' : 'Submit Case'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
