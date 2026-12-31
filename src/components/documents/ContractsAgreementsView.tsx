import React, { useState, useEffect } from 'react';
import {
  FileText,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Download,
  Eye,
  Plus,
  Sparkles,
  RefreshCw,
  Building,
} from 'lucide-react';
import { EmployeeDocument } from '../../types/document';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { downloadDocumentFile } from './documentDownload.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

interface ContractsAgreementsViewProps {
  onOpenUpload: () => void;
  onOpenGenerateLetter: () => void;
}

export const ContractsAgreementsView: React.FC<ContractsAgreementsViewProps> = ({
  onOpenUpload,
  onOpenGenerateLetter,
}) => {
  const { authFetch } = useAuth();
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);

  const fetchContracts = () => {
    setLoading(true);
    authFetch('/api/documents?categoryCode=EMPLOYMENT')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        setDocuments(Array.isArray(data) ? data : []);
      })
      .catch((err) => console.error('Error fetching contracts:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchContracts();
  }, []);

  const filteredDocs = documents.filter((doc) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      doc.documentTitle?.toLowerCase().includes(term) ||
      doc.documentReference?.toLowerCase().includes(term) ||
      doc.employeeName?.toLowerCase().includes(term) ||
      doc.employeeCode?.toLowerCase().includes(term) ||
      doc.documentType?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-sky-50 text-sky-800 border border-sky-200">
              Legal & Employment Instruments
            </span>
            <span className="text-xs text-slate-500">CPI Contracts, NDAs & Appointments</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Employment Contracts & Agreements</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Binding legal documents governing employment terms, probation periods, non-disclosure agreements, and renewal milestones.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenGenerateLetter}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-medium transition-colors shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            Generate Appointment Letter
          </button>
          <button
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Archive Signed Contract
          </button>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Employee, title, contract reference..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-300 focus:outline-sky-600 bg-white"
          />
        </div>

        <button
          onClick={fetchContracts}
          className="p-2 border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
          title="Refresh Contracts"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Contracts Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-3 px-4">Contract Ref #</th>
                <th className="py-3 px-4">Instrument Title & Type</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Effective Date</th>
                <th className="py-3 px-4">Expiry / Renewal Date</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4">Version</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-sky-600 mb-2" />
                    Loading employment contracts...
                  </td>
                </tr>
              ) : filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No employment contracts or agreements found.
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-slate-700">
                      {doc.documentReference}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-start gap-2">
                        <FileText className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                        <div>
                          <p
                            className="font-semibold text-slate-900 hover:text-sky-600 cursor-pointer"
                            onClick={() => setPreviewDoc(doc)}
                          >
                            {doc.documentTitle}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {doc.documentType} • Ref: {doc.documentNumber || 'N/A'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{doc.employeeName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {doc.employeeCode} • {doc.departmentName}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-mono">{formatDate(doc.effectiveDate || doc.issueDate, '—')}</td>
                    <td className="py-3 px-4">
                      {doc.hasExpiry && doc.expiryDate ? (
                        <div>
                          <span
                            className={`font-semibold font-mono ${
                              doc.expiryState === 'EXPIRED'
                                ? 'text-rose-600'
                                : doc.expiryState === 'EXPIRING_SOON'
                                ? 'text-amber-600'
                                : 'text-slate-700'
                            }`}
                          >
                            {formatDate(doc.expiryDate)}
                          </span>
                          {doc.daysToExpiry !== null && doc.daysToExpiry !== undefined && (
                            <span className="text-[10px] text-slate-400 block">
                              ({doc.daysToExpiry < 0 ? `${Math.abs(doc.daysToExpiry)}d overdue` : `${doc.daysToExpiry}d remaining`})
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 font-medium">Permanent Contract</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {doc.verificationStatus === 'VERIFIED' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock className="w-3 h-3 text-amber-600" /> Pending
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-xs px-2 py-0.5 bg-slate-100 rounded text-slate-700 border border-slate-200">
                        v{doc.currentVersionNumber}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-sky-50 rounded transition-colors"
                          title="Preview Contract"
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
                          title={doc.hasStoredFile === false ? 'File missing — click to open and upload a fresh copy' : 'Download'}
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal
          document={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onDocumentUpdated={() => fetchContracts()}
        />
      )}
    </div>
  );
};
