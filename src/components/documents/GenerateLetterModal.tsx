import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import {
  X,
  Sparkles,
  FileText,
  Check,
  AlertCircle,
  Eye,
  Edit3,
  Calendar,
  User,
  Shield,
  Layers,
  Search,
} from 'lucide-react';
import { EmployeeDocument } from '../../types/document';
import { DocumentTemplate } from '../../types/hrms.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { extractEmployeeArray } from '../../utils/employeeSearch.ts';

interface GenerateLetterModalProps {
  onClose: () => void;
  onSuccess: (newDoc: EmployeeDocument) => void;
  preselectedEmployeeId?: string;
  initialTemplateCode?: string;
  initialMisconductType?: string;
  initialIncidentSummary?: string;
}

export const GenerateLetterModal: React.FC<GenerateLetterModalProps> = ({
  onClose,
  onSuccess,
  preselectedEmployeeId,
  initialTemplateCode,
  initialMisconductType,
  initialIncidentSummary,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompany, selectedCompanyId } = useCompany();

  const [activeTab, setActiveTab] = useState<'config' | 'preview'>('config');
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(preselectedEmployeeId || '');
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [templateSearch, setTemplateSearch] = useState('');

  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().split('T')[0]);
  const [confidentialityLevel, setConfidentialityLevel] = useState<
    'NORMAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL' | 'RESTRICTED'
  >('NORMAL');

  // Custom template variable states
  const [salary, setSalary] = useState('');
  const [probationMonths, setProbationMonths] = useState('3');
  const [incrementAmount, setIncrementAmount] = useState('');
  const [newSalary, setNewSalary] = useState('');
  const [rating, setRating] = useState('Exceeds Expectations (4.2/5)');
  const [newDesignation, setNewDesignation] = useState('Senior Production Engineer');
  const [newDepartment, setNewDepartment] = useState('Production Operations Plant');
  const [misconductType, setMisconductType] = useState(
    initialMisconductType || 'Unpunctuality / Habitual Late Coming'
  );
  const [incidentSummary, setIncidentSummary] = useState(
    initialIncidentSummary ||
      'Failing to adhere to scheduled shift start times and repeated unpunctuality despite previous verbal cautions.'
  );

  // Sync prop changes if they arrive after mount
  useEffect(() => {
    if (preselectedEmployeeId) {
      setSelectedEmployeeId(preselectedEmployeeId);
    }
  }, [preselectedEmployeeId]);

  useEffect(() => {
    if (initialMisconductType) {
      setMisconductType(initialMisconductType);
    }
  }, [initialMisconductType]);

  useEffect(() => {
    if (initialIncidentSummary) {
      setIncidentSummary(initialIncidentSummary);
    }
  }, [initialIncidentSummary]);

  // Custom in-modal edited letter HTML
  const [isCustomEditMode, setIsCustomEditMode] = useState(false);
  const [customLetterHtml, setCustomLetterHtml] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch employees
  useEffect(() => {
    const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
    authFetch(`/api/employees${compParam}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const emps = extractEmployeeArray(data);
        setEmployeesList(emps);
        if (preselectedEmployeeId) {
          setSelectedEmployeeId(preselectedEmployeeId);
        } else {
          setSelectedEmployeeId((prev) =>
            prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
          );
        }
      })
      .catch((err) => console.error('Error fetching employees:', err));
  }, [selectedCompanyId, preselectedEmployeeId]);

  // Fetch document templates
  useEffect(() => {
    const fetchTemplates = async () => {
      try {
        setLoadingTemplates(true);
        const url = selectedCompanyId
          ? `/api/document-templates?companyId=${selectedCompanyId}`
          : '/api/document-templates';
        const res = await authFetch(url);
        if (res.ok) {
          const data: DocumentTemplate[] = await res.json();
          setTemplates(data);
          if (data.length > 0 && !selectedTemplateId) {
            let defaultT;
            if (initialTemplateCode) {
              const codeUpper = initialTemplateCode.toUpperCase();
              defaultT = data.find(
                (t) =>
                  t.templateCode?.toUpperCase() === codeUpper ||
                  t.templateCode?.toUpperCase().includes(codeUpper) ||
                  t.documentType?.toUpperCase().includes(codeUpper)
              );
            }
            if (!defaultT) {
              defaultT =
                data.find((t) => t.templateCode === 'APPOINTMENT') || data[0];
            }
            if (defaultT) {
              setSelectedTemplateId(defaultT.id);
            }
          }
        }
      } catch (err) {
        console.error('Error fetching document templates:', err);
      } finally {
        setLoadingTemplates(false);
      }
    };
    fetchTemplates();
  }, [selectedCompanyId, initialTemplateCode]);

  // Selected template object
  const selectedTemplate = useMemo(() => {
    return templates.find((t) => t.id === selectedTemplateId) || templates[0] || null;
  }, [templates, selectedTemplateId]);

  // Selected employee object
  const selectedEmp = useMemo(() => {
    return employeesList.find((e) => e.id === selectedEmployeeId) || null;
  }, [employeesList, selectedEmployeeId]);

  // Set confidentiality level automatically when template changes
  useEffect(() => {
    if (!selectedTemplate) return;
    const docTypeLower = (selectedTemplate.documentType || '').toLowerCase();
    const codeLower = (selectedTemplate.templateCode || '').toLowerCase();
    if (
      docTypeLower.includes('warning') ||
      codeLower.includes('warning') ||
      docTypeLower.includes('show cause') ||
      codeLower.includes('wl')
    ) {
      setConfidentialityLevel('CONFIDENTIAL');
      if (!initialMisconductType) {
        setMisconductType('Unpunctuality / Habitual Late Coming');
      }
    } else if (docTypeLower.includes('increment') || docTypeLower.includes('salary')) {
      setConfidentialityLevel('CONFIDENTIAL');
    } else {
      setConfidentialityLevel('NORMAL');
    }
    // Reset custom edit override when template changes
    setIsCustomEditMode(false);
    setCustomLetterHtml('');
  }, [selectedTemplateId]);

  // Check which token variables are used in current template
  const templateTokens = useMemo(() => {
    if (!selectedTemplate?.templateContent) return new Set<string>();
    const content = selectedTemplate.templateContent.toLowerCase();
    const tokens = new Set<string>();
    if (content.includes('salary')) tokens.add('salary');
    if (content.includes('probation_months')) tokens.add('probation_months');
    if (content.includes('increment_amount')) tokens.add('increment_amount');
    if (content.includes('new_salary')) tokens.add('new_salary');
    if (content.includes('rating')) tokens.add('rating');
    if (content.includes('new_designation')) tokens.add('new_designation');
    if (content.includes('new_department')) tokens.add('new_department');
    if (content.includes('misconduct_type')) tokens.add('misconduct_type');
    if (content.includes('incident_summary')) tokens.add('incident_summary');
    return tokens;
  }, [selectedTemplate]);

  // Merge template content with tokens
  const generatedHtml = useMemo(() => {
    if (!selectedTemplate?.templateContent) return '';
    let content = selectedTemplate.templateContent;

    const companyName =
      selectedCompany?.legalName || selectedCompany?.companyName || 'Corporate HR';
    const empFullName = selectedEmp
      ? `${selectedEmp.firstName} ${selectedEmp.lastName}`.trim()
      : 'Employee Name';
    const empCode = selectedEmp?.employeeId || 'EMP-XXXX';
    const deptName =
      selectedEmp?.departmentName || selectedEmp?.department?.departmentName || 'Operations';
    const desigName =
      selectedEmp?.designationName || selectedEmp?.designation?.designationName || 'Staff';
    const cnicVal =
      selectedEmp?.cnicNumber || selectedEmp?.cnic || '35201-XXXXXXXX-X';
    const joinDateVal = selectedEmp?.joiningDate
      ? formatDate(selectedEmp.joiningDate)
      : formatDate(new Date());
    const effDateFormatted = effectiveDate
      ? formatDate(effectiveDate)
      : formatDate(new Date());

    const replaceToken = (text: string, token: string, value: string) => {
      const regex = new RegExp(`\\{\\{${token}\\}\\}`, 'gi');
      return text.replace(regex, value);
    };

    content = replaceToken(content, 'company_name', companyName);
    content = replaceToken(content, 'reference_no', 'LTR-2026-PREVIEW');
    content = replaceToken(content, 'effective_date', effDateFormatted);
    content = replaceToken(content, 'joining_date', joinDateVal);
    content = replaceToken(content, 'employee_name', empFullName);
    content = replaceToken(content, 'employee_id', empCode);
    content = replaceToken(content, 'cnic', cnicVal);
    content = replaceToken(content, 'department', deptName);
    content = replaceToken(content, 'designation', desigName);
    content = replaceToken(content, 'reporting_manager', 'Head of Human Resources');

    content = replaceToken(
      content,
      'salary',
      salary ? Number(salary).toLocaleString() : '65,000'
    );
    content = replaceToken(content, 'probation_months', probationMonths || '3');
    content = replaceToken(
      content,
      'increment_amount',
      incrementAmount ? Number(incrementAmount).toLocaleString() : '10,000'
    );
    content = replaceToken(
      content,
      'new_salary',
      newSalary ? Number(newSalary).toLocaleString() : '85,000'
    );
    content = replaceToken(content, 'rating', rating || 'Exceeds Expectations (4.2/5)');
    content = replaceToken(content, 'new_designation', newDesignation || 'Senior Team Lead');
    content = replaceToken(content, 'new_department', newDepartment || 'Operations Division');
    content = replaceToken(content, 'misconduct_type', misconductType || 'Unpunctuality');
    content = replaceToken(
      content,
      'incident_summary',
      incidentSummary || 'Misconduct details recorded.'
    );

    return content;
  }, [
    selectedTemplate,
    selectedCompany,
    selectedEmp,
    effectiveDate,
    salary,
    probationMonths,
    incrementAmount,
    newSalary,
    rating,
    newDesignation,
    newDepartment,
    misconductType,
    incidentSummary,
  ]);

  // Keep customLetterHtml updated if user hasn't explicitly entered custom edit mode
  useEffect(() => {
    if (!isCustomEditMode) {
      setCustomLetterHtml(generatedHtml);
    }
  }, [generatedHtml, isCustomEditMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeId) {
      setError('Please select an employee.');
      return;
    }
    if (!selectedTemplate) {
      setError('Please select a letter template.');
      return;
    }

    setLoading(true);
    setError(null);

    const customFields: Record<string, any> = {
      salary,
      probationMonths,
      incrementAmount,
      newSalary,
      rating,
      newDesignation,
      newDepartment,
      misconductType,
      incidentSummary,
    };

    const finalHtml = isCustomEditMode ? customLetterHtml : generatedHtml;

    try {
      const res = await authFetch('/api/documents/generate-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: selectedEmployeeId,
          templateId: selectedTemplate.id,
          templateType: selectedTemplate.templateCode,
          letterHtml: finalHtml,
          effectiveDate,
          confidentialityLevel,
          customFields,
          issuingAuthority:
            selectedCompany?.legalName ||
            selectedCompany?.companyName ||
            'Human Resources Department',
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to generate official letter');
      }

      const data = await res.json();
      onSuccess(data.document);
    } catch (err: any) {
      setError(err.message || 'Error generating letter');
    } finally {
      setLoading(false);
    }
  };

  const filteredTemplates = templates.filter(
    (t) =>
      t.templateName.toLowerCase().includes(templateSearch.toLowerCase()) ||
      t.templateCode.toLowerCase().includes(templateSearch.toLowerCase()) ||
      t.documentType.toLowerCase().includes(templateSearch.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in-50 duration-200">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700">
              <Sparkles className="w-5 h-5 text-sky-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-slate-900 text-base">
                  Generate Official HR Letter
                </h3>
                <span className="text-[11px] px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-medium">
                  {templates.length} Templates Active
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Connected to HR Document Templates & Letter Generation • {selectedCompany?.companyName || 'Corporate'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Tab switchers */}
            <div className="flex items-center bg-slate-200/70 p-0.5 rounded-lg text-xs font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('config')}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${
                  activeTab === 'config'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Configure
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${
                  activeTab === 'preview'
                    ? 'bg-white text-sky-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Preview & Edit
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded transition-colors ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto flex flex-col">
          {error && (
            <div className="m-6 mb-0 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2 shrink-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {activeTab === 'config' && (
            <div className="p-6 space-y-5 flex-1">
              {/* Template Selection Box */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Select Document Template <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative w-48">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search templates..."
                      value={templateSearch}
                      onChange={(e) => setTemplateSearch(e.target.value)}
                      className="w-full text-xs pl-8 pr-2.5 py-1.5 rounded border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                {loadingTemplates ? (
                  <div className="p-4 text-center text-xs text-slate-500">
                    Loading templates from catalog...
                  </div>
                ) : filteredTemplates.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border">
                    No templates match your search.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-48 overflow-y-auto p-1 bg-slate-50/50 rounded-lg border border-slate-200">
                    {filteredTemplates.map((t) => {
                      const isSelected = selectedTemplateId === t.id;
                      return (
                        <button
                          type="button"
                          key={t.id}
                          onClick={() => setSelectedTemplateId(t.id)}
                          className={`p-2.5 rounded-lg border text-left transition-all flex flex-col justify-between ${
                            isSelected
                              ? 'border-sky-600 bg-sky-50 shadow-xs ring-1 ring-sky-600'
                              : 'border-slate-200 bg-white hover:bg-slate-100/80'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                {t.templateCode}
                              </span>
                              <span className="text-[10px] text-slate-400">v{t.version}</span>
                            </div>
                            <p className="text-xs font-semibold text-slate-900 line-clamp-1">
                              {t.templateName}
                            </p>
                          </div>
                          <span className="text-[10px] text-sky-700 font-medium mt-1 truncate">
                            {t.documentType}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recipient Employee & Issue Date */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Recipient Employee <span className="text-rose-500">*</span>
                  </label>
                  <EmployeeSearchSelect
                    employees={employeesList}
                    value={selectedEmployeeId}
                    onChange={(val) => setSelectedEmployeeId(val)}
                    placeholder="Search employee by ID or name..."
                    emptyLabel="-- Choose Employee --"
                    includeInactive
                    size="sm"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Effective / Issue Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                    className="w-full text-xs rounded border border-slate-300 p-2.5 bg-white text-slate-900 focus:outline-sky-600"
                    required
                  />
                </div>
              </div>

              {/* Recipient Employee Live Card */}
              {selectedEmp && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs">
                      {selectedEmp.firstName?.[0]}
                      {selectedEmp.lastName?.[0]}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">
                        {selectedEmp.firstName} {selectedEmp.lastName}
                      </span>{' '}
                      <span className="text-slate-500 font-mono">({selectedEmp.employeeId})</span>
                      <p className="text-slate-600 mt-0.5">
                        Dept: {selectedEmp.departmentName || selectedEmp.department?.departmentName || 'Operations'} • Designation:{' '}
                        {selectedEmp.designationName || selectedEmp.designation?.designationName || 'Staff'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right text-[11px]">
                    <div className="text-slate-500">
                      CNIC: <span className="font-mono font-medium text-slate-800">{selectedEmp.cnicNumber || selectedEmp.cnic || 'Not Recorded'}</span>
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      Joined: <span className="font-medium text-slate-800">{selectedEmp.joiningDate ? formatDate(selectedEmp.joiningDate) : 'N/A'}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Dynamic Template Variables */}
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Template Variables & Specific Information
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    Tokens automatically merged into letter body
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Salary / Remuneration */}
                  {templateTokens.has('salary') && (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Gross Monthly Salary (PKR)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 65000"
                        value={salary}
                        onChange={(e) => setSalary(e.target.value)}
                        className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900"
                      />
                    </div>
                  )}

                  {/* Probation Months */}
                  {templateTokens.has('probation_months') && (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Probation Period (Months)
                      </label>
                      <input
                        type="number"
                        value={probationMonths}
                        onChange={(e) => setProbationMonths(e.target.value)}
                        className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900"
                      />
                    </div>
                  )}

                  {/* Increment Amount */}
                  {templateTokens.has('increment_amount') && (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Increment Amount (+ PKR)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 10000"
                        value={incrementAmount}
                        onChange={(e) => setIncrementAmount(e.target.value)}
                        className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900"
                      />
                    </div>
                  )}

                  {/* New Salary */}
                  {templateTokens.has('new_salary') && (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Revised Gross Monthly Salary (PKR)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 85000"
                        value={newSalary}
                        onChange={(e) => setNewSalary(e.target.value)}
                        className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900"
                      />
                    </div>
                  )}

                  {/* Performance Rating */}
                  {templateTokens.has('rating') && (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Performance Rating
                      </label>
                      <input
                        type="text"
                        value={rating}
                        onChange={(e) => setRating(e.target.value)}
                        className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900"
                      />
                    </div>
                  )}

                  {/* New Designation */}
                  {templateTokens.has('new_designation') && (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Promoted Designation / Title
                      </label>
                      <input
                        type="text"
                        value={newDesignation}
                        onChange={(e) => setNewDesignation(e.target.value)}
                        className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900"
                      />
                    </div>
                  )}

                  {/* New Department */}
                  {templateTokens.has('new_department') && (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        New Department / Plant Division
                      </label>
                      <input
                        type="text"
                        value={newDepartment}
                        onChange={(e) => setNewDepartment(e.target.value)}
                        className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900"
                      />
                    </div>
                  )}

                  {/* Misconduct Type */}
                  {templateTokens.has('misconduct_type') && (
                    <div className="md:col-span-2">
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Misconduct Classification / Cause
                      </label>
                      <input
                        type="text"
                        value={misconductType}
                        onChange={(e) => setMisconductType(e.target.value)}
                        className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900"
                      />
                    </div>
                  )}

                  {/* Incident Summary */}
                  {templateTokens.has('incident_summary') && (
                    <div className="md:col-span-2">
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Incident Details / Facts / Allegations
                      </label>
                      <textarea
                        rows={3}
                        value={incidentSummary}
                        onChange={(e) => setIncidentSummary(e.target.value)}
                        className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900"
                        placeholder="Provide exact facts, dates, machine lines or supervisor reports..."
                      />
                    </div>
                  )}
                </div>

                {templateTokens.size === 0 && (
                  <p className="text-xs text-slate-500 italic">
                    This template automatically merges employee master records (name, code, CNIC, department, designation, joining date, and active company details).
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Live Letter Preview & Direct Edit */}
          {activeTab === 'preview' && (
            <div className="p-6 flex-1 flex flex-col space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Live Letter Preview
                  </h4>
                  <p className="text-xs text-slate-500">
                    Review how this letter will be formatted and archived under the employee digital repository.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isCustomEditMode) {
                        setCustomLetterHtml(generatedHtml);
                      }
                      setIsCustomEditMode(!isCustomEditMode);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                      isCustomEditMode
                        ? 'bg-amber-500 text-white border-amber-600'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {isCustomEditMode ? 'Done Customizing' : 'Customize Letter Text'}
                  </button>
                </div>
              </div>

              {isCustomEditMode ? (
                <div className="flex-1 flex flex-col">
                  <label className="text-xs font-semibold text-amber-800 mb-1 flex items-center gap-1">
                    <Edit3 className="w-3.5 h-3.5" />
                    Directly editing letter content for this issuance (HTML / Text):
                  </label>
                  <textarea
                    value={customLetterHtml}
                    onChange={(e) => setCustomLetterHtml(e.target.value)}
                    className="w-full flex-1 min-h-[360px] font-mono text-xs p-3 rounded-lg border border-amber-300 bg-amber-50/20 focus:outline-sky-600"
                  />
                </div>
              ) : (
                <div className="bg-slate-100 p-4 rounded-lg overflow-y-auto max-h-[500px] border border-slate-200">
                  <div
                    className="bg-white p-8 rounded-lg shadow-sm max-w-2xl mx-auto"
                    dangerouslySetInnerHTML={{
                      __html: customLetterHtml || generatedHtml,
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Modal Footer Actions */}
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Confidentiality:</span>
              <select
                value={confidentialityLevel}
                onChange={(e) => setConfidentialityLevel(e.target.value as any)}
                className="text-xs rounded border border-slate-300 py-1 px-2 bg-white text-slate-800"
              >
                <option value="NORMAL">Normal</option>
                <option value="CONFIDENTIAL">Confidential</option>
                <option value="HIGHLY_CONFIDENTIAL">Highly Confidential</option>
                <option value="RESTRICTED">Restricted</option>
              </select>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white rounded-lg text-xs font-medium shadow-xs transition-colors flex items-center gap-1.5"
              >
                {loading ? (
                  <span>Generating & Archiving...</span>
                ) : (
                  <>
                    <Check className="w-4 h-4" /> Generate & Save Document
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
