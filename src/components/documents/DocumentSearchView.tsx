import React, { useState } from 'react';
import { Search, Filter, FileText, Download, Eye, RefreshCw } from 'lucide-react';
import { EmployeeDocument, DocumentCategory } from '../../types/document';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { downloadDocumentFile } from './documentDownload.ts';
import { useAuth } from '../../context/AuthContext.tsx';

interface DocumentSearchViewProps {
  categories: DocumentCategory[];
}

export const DocumentSearchView: React.FC<DocumentSearchViewProps> = ({ categories }) => {
  const { authFetch } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('');
  const [confidentialityLevel, setConfidentialityLevel] = useState('');
  const [results, setResults] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setHasSearched(true);

    const params = new URLSearchParams();
    if (searchTerm) params.append('search', searchTerm);
    if (categoryCode) params.append('categoryCode', categoryCode);
    if (verificationStatus) params.append('verificationStatus', verificationStatus);
    if (confidentialityLevel) params.append('confidentialityLevel', confidentialityLevel);

    authFetch(`/api/documents?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setResults(Array.isArray(data) ? data : []))
      .catch((err) => console.error('Error searching documents:', err))
      .finally(() => setLoading(false));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">Deep Parametric Document Search</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Search across document titles, employee codes, CNIC numbers, issuing authorities, and business reference IDs.
        </p>

        <form onSubmit={handleSearch} className="mt-4 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by keywords, employee name, reference, or CNIC..."
                className="w-full pl-9 pr-4 py-2.5 text-xs rounded-lg border border-slate-300 focus:outline-sky-600 bg-white"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
            >
              <Search className="w-4 h-4" /> Search
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={categoryCode}
              onChange={(e) => setCategoryCode(e.target.value)}
              className="text-xs rounded border border-slate-200 p-2 bg-slate-50 text-slate-700"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.categoryCode} value={c.categoryCode}>
                  {c.categoryName}
                </option>
              ))}
            </select>

            <select
              value={verificationStatus}
              onChange={(e) => setVerificationStatus(e.target.value)}
              className="text-xs rounded border border-slate-200 p-2 bg-slate-50 text-slate-700"
            >
              <option value="">All Verification Statuses</option>
              <option value="VERIFIED">Verified</option>
              <option value="PENDING">Pending Verification</option>
              <option value="REJECTED">Rejected</option>
            </select>

            <select
              value={confidentialityLevel}
              onChange={(e) => setConfidentialityLevel(e.target.value)}
              className="text-xs rounded border border-slate-200 p-2 bg-slate-50 text-slate-700"
            >
              <option value="">All Confidentiality Levels</option>
              <option value="NORMAL">Normal</option>
              <option value="CONFIDENTIAL">Confidential</option>
              <option value="HIGHLY_CONFIDENTIAL">Highly Confidential</option>
              <option value="RESTRICTED">Restricted</option>
            </select>
          </div>
        </form>
      </div>

      {/* Results */}
      {loading ? (
        <div className="py-12 text-center text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-sky-600 mb-2" />
          Searching repository...
        </div>
      ) : hasSearched && results.length === 0 ? (
        <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-400">
          No matching records found.
        </div>
      ) : results.length > 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
            Found {results.length} Document Records
          </div>
          <div className="divide-y divide-slate-100">
            {results.map((doc) => (
              <div key={doc.id} className="p-4 hover:bg-slate-50/80 flex items-center justify-between transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 mt-0.5 border border-sky-100">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <h4
                      className="font-bold text-slate-900 text-xs hover:text-sky-600 cursor-pointer"
                      onClick={() => setPreviewDoc(doc)}
                    >
                      {doc.documentTitle}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Ref: <span className="font-mono">{doc.documentReference}</span> • {doc.documentType} • {doc.categoryName || doc.categoryCode}
                    </p>
                    <p className="text-[11px] text-slate-600 mt-1">
                      Employee: <strong>{doc.employeeName}</strong> ({doc.employeeCode}) • {doc.departmentName}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] px-2 py-0.5 rounded font-mono uppercase bg-slate-100 text-slate-700 border border-slate-200">
                    {doc.confidentialityLevel}
                  </span>
                  <button
                    onClick={() => setPreviewDoc(doc)}
                    className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-sky-50 rounded"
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
                    className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded"
                    title={doc.hasStoredFile === false ? 'File missing — click to open and upload a fresh copy' : 'Download'}
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal
          document={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onDocumentUpdated={(updated) => {
            setResults((prev) => prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
          }}
        />
      )}
    </div>
  );
};
