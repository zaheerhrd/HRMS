import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  Sparkles,
  Search,
  FileText,
  Printer,
  Download,
  Eye,
  CheckCircle2,
  Clock,
  RefreshCw,
  Award,
  TrendingUp,
  AlertOctagon,
  Building,
} from 'lucide-react';
import { EmployeeDocument } from '../../types/document';
import { DocumentPreviewModal } from './DocumentPreviewModal';

interface OfficialLettersViewProps {
  onOpenGenerateLetter: () => void;
}

export const OfficialLettersView: React.FC<OfficialLettersViewProps> = ({ onOpenGenerateLetter }) => {
  const { authFetch } = useAuth();
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);

  const fetchLetters = () => {
    setLoading(true);
    authFetch('/api/documents')
      .then((res) => res.json())
      .then((data) => {
        const all: EmployeeDocument[] = Array.isArray(data) ? data : [];
        // Filter for letters (Appointment, Increment, Promotion, Transfer, Warning, Experience)
        const letterTypes = [
          'Appointment Letter',
          'Increment Letter',
          'Promotion Order',
          'Transfer Letter',
          'Warning Letter',
          'Show Cause Notice',
          'Experience Certificate',
        ];
        const lettersOnly = all.filter(
          (d) =>
            letterTypes.some((t) => d.documentType?.includes(t) || d.documentTitle?.includes(t)) ||
            d.documentReference?.startsWith('LTR-')
        );
        setDocuments(lettersOnly);
      })
      .catch((err) => console.error('Error fetching official letters:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchLetters();
  }, []);

  const filteredDocs = documents.filter((doc) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      doc.documentTitle?.toLowerCase().includes(term) ||
      doc.documentReference?.toLowerCase().includes(term) ||
      doc.employeeName?.toLowerCase().includes(term) ||
      doc.employeeCode?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header Studio */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-purple-50 text-purple-800 border border-purple-200">
              Official Document Generation Engine
            </span>
            <span className="text-xs text-slate-500">CPI Legal & Executive Letters</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Official Letters & Certificates Generator</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pre-approved letterhead templates with automated Employee Master variable injection, tracking, and instant repository archival.
          </p>
        </div>

        <button
          onClick={onOpenGenerateLetter}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors shadow-xs"
        >
          <Sparkles className="w-4 h-4 text-sky-400" />
          Generate New Official Letter
        </button>
      </div>

      {/* Available Templates Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { icon: Building, title: 'Appointment', desc: 'New hire terms' },
          { icon: TrendingUp, title: 'Increment', desc: 'Salary revisions' },
          { icon: Award, title: 'Promotion', desc: 'Role elevation' },
          { icon: FileText, title: 'Transfer', desc: 'Internal posting' },
          { icon: AlertOctagon, title: 'Warning', desc: 'Conduct notices' },
          { icon: CheckCircle2, title: 'Experience', desc: 'Service certs' },
        ].map((item, idx) => (
          <div
            key={idx}
            onClick={onOpenGenerateLetter}
            className="p-3.5 rounded-lg border border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/30 transition-all cursor-pointer flex flex-col items-center text-center group"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-sky-100 group-hover:text-sky-700 text-slate-600 flex items-center justify-center mb-2 transition-colors">
              <item.icon className="w-4 h-4" />
            </div>
            <p className="text-xs font-bold text-slate-900">{item.title}</p>
            <p className="text-[10px] text-slate-500">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Search and Table */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search issued letters by reference, employee, title..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-300 focus:outline-sky-600 bg-white"
          />
        </div>

        <button
          onClick={fetchLetters}
          className="p-2 border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
          title="Refresh Letters"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-3 px-4">Letter Ref #</th>
                <th className="py-3 px-4">Letter Title & Type</th>
                <th className="py-3 px-4">Recipient Employee</th>
                <th className="py-3 px-4">Issuing Authority</th>
                <th className="py-3 px-4">Issue Date</th>
                <th className="py-3 px-4">Classification</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-sky-600 mb-2" />
                    Loading official letters...
                  </td>
                </tr>
              ) : filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No official letters generated yet. Click "Generate New Official Letter" to create one.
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
                        <FileText className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                        <div>
                          <p
                            className="font-semibold text-slate-900 hover:text-purple-600 cursor-pointer"
                            onClick={() => setPreviewDoc(doc)}
                          >
                            {doc.documentTitle}
                          </p>
                          <p className="text-[11px] text-slate-500">{doc.documentType}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{doc.employeeName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {doc.employeeCode} • {doc.departmentName}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{doc.issuingAuthority || 'HR Directorate'}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{doc.issueDate || '—'}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-slate-100 text-slate-700 border-slate-200">
                        {doc.confidentialityLevel}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded text-xs font-medium transition-colors inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Letter
                        </button>
                        <a
                          href={`${doc.fileUrl || `/api/documents/letters/${encodeURIComponent(doc.documentReference || doc.id)}`}?download=1`}
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors inline-flex items-center"
                          title="Download Letter File"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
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
          onDocumentUpdated={(updated) => {
            setPreviewDoc(updated);
            fetchLetters();
          }}
        />
      )}
    </div>
  );
};
