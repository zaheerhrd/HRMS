import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { Modal } from '../common/Modal.tsx';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  FileText,
  Search,
  Filter,
  AlertCircle,
  Clock,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const DocumentVerificationView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string>('ALL');
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Verify / Reject Modal
  const [actingDoc, setActingDoc] = useState<any | null>(null);
  const [actStatus, setActStatus] = useState<string>('VERIFIED');
  const [remarks, setRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchRecords();
  }, [activeCompany]);

  useEffect(() => {
    fetchAllDocuments();
  }, [records, selectedRecordId]);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const res = await authFetch(`/api/onboarding/records${q}`);
      if (res.ok) {
        const data = await res.json();
        setRecords(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAllDocuments = async () => {
    try {
      setLoading(true);
      let targetRecords = records;
      if (selectedRecordId !== 'ALL') {
        targetRecords = records.filter((r) => r.id === selectedRecordId);
      }

      const allDocs: any[] = [];
      for (const rec of targetRecords) {
        const res = await authFetch(`/api/onboarding/records/${rec.id}/documents`);
        if (res.ok) {
          const docs = await res.json();
          docs.forEach((d: any) => {
            allDocs.push({
              ...d,
              candidateName: rec.candidate?.fullName,
              candidateNumber: rec.candidate?.candidateNumber,
              onboardingNumber: rec.onboardingNumber,
            });
          });
        }
      }
      setDocuments(allDocs);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actingDoc) return;
    setIsSubmitting(true);
    try {
      const res = await authFetch(`/api/onboarding/documents/${actingDoc.id}/verify`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: actStatus,
          remarks,
          rejectionReason: actStatus === 'REJECTED' ? remarks : null,
        }),
      });

      if (res.ok) {
        setActingDoc(null);
        setRemarks('');
        fetchAllDocuments();
      } else {
        alert('Failed to update document verification status');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredDocs = documents.filter((d) => {
    if (statusFilter === 'ALL') return true;
    return d.status === statusFilter;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Document Verification Repository</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Audit and approve candidate CNIC, educational transcripts, experience relieving letters, medical certificates, and photographs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-200">
            Total Verifications: {documents.length} Records
          </span>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center gap-3">
        <div className="w-full sm:w-72">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Filter by Candidate / Onboarding</label>
          <select
            value={selectedRecordId}
            onChange={(e) => setSelectedRecordId(e.target.value)}
            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:bg-white"
          >
            <option value="ALL">All Active Onboardings ({records.length})</option>
            {records.map((r) => (
              <option key={r.id} value={r.id}>
                {r.candidate?.fullName} ({r.onboardingNumber})
              </option>
            ))}
          </select>
        </div>

        <div className="w-full sm:w-56">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Verification Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="REQUIRED">REQUIRED</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="UNDER_VERIFICATION">UNDER_VERIFICATION</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="WAIVED">WAIVED</option>
          </select>
        </div>
      </div>

      {/* Grid of Documents */}
      {loading ? (
        <div className="py-16 text-center text-slate-400 text-xs">Loading verification documents...</div>
      ) : filteredDocs.length === 0 ? (
        <div className="py-12 text-center bg-white rounded-xl border border-slate-200">
          <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No Document Verification Records Found</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredDocs.map((doc) => (
            <div
              key={doc.id}
              className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs">{doc.documentTitle}</h4>
                    <span className="font-mono text-[10px] text-slate-400 font-semibold">
                      Type: {doc.documentType}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      doc.status === 'VERIFIED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : doc.status === 'REJECTED'
                        ? 'bg-rose-100 text-rose-800'
                        : doc.status === 'WAIVED'
                        ? 'bg-purple-100 text-purple-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {formatStatusLabel(doc.status)}
                  </span>
                </div>

                <div className="mt-3 p-2.5 bg-slate-50 rounded-lg text-[11px] text-slate-600 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Candidate:</span>
                    <strong className="text-slate-800">{doc.candidateName}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Onboarding Ref:</span>
                    <span className="font-mono text-indigo-700 font-semibold">{doc.onboardingNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Mandatory:</span>
                    <span className={doc.isMandatory ? 'text-amber-700 font-bold' : 'text-slate-500'}>
                      {doc.isMandatory ? 'Yes (Required)' : 'Optional'}
                    </span>
                  </div>
                </div>

                {doc.rejectionReason && (
                  <div className="mt-2 text-[10px] text-rose-700 bg-rose-50 p-2 rounded border border-rose-200">
                    <strong>Rejection Reason:</strong> {doc.rejectionReason}
                  </div>
                )}
                {doc.remarks && !doc.rejectionReason && (
                  <div className="mt-2 text-[10px] text-slate-600 bg-slate-100 p-1.5 rounded">
                    Remarks: {doc.remarks}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActingDoc(doc);
                    setActStatus('VERIFIED');
                    setRemarks('Approved upon satisfactory original document inspection');
                  }}
                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold"
                >
                  Verify
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActingDoc(doc);
                    setActStatus('REJECTED');
                    setRemarks('');
                  }}
                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded text-xs font-semibold"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActingDoc(doc);
                    setActStatus('WAIVED');
                    setRemarks('Waived under authorized exemption');
                  }}
                  className="px-2.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded text-xs font-semibold"
                >
                  Waive...
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Action Modal */}
      <Modal
        isOpen={!!actingDoc}
        onClose={() => setActingDoc(null)}
        title={`Update Verification Status: ${actingDoc?.documentTitle}`}
        maxWidth="md"
      >
        {actingDoc && (
          <form onSubmit={handleUpdateStatus} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">New Verification Status *</label>
              <select
                value={actStatus}
                onChange={(e) => setActStatus(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              >
                <option value="VERIFIED">VERIFIED (Approved)</option>
                <option value="UNDER_VERIFICATION">UNDER_VERIFICATION</option>
                <option value="REJECTED">REJECTED (Requires Re-upload)</option>
                <option value="WAIVED">WAIVED (Authorized Exemption)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {actStatus === 'REJECTED'
                  ? 'Rejection Justification *'
                  : actStatus === 'WAIVED'
                  ? 'Waiver Authorization Justification *'
                  : 'Verification Remarks / Seal Reference'}
              </label>
              <textarea
                rows={3}
                required={actStatus === 'REJECTED' || actStatus === 'WAIVED'}
                placeholder="Provide specific notes, physical registration stamp, or reason..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActingDoc(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : 'Save Verification Status'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
