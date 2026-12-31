import React, { useState, useEffect } from 'react';
import {
  FileCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Eye,
  AlertCircle,
  RefreshCw,
  User,
  Shield,
  FileText,
} from 'lucide-react';
import { EmployeeDocument } from '../../types/document';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { formatDate } from '../../utils/dateUtils.ts';

export const DocumentVerificationQueueView: React.FC = () => {
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDoc, setSelectedDoc] = useState<EmployeeDocument | null>(null);
  const [actionType, setActionType] = useState<'VERIFY' | 'REJECT' | null>(null);
  const [verificationRemarks, setVerificationRemarks] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [isOriginalVerified, setIsOriginalVerified] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);

  const fetchQueue = () => {
    setLoading(true);
    fetch('/api/documents?verificationStatus=PENDING')
      .then((res) => res.json())
      .then((data) => {
        setDocuments(Array.isArray(data) ? data : []);
      })
      .catch((err) => console.error('Error fetching verification queue:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  const handleDecision = async (doc: EmployeeDocument, type: 'VERIFY' | 'REJECT') => {
    setSelectedDoc(doc);
    setActionType(type);
    setVerificationRemarks('');
    setRejectionReason('');
    setIsOriginalVerified(true);
  };

  const submitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || !actionType) return;

    if (actionType === 'REJECT' && !rejectionReason.trim()) {
      alert('Please specify a rejection reason.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/documents/${selectedDoc.id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationStatus: actionType === 'VERIFY' ? 'VERIFIED' : 'REJECTED',
          verificationRemarks: verificationRemarks || (actionType === 'VERIFY' ? 'Document verified and approved by HR' : ''),
          rejectionReason: actionType === 'REJECT' ? rejectionReason : null,
          isOriginalVerified: actionType === 'VERIFY' ? isOriginalVerified : false,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to update verification status');
      }

      setSelectedDoc(null);
      setActionType(null);
      fetchQueue();
    } catch (err: any) {
      alert(err.message || 'Error processing verification');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
              HR Review Queue
            </span>
            <span className="text-xs text-slate-500">Unverified & ESS Submissions</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Document Verification Queue</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Review uploaded employee credentials, identity documents, and utility bills. Authenticate original copies and approve for official record.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
            {documents.length} Pending Approval
          </div>
          <button
            onClick={fetchQueue}
            className="p-2 border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
            title="Refresh Queue"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Queue List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-3 px-4">Ref #</th>
                <th className="py-3 px-4">Document Title & Category</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Uploaded By / Date</th>
                <th className="py-3 px-4">Doc #</th>
                <th className="py-3 px-4">Classification</th>
                <th className="py-3 px-4 text-right">Review Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-amber-600 mb-2" />
                    Loading verification queue...
                  </td>
                </tr>
              ) : documents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
                    <p className="text-sm font-semibold text-slate-700">Verification Queue Clear!</p>
                    <p className="text-xs text-slate-500 mt-0.5">All uploaded employee documents have been reviewed and verified.</p>
                  </td>
                </tr>
              ) : (
                documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-slate-700">
                      {doc.documentReference}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-start gap-2">
                        <FileText className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <p
                            className="font-semibold text-slate-900 hover:text-sky-600 cursor-pointer"
                            onClick={() => setPreviewDoc(doc)}
                          >
                            {doc.documentTitle}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {doc.documentType} • {doc.categoryName || doc.categoryCode}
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
                    <td className="py-3 px-4 text-slate-600">
                      <p>{doc.uploadedByName || 'HR Staff'} ({doc.uploadedByRole})</p>
                      <p className="text-[11px] text-slate-400 font-mono">
                        {formatDate(doc.createdAt)}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">{doc.maskedDocumentNumber || '—'}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-slate-100 text-slate-700 border-slate-200">
                        {doc.confidentialityLevel}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-sky-50 rounded transition-colors"
                          title="Preview"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDecision(doc, 'VERIFY')}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-medium transition-colors shadow-2xs flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verify
                        </button>
                        <button
                          onClick={() => handleDecision(doc, 'REJECT')}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded font-medium transition-colors flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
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

      {/* Decision Modal */}
      {selectedDoc && actionType && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in-50 duration-200">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                    actionType === 'VERIFY' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {actionType === 'VERIFY' ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 text-base">
                    {actionType === 'VERIFY' ? 'Verify & Authenticate Document' : 'Reject Document Submission'}
                  </h3>
                  <p className="text-xs text-slate-500">Record: {selectedDoc.documentTitle}</p>
                </div>
              </div>
              <button onClick={() => setSelectedDoc(null)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded">
                &times;
              </button>
            </div>

            <form onSubmit={submitDecision} className="p-6 space-y-4">
              <div className="bg-slate-50 p-3 rounded border border-slate-200 text-xs">
                <p>
                  <strong>Employee:</strong> {selectedDoc.employeeName} ({selectedDoc.employeeCode})
                </p>
                <p className="mt-1">
                  <strong>Document Type:</strong> {selectedDoc.documentType} ({selectedDoc.categoryName})
                </p>
              </div>

              {actionType === 'VERIFY' ? (
                <>
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800">
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={isOriginalVerified}
                        onChange={(e) => setIsOriginalVerified(e.target.checked)}
                        className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                      />
                      Original Hardcopy Verified by HR Officer
                    </label>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Verification Remarks / Certification Note
                    </label>
                    <textarea
                      value={verificationRemarks}
                      onChange={(e) => setVerificationRemarks(e.target.value)}
                      rows={3}
                      className="w-full text-xs rounded border border-slate-300 p-2 focus:outline-emerald-600"
                      placeholder="e.g. Scanned copy matches NADRA SNIC original presented at HR desk."
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="text-xs font-semibold text-rose-700 block mb-1">
                    Reason for Rejection <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    rows={3}
                    className="w-full text-xs rounded border border-rose-300 p-2 focus:outline-rose-600 bg-rose-50/30"
                    placeholder="e.g. Scanned image is blurred and unreadable; please re-upload clear color scan of both sides."
                    required
                  />
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedDoc(null)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-5 py-2 text-white rounded text-xs font-semibold transition-colors shadow-xs ${
                    actionType === 'VERIFY' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {submitting ? 'Updating...' : actionType === 'VERIFY' ? 'Confirm Verification' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal
          document={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onVerify={(doc) => {
            setPreviewDoc(null);
            handleDecision(doc, 'VERIFY');
          }}
        />
      )}
    </div>
  );
};
