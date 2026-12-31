import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { X, Upload, FileText, AlertCircle, Check, Trash2 } from 'lucide-react';
import { DocumentCategory, EmployeeDocument } from '../../types/document';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { extractEmployeeArray } from '../../utils/employeeSearch.ts';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import {
  DOCUMENT_ACCEPT_ATTR,
  MAX_DOCUMENT_FILE_BYTES,
  formatDocumentFileSize,
  inferMimeTypeFromFileName,
  isInlinePreviewableImageMime,
} from '../../utils/documentFile.ts';

interface UploadDocumentModalProps {
  categories: DocumentCategory[];
  preselectedEmployeeId?: string;
  onClose: () => void;
  onSuccess: (newDoc: EmployeeDocument) => void;
}

export const UploadDocumentModal: React.FC<UploadDocumentModalProps> = ({
  categories,
  preselectedEmployeeId,
  onClose,
  onSuccess,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [localCategories, setLocalCategories] = useState<DocumentCategory[]>(categories);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(preselectedEmployeeId || '');
  const [selectedCategoryCode, setSelectedCategoryCode] = useState(categories[0]?.categoryCode || 'IDENTITY');
  const [documentType, setDocumentType] = useState('CNIC Front & Back');
  const [documentTitle, setDocumentTitle] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [issuingAuthority, setIssuingAuthority] = useState('NADRA');
  const [issueDate, setIssueDate] = useState('');
  const [hasExpiry, setHasExpiry] = useState(true);
  const [expiryDate, setExpiryDate] = useState('');
  const [confidentialityLevel, setConfidentialityLevel] = useState<'NORMAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL' | 'RESTRICTED'>('HIGHLY_CONFIDENTIAL');
  const [description, setDescription] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [fileMimeType, setFileMimeType] = useState('');
  const [fileDataUrl, setFileDataUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const compParam = selectedCompany?.id
      ? `?companyId=${selectedCompany.id}&activeOnly=true`
      : '?activeOnly=true';
    authFetch(`/api/employees${compParam}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const emps = extractEmployeeArray(data).filter((e: any) => !isEmployeeProfileLocked(e));
        setEmployeesList(emps);
        if (!preselectedEmployeeId) {
          setSelectedEmployeeId((prev) =>
            prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
          );
        }
      })
      .catch((err) => console.error('Error fetching employees:', err));
  }, [selectedCompany?.id, preselectedEmployeeId]);

  useEffect(() => {
    if (categories.length > 0) {
      setLocalCategories(categories);
      setSelectedCategoryCode((prev) =>
        categories.some((c) => c.categoryCode === prev) ? prev : categories[0].categoryCode
      );
      return;
    }
    authFetch('/api/documents/categories')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setLocalCategories(data);
          setSelectedCategoryCode((prev) =>
            data.some((c: DocumentCategory) => c.categoryCode === prev) ? prev : data[0].categoryCode
          );
        }
      })
      .catch((err) => console.error('Error loading document categories:', err));
  }, [categories, authFetch]);

  // Update default types & authority when category changes
  const handleCategoryChange = (code: string) => {
    setSelectedCategoryCode(code);
    const cat = localCategories.find((c) => c.categoryCode === code);
    if (cat) {
      setConfidentialityLevel(cat.confidentialityDefault);
      setHasExpiry(cat.requiresExpiry);
    }
    switch (code) {
      case 'IDENTITY':
        setDocumentType('CNIC Front & Back');
        setIssuingAuthority('NADRA');
        break;
      case 'EMPLOYMENT':
        setDocumentType('Employment Contract');
        setIssuingAuthority(selectedCompany?.legalName || selectedCompany?.companyName || 'Corporate HR');
        break;
      case 'SALARY_COMP':
        setDocumentType('Increment Letter');
        setIssuingAuthority('HR Directorate');
        break;
      case 'MOVEMENT':
        setDocumentType('Promotion Order');
        setIssuingAuthority('Management Board');
        break;
      case 'DISCIPLINARY':
        setDocumentType('Warning Letter');
        setIssuingAuthority('Disciplinary Committee');
        break;
      case 'EDUCATIONAL':
        setDocumentType('Educational Degree');
        setIssuingAuthority('University / Board of Education');
        break;
      case 'TRAINING_CERT':
        setDocumentType('Safety Training Certificate');
        setIssuingAuthority('OSHA / TÜV Austria / CPI Training Center');
        break;
      case 'HEALTH_MEDICAL':
        setDocumentType('Medical Fitness Certificate');
        setIssuingAuthority('PESSI Hospital / Occupational Health Clinic');
        break;
      case 'SEPARATION':
        setDocumentType('Experience Certificate');
        setIssuingAuthority('CPI Human Resources');
        break;
      case 'EMPLOYEE_UPLOADED':
        setDocumentType('Utility Bill (Address Verification)');
        setIssuingAuthority('LESCO / SNGPL / NADRA');
        break;
      default:
        setDocumentType('General Document');
        setIssuingAuthority('CPI');
    }
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setFileName('');
    setFileSize(0);
    setFileMimeType('');
    setFileDataUrl('');
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;

    const detectedMime = inferMimeTypeFromFileName(f.name, f.type);
    if (!detectedMime) {
      setError('Unsupported file format. Please select a PDF, JPG, PNG, WebP, DOC, or DOCX file.');
      clearSelectedFile();
      e.target.value = '';
      return;
    }

    if (f.size === 0) {
      setError('The selected file appears to be empty.');
      clearSelectedFile();
      e.target.value = '';
      return;
    }

    if (f.size > MAX_DOCUMENT_FILE_BYTES) {
      setError(`File size (${formatDocumentFileSize(f.size)}) exceeds the 15 MB limit.`);
      clearSelectedFile();
      e.target.value = '';
      return;
    }

    setError(null);
    setSelectedFile(f);
    setFileName(f.name);
    setFileSize(f.size);
    setFileMimeType(detectedMime);

    if (!documentTitle) {
      setDocumentTitle(f.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' '));
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFileDataUrl(reader.result);
      } else {
        setError('Unable to read the selected file.');
        clearSelectedFile();
      }
    };
    reader.onerror = () => {
      setError('Failed to read the selected file from disk.');
      clearSelectedFile();
    };
    reader.readAsDataURL(f);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeId) {
      setError('Please select an employee.');
      return;
    }
    if (!documentTitle.trim()) {
      setError('Document title is required.');
      return;
    }
    if (!selectedFile || !fileDataUrl) {
      setError('Please select a document file (PDF, JPG, PNG, WebP, DOC, or DOCX) to upload.');
      return;
    }

    setLoading(true);
    setError(null);

    const categoryObj = localCategories.find((c) => c.categoryCode === selectedCategoryCode);

    try {
      const payload = {
        companyId: selectedCompany?.id || undefined,
        employeeId: selectedEmployeeId,
        categoryId: categoryObj?.id || null,
        categoryCode: selectedCategoryCode,
        documentType,
        documentTitle,
        documentNumber: documentNumber || null,
        description: description || null,
        issuingAuthority: issuingAuthority || null,
        issueDate: issueDate || null,
        effectiveDate: issueDate || null,
        hasExpiry,
        expiryDate: hasExpiry && expiryDate ? expiryDate : null,
        confidentialityLevel,
        fileDataUrl,
        fileName: fileName || selectedFile.name,
        fileSizeBytes: fileSize || selectedFile.size,
        fileMimeType: fileMimeType || inferMimeTypeFromFileName(selectedFile.name, selectedFile.type) || undefined,
        verificationStatus: 'PENDING',
        uploadedByRole: 'HR_STAFF',
      };

      const res = await authFetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to upload document');
      }

      const data = await res.json();
      onSuccess(data);
    } catch (err: any) {
      setError(err.message || 'Error uploading document');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-in fade-in-50 duration-200">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-base">Upload Employee Document</h3>
              <p className="text-xs text-slate-500">Securely archive into CPI Central Document Repository</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Employee Selection */}
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Select Employee <span className="text-rose-500">*</span>
            </label>
            <EmployeeSearchSelect
              employees={employeesList}
              value={selectedEmployeeId}
              onChange={(val) => setSelectedEmployeeId(val)}
              placeholder="Search employee by ID or name..."
              emptyLabel="-- Choose Employee --"
              size="sm"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Category */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Document Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={selectedCategoryCode}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900 focus:outline-sky-600"
              >
                {localCategories.length === 0 ? (
                  <option value="">No categories available</option>
                ) : (
                  localCategories.map((cat) => (
                    <option key={cat.categoryCode} value={cat.categoryCode}>
                      {cat.categoryName}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Document Type */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Document Type <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900 focus:outline-sky-600"
                placeholder="e.g. CNIC Front & Back, Appointment Letter"
                required
              />
            </div>
          </div>

          {/* Document Title */}
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Document Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={documentTitle}
              onChange={(e) => setDocumentTitle(e.target.value)}
              className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900 focus:outline-sky-600"
              placeholder="e.g. Smart National Identity Card (SNIC) or Contract 2026"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Document Number */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Document / ID Number (CNIC, Reg #, etc.)
              </label>
              <input
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                className="w-full text-xs font-mono rounded border border-slate-300 p-2 bg-white text-slate-900 focus:outline-sky-600"
                placeholder="e.g. 35201-1234567-1"
              />
            </div>

            {/* Issuing Authority */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Issuing Authority
              </label>
              <input
                type="text"
                value={issuingAuthority}
                onChange={(e) => setIssuingAuthority(e.target.value)}
                className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900 focus:outline-sky-600"
                placeholder="e.g. NADRA, CPI, Punjab University"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Issue Date */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Issue Date</label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900 focus:outline-sky-600"
              />
            </div>

            {/* Has Expiry Checkbox */}
            <div className="flex flex-col justify-end pb-2">
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={hasExpiry}
                  onChange={(e) => setHasExpiry(e.target.checked)}
                  className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4"
                />
                Requires Expiry Monitoring
              </label>
            </div>

            {/* Expiry Date */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Expiry Date</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                disabled={!hasExpiry}
                className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900 focus:outline-sky-600 disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>
          </div>

          {/* Confidentiality Level */}
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Confidentiality Classification <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['NORMAL', 'CONFIDENTIAL', 'HIGHLY_CONFIDENTIAL', 'RESTRICTED'] as const).map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  onClick={() => setConfidentialityLevel(lvl)}
                  className={`px-3 py-2 rounded text-xs font-medium border text-center transition-colors ${
                    confidentialityLevel === lvl
                      ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {lvl.replace('_', ' ')}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {confidentialityLevel === 'HIGHLY_CONFIDENTIAL' && 'Masked in general register; CNIC & identity restricted.'}
              {confidentialityLevel === 'RESTRICTED' && 'Only accessible by HR Directorate and Legal Officers.'}
              {confidentialityLevel === 'CONFIDENTIAL' && 'Standard employee personal document with privacy protection.'}
              {confidentialityLevel === 'NORMAL' && 'General administrative document accessible to line managers.'}
            </p>
          </div>

          {/* File Attachment Upload */}
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Select Document File (PDF, JPG, PNG, WebP, DOC, DOCX) <span className="text-rose-500">*</span>
            </label>
            <div className="border-2 border-dashed border-slate-300 rounded-lg p-4 text-center hover:bg-slate-50 transition-colors">
              <input
                type="file"
                id="file-upload"
                onChange={handleFileSelect}
                className="hidden"
                accept={DOCUMENT_ACCEPT_ATTR}
              />
              {selectedFile && fileDataUrl ? (
                <div className="flex flex-col sm:flex-row items-center gap-4 text-left">
                  {isInlinePreviewableImageMime(fileMimeType) ? (
                    <img
                      src={fileDataUrl}
                      alt={fileName}
                      className="w-24 h-24 object-contain rounded border border-slate-200 bg-white shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                      <FileText className="w-8 h-8 text-sky-600" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{fileName}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {fileMimeType} • {formatDocumentFileSize(fileSize)}
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <label
                        htmlFor="file-upload"
                        className="cursor-pointer px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-medium transition-colors"
                      >
                        Replace File
                      </label>
                      <button
                        type="button"
                        onClick={clearSelectedFile}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded text-[11px] font-medium transition-colors"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center">
                  <FileText className="w-8 h-8 text-sky-600 mb-2" />
                  <span className="text-xs font-medium text-slate-700">
                    Click to select digital copy or scanned document
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5">
                    Supported: PDF, JPG, PNG, WebP, DOC, DOCX up to 15 MB
                  </span>
                </label>
              )}
            </div>
          </div>

          {/* Description / Remarks */}
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">Notes / Remarks</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full text-xs rounded border border-slate-300 p-2 bg-white text-slate-900 focus:outline-sky-600"
              placeholder="e.g. Scanned original verified by HR assistant at onboarding."
            />
          </div>

          {/* Modal Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded text-xs font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white rounded text-xs font-medium shadow-xs transition-colors flex items-center gap-1.5"
            >
              {loading ? (
                <span>Archiving...</span>
              ) : (
                <>
                  <Check className="w-4 h-4" /> Save to Repository
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
