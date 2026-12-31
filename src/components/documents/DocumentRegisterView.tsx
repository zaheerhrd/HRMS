import React, { useState, useEffect } from 'react';
import {
  FileText,
  Search,
  Filter,
  Download,
  Eye,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  History,
  FileCheck,
  Upload,
  Sparkles,
  RefreshCw,
  EyeOff,
} from 'lucide-react';
import { EmployeeDocument, DocumentCategory } from '../../types/document';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { downloadDocumentFile } from './documentDownload.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

interface DocumentRegisterViewProps {
  categories: DocumentCategory[];
  onOpenUpload: () => void;
  onOpenGenerateLetter: () => void;
}

export const DocumentRegisterView: React.FC<DocumentRegisterViewProps> = ({
  categories,
  onOpenUpload,
  onOpenGenerateLetter,
}) => {
  const { authFetch } = useAuth();
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedVerification, setSelectedVerification] = useState('');
  const [selectedConfidentiality, setSelectedConfidentiality] = useState('');
  const [selectedExpiryState, setSelectedExpiryState] = useState('');
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);
  const [revealedNumbers, setRevealedNumbers] = useState<Record<string, boolean>>({});

  const fetchDocuments = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (selectedCategory) params.append('categoryCode', selectedCategory);
    if (selectedVerification) params.append('verificationStatus', selectedVerification);
    if (selectedConfidentiality) params.append('confidentialityLevel', selectedConfidentiality);
    if (selectedExpiryState) params.append('expiryState', selectedExpiryState);

    authFetch(`/api/documents?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        setDocuments(Array.isArray(data) ? data : []);
      })
      .catch((err) => console.error('Error fetching documents:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDocuments();
  }, [selectedCategory, selectedVerification, selectedConfidentiality, selectedExpiryState]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchDocuments();
  };

  const toggleRevealNumber = (id: string) => {
    setRevealedNumbers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getConfidentialityBadge = (level: string) => {
    switch (level) {
      case 'RESTRICTED':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'HIGHLY_CONFIDENTIAL':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'CONFIDENTIAL':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  const getVerificationBadge = (status: string) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Verified
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3 h-3 text-rose-600" /> Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3 text-amber-600" /> Pending
          </span>
        );
    }
  };

  const getExpiryBadge = (doc: EmployeeDocument) => {
    if (!doc.hasExpiry || !doc.expiryDate) {
      return <span className="text-slate-400 text-xs">Permanent</span>;
    }
    const days = doc.daysToExpiry ?? 0;
    if (days < 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-200">
          <AlertTriangle className="w-3 h-3" /> Expired ({Math.abs(days)}d ago)
        </span>
      );
    }
    if (days <= 30) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
          <Clock className="w-3 h-3" /> {days}d left
        </span>
      );
    }
    return (
      <span className="text-xs text-slate-600">
        Expires: {formatDate(doc.expiryDate)}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Search and Filter Header */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="relative w-full sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference, title, CNIC, employee name..."
              className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-300 focus:outline-sky-600 bg-white"
            />
          </form>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              onClick={fetchDocuments}
              className="p-2 border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
              title="Refresh Register"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onOpenGenerateLetter}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-medium transition-colors shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              Generate Letter
            </button>
            <button
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold transition-colors shadow-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Record
            </button>
          </div>
        </div>

        {/* Filters row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="text-xs rounded border border-slate-200 p-1.5 bg-slate-50 text-slate-700"
          >
            <option value="">All Categories ({categories.length})</option>
            {categories.map((c) => (
              <option key={c.categoryCode} value={c.categoryCode}>
                {c.categoryName}
              </option>
            ))}
          </select>

          <select
            value={selectedVerification}
            onChange={(e) => setSelectedVerification(e.target.value)}
            className="text-xs rounded border border-slate-200 p-1.5 bg-slate-50 text-slate-700"
          >
            <option value="">All Verification Statuses</option>
            <option value="VERIFIED">Verified</option>
            <option value="PENDING">Pending Verification</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <select
            value={selectedConfidentiality}
            onChange={(e) => setSelectedConfidentiality(e.target.value)}
            className="text-xs rounded border border-slate-200 p-1.5 bg-slate-50 text-slate-700"
          >
            <option value="">All Confidentiality</option>
            <option value="NORMAL">Normal</option>
            <option value="CONFIDENTIAL">Confidential</option>
            <option value="HIGHLY_CONFIDENTIAL">Highly Confidential</option>
            <option value="RESTRICTED">Restricted</option>
          </select>

          <select
            value={selectedExpiryState}
            onChange={(e) => setSelectedExpiryState(e.target.value)}
            className="text-xs rounded border border-slate-200 p-1.5 bg-slate-50 text-slate-700"
          >
            <option value="">All Expiry States</option>
            <option value="VALID">Valid / Active</option>
            <option value="EXPIRING_SOON">Expiring Soon (&le;30d)</option>
            <option value="EXPIRED">Already Expired</option>
            <option value="NO_EXPIRY">Permanent (No Expiry)</option>
          </select>
        </div>
      </div>

      {/* Main Documents Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-3 px-4">Ref #</th>
                <th className="py-3 px-4">Document Title & Type</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Document / CNIC #</th>
                <th className="py-3 px-4">Classification</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4">Expiry Horizon</th>
                <th className="py-3 px-4 text-center">Version</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-sky-600 mb-2" />
                    Loading documents register...
                  </td>
                </tr>
              ) : documents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No documents matching the specified criteria.
                  </td>
                </tr>
              ) : (
                documents.map((doc) => {
                  const isRevealed = revealedNumbers[doc.id];
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Ref */}
                      <td className="py-3 px-4 font-mono font-medium text-slate-700">
                        {doc.documentReference || '—'}
                      </td>

                      {/* Title & Type */}
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2">
                          <FileText className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-semibold text-slate-900 hover:text-sky-600 cursor-pointer" onClick={() => setPreviewDoc(doc)}>
                              {doc.documentTitle}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {doc.documentType} • {doc.categoryName || doc.categoryCode}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Employee */}
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{doc.employeeName}</p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {doc.employeeCode} • {doc.departmentName}
                        </p>
                      </td>

                      {/* Document # */}
                      <td className="py-3 px-4 font-mono">
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-800">
                            {isRevealed ? doc.documentNumber || '—' : doc.maskedDocumentNumber || '—'}
                          </span>
                          {doc.documentNumber && (
                            <button
                              onClick={() => toggleRevealNumber(doc.id)}
                              className="text-slate-400 hover:text-slate-600 p-0.5 rounded"
                              title={isRevealed ? 'Mask number' : 'Reveal number'}
                            >
                              {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Classification */}
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getConfidentialityBadge(
                            doc.confidentialityLevel
                          )}`}
                        >
                          {doc.confidentialityLevel.replace('_', ' ')}
                        </span>
                      </td>

                      {/* Verification */}
                      <td className="py-3 px-4">{getVerificationBadge(doc.verificationStatus)}</td>

                      {/* Expiry */}
                      <td className="py-3 px-4">{getExpiryBadge(doc)}</td>

                      {/* Version */}
                      <td className="py-3 px-4 text-center">
                        <span className="font-mono text-xs px-2 py-0.5 bg-slate-100 rounded text-slate-700 border border-slate-200">
                          v{doc.currentVersionNumber}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setPreviewDoc(doc)}
                            className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-sky-50 rounded transition-colors"
                            title="Preview Document"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (doc.hasStoredFile === false) {
                                setPreviewDoc(doc);
                                return;
                              }
                              const res = await downloadDocumentFile(authFetch, doc.id, doc.fileName || doc.documentTitle, {
                                fallbackUrl: doc.fileUrl,
                              });
                              if (!res.ok) setPreviewDoc(doc);
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded transition-colors"
                            title={doc.hasStoredFile === false ? 'File missing — click to open and upload a fresh copy' : 'Download Record'}
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>Showing {documents.length} document records in digital archive</span>
          <span>Security: Confidentiality inheritance enabled</span>
        </div>
      </div>

      {/* Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal
          document={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onVerify={() => {
            setPreviewDoc(null);
            fetchDocuments();
          }}
          onDocumentUpdated={() => {
            fetchDocuments();
          }}
        />
      )}
    </div>
  );
};
