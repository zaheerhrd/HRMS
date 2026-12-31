import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { exportElementToPDF } from '../../utils/pdfExport.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  DOCUMENT_ACCEPT_ATTR,
  MAX_DOCUMENT_FILE_BYTES,
  formatDocumentFileSize,
  inferMimeTypeFromFileName,
  isInlinePreviewableImageMime,
  isInlinePreviewablePdfMime,
} from '../../utils/documentFile.ts';
import { downloadDocumentFile, fetchDocumentBlob } from './documentDownload.ts';
import {
  X,
  FileText,
  Download,
  History,
  CheckCircle2,
  XCircle,
  FileCheck,
  Eye,
  EyeOff,
  Edit3,
  Save,
  Printer,
  Check,
  Clock,
  Upload,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { EmployeeDocument, DocumentVersion } from '../../types/document';

interface DocumentPreviewModalProps {
  document: EmployeeDocument | null;
  onClose: () => void;
  onVerify?: (doc: EmployeeDocument) => void;
  onUploadNewVersion?: (doc: EmployeeDocument) => void;
  onDocumentUpdated?: (doc: EmployeeDocument) => void;
}

export const DocumentPreviewModal: React.FC<DocumentPreviewModalProps> = ({
  document,
  onClose,
  onVerify,
  onUploadNewVersion,
  onDocumentUpdated,
}) => {
  const { authFetch } = useAuth();
  const [activeDoc, setActiveDoc] = useState<EmployeeDocument | null>(document);
  const [versions, setVersions] = useState<DocumentVersion[]>(document?.versions || []);
  const [showFullNumber, setShowFullNumber] = useState(false);
  const [activeTab, setActiveTab] = useState<'preview' | 'metadata' | 'versions'>('preview');

  const letterSheetRef = useRef<HTMLDivElement>(null);
  const [currentLetterHtml, setCurrentLetterHtml] = useState<string>('');
  const [isEditingLetter, setIsEditingLetter] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Real file preview state
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [previewMimeType, setPreviewMimeType] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewMissing, setPreviewMissing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isDownloadingFile, setIsDownloadingFile] = useState(false);
  const [previewRefreshKey, setPreviewRefreshKey] = useState(0);

  // Inline Upload New Version panel state
  const [showVersionUpload, setShowVersionUpload] = useState(false);
  const [newVersionFile, setNewVersionFile] = useState<File | null>(null);
  const [newVersionDataUrl, setNewVersionDataUrl] = useState('');
  const [newVersionMime, setNewVersionMime] = useState('');
  const [newVersionReason, setNewVersionReason] = useState('');
  const [uploadingVersion, setUploadingVersion] = useState(false);
  const [versionUploadError, setVersionUploadError] = useState<string | null>(null);
  const [versionUploadSuccess, setVersionUploadSuccess] = useState<string | null>(null);

  useEffect(() => {
    setActiveDoc(document);
    setVersions(document?.versions || []);
    if (document?.metadataJson?.letterHtml) {
      setCurrentLetterHtml(document.metadataJson.letterHtml as string);
    } else {
      setCurrentLetterHtml('');
    }
    setIsEditingLetter(false);
    setSaveSuccess(false);
    setActionError(null);
    setShowVersionUpload(false);
    setNewVersionFile(null);
    setNewVersionDataUrl('');
    setNewVersionMime('');
    setNewVersionReason('');
    setVersionUploadError(null);
    setVersionUploadSuccess(null);
    setActiveTab('preview');
  }, [document]);

  const isGeneratedLetter = Boolean(currentLetterHtml || activeDoc?.metadataJson?.letterHtml);
  const isSyntheticIdentityRecord = Boolean(activeDoc?.documentReference?.startsWith('ID-'));

  const loadVersions = useCallback(async () => {
    if (!activeDoc?.id || isSyntheticIdentityRecord) return;
    try {
      const res = await authFetch(`/api/documents/${encodeURIComponent(activeDoc.id)}/versions`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setVersions(data);
        }
      }
    } catch {
      // Keep existing versions list
    }
  }, [activeDoc?.id, isSyntheticIdentityRecord, authFetch]);

  useEffect(() => {
    if (activeTab === 'versions' && activeDoc?.id) {
      loadVersions();
    }
  }, [activeTab, activeDoc?.id, loadVersions]);

  // Fetch actual stored file bytes for preview (images & PDFs)
  useEffect(() => {
    if (!activeDoc || isGeneratedLetter || isSyntheticIdentityRecord) {
      setPreviewObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setPreviewLoading(false);
      setPreviewMissing(false);
      setPreviewError(null);
      return;
    }

    if (activeDoc.hasStoredFile === false) {
      setPreviewObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setPreviewLoading(false);
      setPreviewMissing(true);
      setPreviewError(
        'No actual file was saved with this earlier record (only its filename was stored). Please upload a fresh copy below so it can be previewed and downloaded.'
      );
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setPreviewLoading(true);
    setPreviewMissing(false);
    setPreviewError(null);

    fetchDocumentBlob(authFetch, activeDoc.id)
      .then(({ objectUrl, contentType }) => {
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        createdUrl = objectUrl;
        setPreviewObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return objectUrl;
        });
        setPreviewMimeType(contentType || activeDoc.fileMimeType || '');
      })
      .catch((err: any) => {
        if (cancelled) return;
        setPreviewObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
        if (err?.status === 404) {
          setPreviewMissing(true);
          setPreviewError(
            err.message ||
              'No actual file was saved with this earlier record. Please upload a fresh copy using "Upload New Version".'
          );
        } else {
          setPreviewError(err?.message || 'Unable to load the document preview.');
        }
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [activeDoc?.id, activeDoc?.hasStoredFile, activeDoc?.currentVersionNumber, isGeneratedLetter, isSyntheticIdentityRecord, previewRefreshKey, authFetch]);

  if (!activeDoc) return null;

  const getConfidentialityBadge = (level: string) => {
    switch (level) {
      case 'RESTRICTED':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'HIGHLY_CONFIDENTIAL':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'CONFIDENTIAL':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  const getVerificationBadge = (status: string) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Verified
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3.5 h-3.5 text-rose-600" /> Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3.5 h-3.5 text-amber-600" /> Pending Verification
          </span>
        );
    }
  };

  const letterHtml = activeDoc.metadataJson?.letterHtml as string | undefined;

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${activeDoc.documentTitle || 'Official HR Document'}</title>
          <style>
            @page { size: A4; margin: 15mm; }
            body { font-family: Arial, sans-serif; margin: 0; padding: 10px; color: #1e293b; }
          </style>
        </head>
        <body>
          ${currentLetterHtml || letterHtml || ''}
          <script>
            window.onload = function() {
              window.print();
              window.onafterprint = function() { window.close(); };
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleSaveLetter = async () => {
    if (!activeDoc) return;
    setIsSaving(true);
    setSaveSuccess(false);
    setActionError(null);
    try {
      const res = await authFetch(`/api/documents/${activeDoc.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          letterHtml: currentLetterHtml,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        setSaveSuccess(true);
        setIsEditingLetter(false);
        const merged: EmployeeDocument = {
          ...activeDoc,
          ...updated,
          metadataJson: { ...(activeDoc.metadataJson || {}), letterHtml: currentLetterHtml },
        };
        setActiveDoc(merged);
        onDocumentUpdated?.(merged);
        setTimeout(() => setSaveSuccess(false), 3000);
      } else {
        const err = await res.json();
        setActionError(err.error || 'Failed to update letter content.');
      }
    } catch (err: any) {
      setActionError(err.message || 'Error saving letter.');
    } finally {
      setIsSaving(false);
    }
  };

  const letterFileHref =
    activeDoc.fileUrl ||
    `/api/documents/letters/${encodeURIComponent(activeDoc.documentReference || activeDoc.id)}`;

  const handleDownloadPdf = async () => {
    if (!letterSheetRef.current) return;
    setIsDownloadingPdf(true);
    setActionError(null);
    try {
      const safeName = `${(activeDoc.documentReference || activeDoc.documentTitle || 'official_letter').replace(/[^a-zA-Z0-9._-]/g, '_')}.pdf`;
      await exportElementToPDF({
        element: letterSheetRef.current,
        title: activeDoc.documentTitle || 'Official HR Document',
        filename: safeName,
        orientation: 'portrait',
        companyName: activeDoc.issuingAuthority || 'Human Resources Department',
      });
    } catch (err: any) {
      setActionError(err?.message || 'Failed to generate PDF download. You can also use Print / Print to PDF.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleDownloadStoredFile = async (versionNumber?: number, versionFileName?: string | null) => {
    setIsDownloadingFile(true);
    setActionError(null);
    try {
      const result = await downloadDocumentFile(
        authFetch,
        activeDoc.id,
        versionFileName || activeDoc.fileName || activeDoc.documentTitle,
        {
          versionNumber,
          fallbackUrl: isGeneratedLetter ? letterFileHref : activeDoc.fileUrl,
        }
      );
      if (!result.ok) {
        setActionError(result.error);
      }
    } finally {
      setIsDownloadingFile(false);
    }
  };

  const handleOpenUploadVersion = () => {
    if (onUploadNewVersion) {
      onUploadNewVersion(activeDoc);
      return;
    }
    setShowVersionUpload(true);
    setVersionUploadError(null);
    setVersionUploadSuccess(null);
  };

  const handleNewVersionFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;

    const detectedMime = inferMimeTypeFromFileName(f.name, f.type);
    if (!detectedMime) {
      setVersionUploadError('Unsupported file format. Allowed: PDF, JPG, PNG, WebP, DOC, DOCX.');
      setNewVersionFile(null);
      setNewVersionDataUrl('');
      setNewVersionMime('');
      e.target.value = '';
      return;
    }
    if (f.size === 0) {
      setVersionUploadError('The selected file appears to be empty.');
      return;
    }
    if (f.size > MAX_DOCUMENT_FILE_BYTES) {
      setVersionUploadError(`File size (${formatDocumentFileSize(f.size)}) exceeds the 15 MB limit.`);
      return;
    }

    setVersionUploadError(null);
    setNewVersionFile(f);
    setNewVersionMime(detectedMime);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewVersionDataUrl(reader.result);
      } else {
        setVersionUploadError('Unable to read the selected file.');
      }
    };
    reader.onerror = () => {
      setVersionUploadError('Failed to read the selected file.');
    };
    reader.readAsDataURL(f);
  };

  const handleSubmitNewVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVersionFile || !newVersionDataUrl) {
      setVersionUploadError('Please select a file to upload.');
      return;
    }

    setUploadingVersion(true);
    setVersionUploadError(null);
    setVersionUploadSuccess(null);

    try {
      const res = await authFetch(`/api/documents/${encodeURIComponent(activeDoc.id)}/new-version`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileDataUrl: newVersionDataUrl,
          fileName: newVersionFile.name,
          fileMimeType: newVersionMime,
          changeReason: newVersionReason.trim() || 'Fresh scanned copy uploaded',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to upload new version.');
      }

      const updatedDoc: EmployeeDocument = {
        ...activeDoc,
        ...data.document,
        hasStoredFile: true,
        fileUrl: `/api/documents/${encodeURIComponent(activeDoc.id)}/file`,
      };

      setActiveDoc(updatedDoc);
      if (data.version) {
        setVersions((prev) => [data.version, ...prev.filter((v) => v.versionNumber !== data.version.versionNumber)]);
      }
      setShowVersionUpload(false);
      setNewVersionFile(null);
      setNewVersionDataUrl('');
      setNewVersionMime('');
      setNewVersionReason('');
      setVersionUploadSuccess(
        `Version v${updatedDoc.currentVersionNumber} uploaded successfully. Note: verification status was reset to PENDING for re-verification.`
      );
      setPreviewRefreshKey((k) => k + 1);
      onDocumentUpdated?.(updatedDoc);
    } catch (err: any) {
      setVersionUploadError(err?.message || 'Failed to upload new version.');
    } finally {
      setUploadingVersion(false);
    }
  };

  const effectiveMime = (previewMimeType || activeDoc.fileMimeType || inferMimeTypeFromFileName(activeDoc.fileName) || '').toLowerCase();
  const isImagePreview = isInlinePreviewableImageMime(effectiveMime);
  const isPdfPreview = isInlinePreviewablePdfMime(effectiveMime);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in-50 duration-200">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-slate-900 text-base truncate">{activeDoc.documentTitle}</h3>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-200 text-slate-700 whitespace-nowrap">
                  {activeDoc.documentReference || 'REF-N/A'}
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded border font-medium whitespace-nowrap ${getConfidentialityBadge(
                    activeDoc.confidentialityLevel
                  )}`}
                >
                  {activeDoc.confidentialityLevel}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {activeDoc.employeeName} ({activeDoc.employeeCode}) • {activeDoc.departmentName} • {activeDoc.categoryName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onVerify && activeDoc.verificationStatus === 'PENDING' && (
              <button
                onClick={() => onVerify(activeDoc)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-medium transition-colors shadow-xs whitespace-nowrap"
              >
                <FileCheck className="w-3.5 h-3.5" />
                Review & Verify
              </button>
            )}
            {!isSyntheticIdentityRecord && !isGeneratedLetter && (
              <button
                type="button"
                onClick={handleOpenUploadVersion}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded text-xs font-medium transition-colors shadow-xs whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload New Version
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Navigation Tabs */}
        <div className="flex items-center gap-4 px-6 border-b border-slate-200 bg-white text-xs font-medium">
          <button
            onClick={() => setActiveTab('preview')}
            className={`py-3 border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'preview'
                ? 'border-sky-600 text-sky-700 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Eye className="w-4 h-4" /> Document Preview
          </button>
          <button
            onClick={() => setActiveTab('metadata')}
            className={`py-3 border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'metadata'
                ? 'border-sky-600 text-sky-700 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileCheck className="w-4 h-4" /> Metadata & Verification
          </button>
          <button
            onClick={() => setActiveTab('versions')}
            className={`py-3 border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'versions'
                ? 'border-sky-600 text-sky-700 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="w-4 h-4" /> Version History (v{activeDoc.currentVersionNumber})
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-50/50 space-y-4">
          {actionError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{actionError}</span>
            </div>
          )}

          {versionUploadSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{versionUploadSuccess}</span>
            </div>
          )}

          {/* Inline Upload New Version Panel */}
          {showVersionUpload && (
            <form
              onSubmit={handleSubmitNewVersion}
              className="bg-white border border-sky-200 rounded-lg p-4 shadow-xs space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900">
                  Upload New Version (v{(activeDoc.currentVersionNumber || 1) + 1})
                </h4>
                <button
                  type="button"
                  onClick={() => setShowVersionUpload(false)}
                  className="text-xs text-slate-500 hover:text-slate-700"
                >
                  Cancel
                </button>
              </div>
              {versionUploadError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{versionUploadError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                    Select Fresh Copy (PDF, JPG, PNG, WebP, DOC, DOCX)
                  </label>
                  <input
                    type="file"
                    accept={DOCUMENT_ACCEPT_ATTR}
                    onChange={handleNewVersionFileChange}
                    className="w-full text-xs border border-slate-300 rounded p-1.5 bg-slate-50 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-sky-600 file:text-white hover:file:bg-sky-700"
                    required
                  />
                  {newVersionFile && (
                    <p className="text-[11px] font-mono text-slate-500 mt-1">
                      {newVersionFile.name} • {newVersionMime} • {formatDocumentFileSize(newVersionFile.size)}
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                    Change Reason
                  </label>
                  <input
                    type="text"
                    value={newVersionReason}
                    onChange={(e) => setNewVersionReason(e.target.value)}
                    placeholder="e.g. Uploaded fresh scanned copy of CNIC"
                    className="w-full text-xs border border-slate-300 rounded p-2 bg-white text-slate-900 focus:outline-sky-600"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={uploadingVersion || !newVersionDataUrl}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white rounded text-xs font-medium transition-colors"
                >
                  {uploadingVersion ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {uploadingVersion ? 'Uploading...' : 'Save New Version'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'preview' && (
            <div className="space-y-4">
              {isGeneratedLetter ? (
                /* Generated Letter Live Render & Edit */
                <div className="max-w-3xl mx-auto space-y-3">
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-700">Official Generated Document</span>
                      {saveSuccess && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          <Check className="w-3 h-3" /> Saved successfully
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {!isEditingLetter && (
                        <button
                          type="button"
                          disabled={isDownloadingPdf}
                          onClick={handleDownloadPdf}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white rounded text-xs font-medium shadow-xs transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {isDownloadingPdf ? 'Preparing PDF...' : 'Download PDF'}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isDownloadingFile}
                        onClick={() => handleDownloadStoredFile()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-medium transition-colors"
                        title="Download standalone HTML file"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-600" />
                        Download File
                      </button>

                      <button
                        type="button"
                        onClick={handlePrint}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-medium transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5 text-slate-600" />
                        Print / Print to PDF
                      </button>

                      {isEditingLetter ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentLetterHtml((activeDoc.metadataJson?.letterHtml as string) || '');
                              setIsEditingLetter(false);
                            }}
                            className="px-3 py-1.5 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded text-xs font-medium transition-colors"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={handleSaveLetter}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white rounded text-xs font-medium shadow-xs transition-colors"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {isSaving ? 'Saving...' : 'Save Changes'}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsEditingLetter(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded text-xs font-medium shadow-xs transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit Letter Content
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditingLetter ? (
                    <div className="bg-white p-4 rounded-lg border border-amber-300 shadow-sm space-y-2">
                      <div className="flex items-center justify-between text-xs font-medium text-amber-800">
                        <span>Edit HTML / Letter Content directly:</span>
                        <span className="text-[11px] text-slate-400">Edits will update this official document record</span>
                      </div>
                      <textarea
                        value={currentLetterHtml}
                        onChange={(e) => setCurrentLetterHtml(e.target.value)}
                        rows={18}
                        className="w-full font-mono text-xs p-3 rounded border border-slate-300 bg-slate-50 focus:bg-white focus:outline-sky-600 text-slate-900 leading-relaxed"
                      />
                    </div>
                  ) : (
                    <div ref={letterSheetRef} className="bg-white p-8 rounded-lg border border-slate-200 shadow-sm">
                      <div dangerouslySetInnerHTML={{ __html: currentLetterHtml || (letterHtml as string) }} />
                    </div>
                  )}
                </div>
              ) : (
                /* Real Uploaded Document Preview */
                <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden max-w-4xl mx-auto">
                  {/* Metadata & Download Strip */}
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {activeDoc.fileName || activeDoc.documentTitle}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        MIME: {effectiveMime || 'Unknown'} • Size: {formatDocumentFileSize(activeDoc.fileSizeBytes)} • Version: v{activeDoc.currentVersionNumber}
                      </p>
                    </div>
                    {!previewMissing && !isSyntheticIdentityRecord && previewObjectUrl && (
                      <button
                        type="button"
                        disabled={isDownloadingFile}
                        onClick={() => handleDownloadStoredFile()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white rounded text-xs font-medium shadow-xs transition-colors"
                      >
                        {isDownloadingFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                        {isDownloadingFile ? 'Downloading...' : 'Download Stored Document'}
                      </button>
                    )}
                  </div>

                  {/* Preview Canvas */}
                  <div className="p-6 flex flex-col items-center justify-center min-h-[380px] bg-slate-100/60">
                    {previewLoading ? (
                      <div className="flex flex-col items-center gap-2 text-slate-500">
                        <Loader2 className="w-7 h-7 animate-spin text-sky-600" />
                        <span className="text-xs font-medium">Loading document preview...</span>
                      </div>
                    ) : previewMissing || isSyntheticIdentityRecord ? (
                      <div className="text-center max-w-md space-y-4">
                        <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center text-amber-600 mx-auto border border-amber-200">
                          <AlertCircle className="w-7 h-7" />
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">
                            File Not Stored on Server
                          </h4>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                            {isSyntheticIdentityRecord
                              ? 'This identity record is synced from Employee Master metadata only and does not have an attached scanned copy yet.'
                              : previewError ||
                                'This earlier record was saved before real file storage was enabled, so only its filename was recorded.'}
                          </p>
                        </div>
                        {!isSyntheticIdentityRecord && (
                          <button
                            type="button"
                            onClick={handleOpenUploadVersion}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded text-xs font-medium shadow-xs transition-colors"
                          >
                            <Upload className="w-4 h-4" />
                            Upload Fresh Copy Now
                          </button>
                        )}
                      </div>
                    ) : previewError ? (
                      <div className="text-center max-w-md space-y-2">
                        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
                        <p className="text-xs text-rose-700 font-medium">{previewError}</p>
                      </div>
                    ) : previewObjectUrl && isImagePreview ? (
                      <img
                        src={previewObjectUrl}
                        alt={activeDoc.fileName || activeDoc.documentTitle}
                        className="max-h-[480px] w-auto max-w-full object-contain rounded border border-slate-200 bg-white shadow-sm"
                      />
                    ) : previewObjectUrl && isPdfPreview ? (
                      <iframe
                        src={previewObjectUrl}
                        title={activeDoc.fileName || activeDoc.documentTitle}
                        className="w-full h-[520px] rounded border border-slate-200 bg-white shadow-sm"
                      />
                    ) : previewObjectUrl ? (
                      <div className="text-center max-w-md space-y-3">
                        <div className="w-16 h-16 rounded-full bg-slate-200 flex items-center justify-center text-sky-600 mx-auto">
                          <FileText className="w-8 h-8" />
                        </div>
                        <p className="text-sm font-semibold text-slate-900">
                          {activeDoc.fileName || activeDoc.documentTitle}
                        </p>
                        <p className="text-xs text-slate-600">
                          Inline preview is not available for Word documents. Click below to download and open it safely.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleDownloadStoredFile()}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded text-xs font-medium shadow-xs transition-colors"
                        >
                          <Download className="w-4 h-4" />
                          Download Stored Document
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'metadata' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-6 rounded-lg border border-slate-200 shadow-xs">
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b pb-2">
                  Document Identity
                </h4>
                <div>
                  <label className="text-xs text-slate-500 block">Document Title</label>
                  <p className="text-sm font-medium text-slate-900">{activeDoc.documentTitle}</p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block">Document Type</label>
                  <p className="text-sm font-medium text-slate-900">{activeDoc.documentType}</p>
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-slate-500">Document / Identity Number</label>
                    <button
                      onClick={() => setShowFullNumber(!showFullNumber)}
                      className="text-xs text-sky-600 hover:text-sky-800 flex items-center gap-1 font-medium"
                    >
                      {showFullNumber ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      {showFullNumber ? 'Mask' : 'Reveal'}
                    </button>
                  </div>
                  <p className="text-sm font-mono font-medium text-slate-900">
                    {showFullNumber ? activeDoc.documentNumber || '—' : activeDoc.maskedDocumentNumber || '—'}
                  </p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block">Issuing Authority</label>
                  <p className="text-sm font-medium text-slate-900">{activeDoc.issuingAuthority || '—'}</p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block">Related Business Module</label>
                  <p className="text-sm font-medium text-slate-900">{activeDoc.relatedModule || 'EMPLOYEE_MASTER'}</p>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b pb-2">
                  Lifecycle & Verification
                </h4>
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs text-slate-500 block">Verification Status</label>
                    <div className="mt-1">{getVerificationBadge(activeDoc.verificationStatus)}</div>
                  </div>
                  {activeDoc.isOriginalVerified && (
                    <span className="px-2 py-0.5 rounded text-xs bg-emerald-100 text-emerald-800 font-medium border border-emerald-200">
                      Original Verified
                    </span>
                  )}
                </div>

                {activeDoc.verifiedByName && (
                  <div>
                    <label className="text-xs text-slate-500 block">Verified By</label>
                    <p className="text-sm font-medium text-slate-900">
                      {activeDoc.verifiedByName} on {activeDoc.verifiedDate ? formatDate(activeDoc.verifiedDate) : '—'}
                    </p>
                  </div>
                )}

                {activeDoc.verificationRemarks && (
                  <div>
                    <label className="text-xs text-slate-500 block">Verification Remarks</label>
                    <p className="text-xs text-slate-700 bg-slate-50 p-2 rounded border border-slate-200">
                      {activeDoc.verificationRemarks}
                    </p>
                  </div>
                )}

                {activeDoc.rejectionReason && (
                  <div>
                    <label className="text-xs text-rose-600 font-semibold block">Rejection Reason</label>
                    <p className="text-xs text-rose-800 bg-rose-50 p-2 rounded border border-rose-200">
                      {activeDoc.rejectionReason}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-500 block">Issue Date</label>
                    <p className="text-sm font-medium text-slate-900">{activeDoc.issueDate || '—'}</p>
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 block">Expiry Date</label>
                    <p className="text-sm font-medium text-slate-900">
                      {activeDoc.hasExpiry ? activeDoc.expiryDate || 'Not specified' : 'Permanent (No Expiry)'}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-500 block">Uploaded By</label>
                  <p className="text-sm font-medium text-slate-900">
                    {activeDoc.uploadedByName || 'HR Staff'} ({activeDoc.uploadedByRole}) on{' '}
                    {formatDate(activeDoc.createdAt)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'versions' && (
            <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Version Timeline (Audit Trail)
                </h4>
                <span className="text-xs text-slate-500">
                  Total Versions: {versions.length || activeDoc.currentVersionNumber || 1}
                </span>
              </div>

              <div className="space-y-4">
                {versions.length > 0 ? (
                  versions.map((v) => (
                    <div
                      key={v.id}
                      className={`p-4 rounded-lg border flex items-start justify-between ${
                        v.versionNumber === activeDoc.currentVersionNumber
                          ? 'border-sky-300 bg-sky-50/50'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            v.versionNumber === activeDoc.currentVersionNumber
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          v{v.versionNumber}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-slate-900">
                              {v.fileName || `Version ${v.versionNumber}`}
                            </span>
                            {v.versionNumber === activeDoc.currentVersionNumber && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-100 text-sky-800 border border-sky-200">
                                Current Active Version
                              </span>
                            )}
                            {v.hasStoredFile === false && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-800 border border-amber-200">
                                No file bytes stored
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 mt-1">
                            {v.changeReason || 'Document updated'}
                          </p>
                          <div className="flex items-center gap-3 text-xs text-slate-400 mt-2 flex-wrap">
                            <span>Uploaded by: {v.uploadedByName || 'System'}</span>
                            <span>•</span>
                            <span>{new Date(v.createdAt).toLocaleString()}</span>
                            <span>•</span>
                            <span>{formatDocumentFileSize(v.fileSizeBytes)}</span>
                            {v.fileMimeType && (
                              <>
                                <span>•</span>
                                <span className="font-mono">{v.fileMimeType}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {v.hasStoredFile !== false && (
                        <button
                          type="button"
                          onClick={() => handleDownloadStoredFile(v.versionNumber, v.fileName)}
                          className="p-2 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded transition-colors"
                          title="Download this version"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="p-4 rounded border border-slate-200 bg-slate-50 text-xs text-slate-600">
                    Version {activeDoc.currentVersionNumber || 1} is currently active.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-xs text-slate-500">
          <div>
            Record ID: <span className="font-mono">{activeDoc.id}</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
