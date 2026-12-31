import React, { useState, useEffect } from 'react';
import {
  AlertCircle,
  Plus,
  Search,
  Calendar,
  Building2,
  FileText,
  Clock,
  CheckCircle2,
  Loader2,
  Send,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { ComplianceGovernmentNotice } from '../../types/compliance.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface GovernmentNoticesViewProps {
  onOpenAddNotice: () => void;
}

export const GovernmentNoticesView: React.FC<GovernmentNoticesViewProps> = ({ onOpenAddNotice }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [notices, setNotices] = useState<ComplianceGovernmentNotice[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedNoticeForResponse, setSelectedNoticeForResponse] = useState<ComplianceGovernmentNotice | null>(null);

  // Response Form State
  const [responseDetails, setResponseDetails] = useState('');
  const [submissionReference, setSubmissionReference] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchNotices();
  }, [selectedCompanyId]);

  const fetchNotices = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`/api/compliance/notices${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ''}`);
      if (res.ok) {
        const json = await res.json();
        setNotices(json.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRespond = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNoticeForResponse) return;
    try {
      setSubmitting(true);
      const res = await authFetch(`/api/compliance/notices/${selectedNoticeForResponse.id}/respond`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          responseDetails,
          submissionReference,
          status: 'RESPONSE_SUBMITTED',
        }),
      });
      if (res.ok) {
        setSelectedNoticeForResponse(null);
        setResponseDetails('');
        setSubmissionReference('');
        fetchNotices();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = notices.filter((n) => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      n.noticeReferenceNo.toLowerCase().includes(q) ||
      n.issuingAuthority.toLowerCase().includes(q) ||
      n.subject.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Top Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by notice #, authority, or subject..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>
        </div>

        <button
          onClick={onOpenAddNotice}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Log Incoming Regulatory Notice</span>
        </button>
      </div>

      {/* Notices Grid */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
          <p className="text-xs">Loading government notices register...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-slate-700">No active government notices pending</h4>
          <p className="text-xs text-slate-400 mt-1">All regulatory correspondence and replies are up to date.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((notice) => {
            const isOverdue = new Date(notice.responseDueDate) < new Date() && notice.status !== 'RESOLVED' && notice.status !== 'CLOSED';
            return (
              <div
                key={notice.id}
                className="bg-white text-slate-900 p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-indigo-300 transition-all space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-purple-50 text-purple-700 border border-purple-200 uppercase tracking-wider">
                        {formatStatusLabel(notice.noticeType)}
                      </span>
                      <div className="text-[10px] font-mono text-slate-400 mt-1">
                        Ref: {notice.noticeReferenceNo}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                      notice.status === 'RESPONSE_SUBMITTED' || notice.status === 'RESOLVED'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : isOverdue
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}>
                      {formatStatusLabel(notice.status)}
                    </span>
                  </div>

                  <h4 className="font-bold text-sm text-slate-900 leading-snug">
                    {notice.subject}
                  </h4>

                  <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <p>{notice.noticeDescription}</p>
                    {notice.responseDetails && (
                      <div className="mt-2 pt-2 border-t border-slate-200 text-emerald-800 text-[11px]">
                        <strong>Response Submitted:</strong> {notice.responseDetails}
                        {notice.submissionReference && (
                          <span className="block text-slate-500 font-mono mt-0.5">Ref: {notice.submissionReference}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 flex-wrap gap-2">
                  <div>
                    <span className="text-slate-400">Authority:</span>{' '}
                    <span className="font-semibold text-slate-700">{notice.issuingAuthority}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Due:</span>{' '}
                    <span className={`font-bold ${isOverdue ? 'text-rose-600' : 'text-slate-900'}`}>
                      {notice.responseDueDate}
                    </span>
                  </div>
                  {notice.status !== 'RESPONSE_SUBMITTED' && notice.status !== 'RESOLVED' && (
                    <button
                      onClick={() => {
                        setSelectedNoticeForResponse(notice);
                        setResponseDetails(notice.responseDetails || '');
                        setSubmissionReference(notice.submissionReference || '');
                      }}
                      className="px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
                    >
                      Draft Reply
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Response Modal */}
      {selectedNoticeForResponse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white text-slate-900 rounded-2xl shadow-xl max-w-lg w-full p-6 animate-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Submit Reply to Government Notice
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Ref: {selectedNoticeForResponse.noticeReferenceNo} • {selectedNoticeForResponse.issuingAuthority}
            </p>

            <form onSubmit={handleRespond} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Submission Reference / Despatch Number
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CPI/HR/LEGAL/2026-194"
                  value={submissionReference}
                  onChange={(e) => setSubmissionReference(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reply & Evidence Summary
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Detail the response submitted, attachments provided, and legal contentions..."
                  value={responseDetails}
                  onChange={(e) => setResponseDetails(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedNoticeForResponse(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl flex items-center gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm Response Submission</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
