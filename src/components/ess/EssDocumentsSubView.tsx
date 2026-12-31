import React, { useState, useEffect } from 'react';
import {
  FileText,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  Plus,
  X,
  Send,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

export const EssDocumentsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, language } = useEss();

  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  // Upload form
  const [documentName, setDocumentName] = useState('');
  const [documentType, setDocumentType] = useState('CNIC');
  const [fileUrl, setFileUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isUrdu = language === 'ur';

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/documents?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/documents';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setDocuments(json.documents || []);
      }
    } catch (err) {
      console.error('Failed to load employee documents:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [selectedEmployeeId]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentName.trim() || !fileUrl.trim()) {
      setFeedback({ type: 'error', message: 'Document title and file URL are required.' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);

      const res = await authFetch('/api/ess/documents/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          documentName,
          documentType,
          fileUrl,
          notes,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'Document uploaded successfully! It is now pending verification by HR Operations.',
        });
        await fetchDocuments();
        setTimeout(() => {
          setIsUploadModalOpen(false);
          setFeedback(null);
          setDocumentName('');
          setFileUrl('');
          setNotes('');
        }, 2000);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to upload document.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isUrdu ? 'میرے دستاویزات اور اسناد' : 'My Documents & Digital Records'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            View authorized employment contracts, service letters, and upload requested certificates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsUploadModalOpen(true)}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Upload className="w-4 h-4" />
          <span>{isUrdu ? 'دستاویز اپلوڈ کریں' : 'Upload Document'}</span>
        </button>
      </div>

      {/* Documents Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            <span>Digital Repository</span>
          </h3>
          <span className="text-xs text-slate-500">{documents.length} documents</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Document Title</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Verification Status</th>
                <th className="py-3 px-4">Notes / Remarks</th>
                <th className="py-3 px-4">Upload Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading documents...</span>
                  </td>
                </tr>
              ) : documents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No documents uploaded yet. Click "Upload Document" to provide your certificates or identification.
                  </td>
                </tr>
              ) : (
                documents.map((doc: any) => {
                  const statusColors: Record<string, string> = {
                    VERIFIED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
                    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
                  };

                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span>{doc.documentName}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {doc.documentType}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusColors[doc.verificationStatus] || 'bg-slate-50 text-slate-700'}`}>
                          {doc.verificationStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={doc.notes}>
                        {doc.notes || '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {formatDate(doc.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {doc.fileUrl && (
                          <a
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold transition-colors inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download</span>
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Upload Document */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-indigo-600" />
                <span>Upload Document for HR Verification</span>
              </h3>
              <button
                onClick={() => setIsUploadModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpload} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Document Category *</label>
                <select
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="CNIC">National Identity Card (CNIC / Smart Card)</option>
                  <option value="EDUCATION">Degree / Educational Certificate</option>
                  <option value="EXPERIENCE">Previous Experience Certificate</option>
                  <option value="DRIVING_LICENSE">Driving License</option>
                  <option value="MEDICAL">Medical Fitness Certificate</option>
                  <option value="TRAINING">Professional Training Certificate</option>
                  <option value="OTHER">Other HR-Requested Document</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  value={documentName}
                  onChange={(e) => setDocumentName(e.target.value)}
                  placeholder="e.g. Updated CNIC Front & Back 2026"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">File URL / Storage Link *</label>
                <input
                  type="text"
                  required
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  placeholder="https://... or /assets/documents/..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Employee Remarks</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any context or notes for the HR verification team..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{feedback.message}</span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Uploading...' : 'Submit Document'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
