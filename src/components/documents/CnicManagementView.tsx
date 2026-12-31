import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Search,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Shield,
  Download,
  Upload,
  RefreshCw,
  ExternalLink,
  UserCheck,
} from 'lucide-react';
import { EmployeeDocument } from '../../types/document';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { downloadDocumentFile } from './documentDownload.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

interface CnicManagementViewProps {
  onOpenUpload: () => void;
}

export const CnicManagementView: React.FC<CnicManagementViewProps> = ({ onOpenUpload }) => {
  const { authFetch } = useAuth();
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [revealedNumbers, setRevealedNumbers] = useState<Record<string, boolean>>({});
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);

  const fetchCnicDocs = () => {
    setLoading(true);
    authFetch('/api/documents?categoryCode=IDENTITY')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        setDocuments(Array.isArray(data) ? data : []);
      })
      .catch((err) => console.error('Error fetching CNIC documents:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchCnicDocs();
  }, []);

  const toggleReveal = (id: string) => {
    setRevealedNumbers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredDocs = documents.filter((doc) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      doc.documentTitle?.toLowerCase().includes(term) ||
      doc.documentNumber?.toLowerCase().includes(term) ||
      doc.employeeName?.toLowerCase().includes(term) ||
      doc.employeeCode?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
              National Identity Compliance
            </span>
            <span className="text-xs text-slate-500">NADRA Smart CNIC & Passport Records</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">CNIC & National Identity Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Synchronized with Employee Master & NADRA identity records. 13-digit CNIC format (XXXXX-XXXXXXX-X) with strict privacy masking.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Card / Table Switcher */}
          <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
            <button
              onClick={() => setViewMode('cards')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                viewMode === 'cards'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Smart Cards
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              List View
            </button>
          </div>

          <button
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-colors shadow-xs"
          >
            <Upload className="w-4 h-4" />
            Upload New CNIC
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Employee, CNIC number, or reference..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-300 focus:outline-emerald-600 bg-white"
          />
        </div>

        <button
          onClick={fetchCnicDocs}
          className="p-2 border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
          title="Refresh CNIC List"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Content Rendering */}
      {loading ? (
        <div className="py-16 text-center text-slate-400">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-emerald-600 mb-2" />
          Loading CNIC records from repository...
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="bg-white p-12 rounded-xl border border-slate-200 text-center text-slate-400">
          <CreditCard className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No CNIC documents found</p>
          <p className="text-xs text-slate-500 mt-1">Upload employee CNIC scanned records or search with different terms.</p>
        </div>
      ) : viewMode === 'cards' ? (
        /* Pakistani Smart CNIC Cards Presentation */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredDocs.map((doc) => {
            const isRevealed = revealedNumbers[doc.id];
            const days = doc.daysToExpiry;
            const isExpired = days !== null && days !== undefined && days < 0;
            const isExpiringSoon = days !== null && days !== undefined && days >= 0 && days <= 60;

            return (
              <div
                key={doc.id}
                className="rounded-xl border border-emerald-900/20 bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-950 text-white shadow-md overflow-hidden relative flex flex-col justify-between"
              >
                {/* Security background watermarks */}
                <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:16px_16px] opacity-10 pointer-events-none" />

                {/* Card Top / Header */}
                <div className="p-4 border-b border-emerald-700/40 relative z-10">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] uppercase font-bold tracking-widest text-emerald-300">
                        ISLAMIC REPUBLIC OF PAKISTAN
                      </p>
                      <p className="text-[9px] text-emerald-200/80 font-medium">
                        National Database and Registration Authority (NADRA)
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {doc.verificationStatus === 'VERIFIED' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-400/20 text-emerald-200 border border-emerald-400/40 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-300" /> NADRA Verified
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-400/20 text-amber-200 border border-amber-400/40 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-amber-300" /> Unverified
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-4 space-y-3 relative z-10">
                  <div className="flex items-start gap-4">
                    {/* Simulated Chip & Avatar */}
                    <div className="flex flex-col items-center gap-2 shrink-0">
                      <div className="w-12 h-9 rounded bg-gradient-to-tr from-amber-300 to-yellow-100 border border-amber-400 flex items-center justify-center text-[10px] font-mono text-amber-900 shadow-inner">
                        CHIP
                      </div>
                      <div className="w-14 h-16 rounded bg-emerald-950/70 border border-emerald-600/40 flex items-center justify-center text-xs font-bold text-emerald-300">
                        {doc.employeeName?.slice(0, 2).toUpperCase() || 'ID'}
                      </div>
                    </div>

                    {/* Employee Details */}
                    <div className="flex-1 min-w-0">
                      <div>
                        <span className="text-[10px] uppercase text-emerald-300/80 block">Name</span>
                        <p className="text-sm font-bold text-white truncate">{doc.employeeName}</p>
                      </div>

                      <div className="mt-1">
                        <span className="text-[10px] uppercase text-emerald-300/80 block">Employee Code & Dept</span>
                        <p className="text-xs text-emerald-100 font-mono">
                          {doc.employeeCode} • {doc.departmentName}
                        </p>
                      </div>

                      <div className="mt-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase text-emerald-300/80">Identity Number (CNIC)</span>
                          <button
                            onClick={() => toggleReveal(doc.id)}
                            className="text-emerald-300 hover:text-white flex items-center gap-1 text-[10px]"
                            title="Reveal / Mask full number"
                          >
                            {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            {isRevealed ? 'Hide' : 'Reveal'}
                          </button>
                        </div>
                        <p className="text-sm font-mono font-bold tracking-wider text-amber-300">
                          {isRevealed ? doc.documentNumber || '—' : doc.maskedDocumentNumber || '—'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Dates Row */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-emerald-700/40 text-[11px]">
                    <div>
                      <span className="text-emerald-300/80 text-[10px] block">Date of Issue</span>
                      <span className="font-mono">{doc.issueDate || '—'}</span>
                    </div>
                    <div>
                      <span className="text-emerald-300/80 text-[10px] block">Date of Expiry</span>
                      <span
                        className={`font-mono font-bold ${
                          isExpired
                            ? 'text-rose-300'
                            : isExpiringSoon
                            ? 'text-amber-300'
                            : 'text-emerald-200'
                        }`}
                      >
                        {doc.expiryDate ? formatDate(doc.expiryDate) : 'Lifetime'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Footer / Actions */}
                <div className="px-4 py-2.5 bg-emerald-950/80 border-t border-emerald-700/40 flex items-center justify-between relative z-10 text-xs">
                  <span className="font-mono text-[11px] text-emerald-400">
                    {doc.documentReference || 'REF-N/A'}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPreviewDoc(doc)}
                      className="px-2.5 py-1 bg-emerald-800/80 hover:bg-emerald-700 text-white rounded text-xs font-medium transition-colors flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> Preview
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
                      className="p-1 text-emerald-300 hover:text-white rounded"
                      title={doc.hasStoredFile === false ? 'File missing — click to open and upload a fresh copy' : 'Download copy'}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List / Table Mode */
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="py-3 px-4">Ref #</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">CNIC Number</th>
                  <th className="py-3 px-4">Issuing Authority</th>
                  <th className="py-3 px-4">Issue Date</th>
                  <th className="py-3 px-4">Expiry Date</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDocs.map((doc) => {
                  const isRevealed = revealedNumbers[doc.id];
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-mono font-medium text-slate-700">
                        {doc.documentReference}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{doc.employeeName}</p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {doc.employeeCode} • {doc.departmentName}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono font-medium">
                        <div className="flex items-center gap-1.5">
                          <span>{isRevealed ? doc.documentNumber : doc.maskedDocumentNumber}</span>
                          <button
                            onClick={() => toggleReveal(doc.id)}
                            className="text-slate-400 hover:text-slate-600 p-0.5 rounded"
                          >
                            {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{doc.issuingAuthority || 'NADRA'}</td>
                      <td className="py-3 px-4 text-slate-600">{doc.issueDate || '—'}</td>
                      <td className="py-3 px-4">
                        {doc.hasExpiry && doc.expiryDate ? (
                          <span
                            className={`font-semibold ${
                              doc.expiryState === 'EXPIRED'
                                ? 'text-rose-600'
                                : doc.expiryState === 'EXPIRING_SOON'
                                ? 'text-amber-600'
                                : 'text-slate-700'
                            }`}
                          >
                            {formatDate(doc.expiryDate)}
                          </span>
                        ) : (
                          <span className="text-slate-400">Permanent</span>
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
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-medium transition-colors"
                        >
                          View Card
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal
          document={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onDocumentUpdated={() => fetchCnicDocs()}
        />
      )}
    </div>
  );
};
