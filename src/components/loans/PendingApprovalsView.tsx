import React, { useState, useEffect } from 'react';
import {
  Clock,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Search,
  User,
  Banknote,
  DollarSign,
  AlertCircle,
  FileText,
  Calendar,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LoanApprovalPendingItem } from '../../types/loan.ts';
import { Modal } from '../common/Modal.tsx';
import { DocumentAttachmentViewer } from '../common/DocumentAttachmentField.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

export const PendingApprovalsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [pendingItems, setPendingItems] = useState<LoanApprovalPendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Action Modal State
  const [activeItem, setActiveItem] = useState<LoanApprovalPendingItem | null>(null);
  const [actionType, setActionType] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [comments, setComments] = useState('');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchPending = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/loans/approvals/pending?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setPendingItems(Array.isArray(data) ? data : data.items || []);
      } else {
        setPendingItems([]);
      }
    } catch (err) {
      console.error('Error fetching pending loan approvals:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPending();
  }, [selectedCompany]);

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    setProcessing(true);
    setErrorMsg('');

    try {
      const endpoint =
        actionType === 'APPROVE'
          ? `/api/loans/applications/${activeItem.applicationId}/approve`
          : `/api/loans/applications/${activeItem.applicationId}/reject`;

      const res = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comments }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to process loan approval');
      }

      setActiveItem(null);
      setComments('');
      fetchPending();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const filtered = (pendingItems || []).filter(
    (item) =>
      item &&
      ((item.applicationNumber || '').toLowerCase().includes(search.toLowerCase()) ||
      (item.employeeName && item.employeeName.toLowerCase().includes(search.toLowerCase())) ||
      (item.employeeCode && item.employeeCode.toLowerCase().includes(search.toLowerCase())) ||
      (item.typeName && item.typeName.toLowerCase().includes(search.toLowerCase())))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pending Loan Approvals</h2>
          <p className="text-sm text-slate-500 mt-1">
            Review and take decisions on employee loan requests according to the configured multi-tier hierarchy.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold rounded-xl flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-600" />
            {pendingItems.length} Awaiting Approval
          </span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search pending requests..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Pending Items List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading pending approvals...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-800">All caught up!</p>
            <p className="text-sm text-slate-400 mt-1">There are no pending loan approvals waiting for your action.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Application</th>
                  <th className="px-6 py-4">Applicant</th>
                  <th className="px-6 py-4">Loan Type</th>
                  <th className="px-6 py-4 text-right">Amount (PKR)</th>
                  <th className="px-6 py-4 text-center">Tenure</th>
                  <th className="px-6 py-4">Approval Level</th>
                  <th className="px-6 py-4 text-center">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.approvalId} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4 font-mono font-medium text-slate-900">
                      {item.applicationNumber}
                      <div className="text-[11px] font-sans text-slate-400">
                        {formatDate(item.applicationDate)}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{item.employeeName}</div>
                      <div className="text-xs text-slate-400">
                        {item.employeeCode} {item.departmentName ? `• ${item.departmentName}` : ''}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-medium text-slate-800">{item.typeName}</td>
                    <td className="px-6 py-4 text-right font-bold text-slate-900">
                      Rs. {Number(item.requestedAmount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md text-xs font-medium">
                        {item.requestedTenureMonths} mos
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-800 rounded-full text-xs font-semibold border border-amber-200">
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                        Level {item.levelOrder}: {item.levelName}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => {
                            setActiveItem(item);
                            setActionType('APPROVE');
                            setComments('Approved as per loan policy criteria.');
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition shadow-xs flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          onClick={() => {
                            setActiveItem(item);
                            setActionType('REJECT');
                            setComments('');
                          }}
                          className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold transition border border-rose-200 flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Decision Modal */}
      {activeItem && (
        <Modal
          isOpen={true}
          onClose={() => setActiveItem(null)}
          title={`${actionType === 'APPROVE' ? 'Approve' : 'Reject'} Loan Application - ${activeItem.applicationNumber}`}
        >
          <form onSubmit={handleAction} className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-sm space-y-1">
              <div>
                <span className="text-slate-400">Employee:</span>{' '}
                <strong className="text-slate-800">{activeItem.employeeName}</strong> ({activeItem.employeeCode})
              </div>
              <div>
                <span className="text-slate-400">Loan Type:</span>{' '}
                <strong className="text-slate-800">{activeItem.typeName}</strong>
              </div>
              <div>
                <span className="text-slate-400">Requested Amount:</span>{' '}
                <strong className="text-emerald-700">Rs. {Number(activeItem.requestedAmount).toLocaleString()}</strong>
              </div>
              <div>
                <span className="text-slate-400">Current Step:</span>{' '}
                <span className="font-medium text-slate-800">
                  Level {activeItem.levelOrder} - {activeItem.levelName}
                </span>
              </div>
            </div>

            {activeItem.supportingDocuments && (
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <DocumentAttachmentViewer
                  documents={activeItem.supportingDocuments}
                  label="Attached Loan Documents"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Approval Comments / Remarks <span className="text-rose-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                placeholder={actionType === 'APPROVE' ? 'Add confirmation remarks...' : 'Provide reason for rejection...'}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processing}
                className={`px-5 py-2 text-white text-sm font-semibold rounded-xl transition shadow-xs disabled:opacity-50 ${
                  actionType === 'APPROVE' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {processing ? 'Processing...' : `Confirm ${actionType === 'APPROVE' ? 'Approval' : 'Rejection'}`}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
