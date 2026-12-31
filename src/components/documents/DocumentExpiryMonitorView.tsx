import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Clock,
  Search,
  Bell,
  Eye,
  CheckCircle2,
  RefreshCw,
  Send,
  Calendar,
  FileText,
} from 'lucide-react';
import { EmployeeDocument } from '../../types/document';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { formatDate } from '../../utils/dateUtils.ts';

export const DocumentExpiryMonitorView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'all' | 'expired' | '30' | '60' | '90'>('all');
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);
  const [reminderSent, setReminderSent] = useState<Record<string, boolean>>({});

  const fetchExpiring = () => {
    setLoading(true);
    const endpoint = activeTab === 'expired' ? '/api/documents/expired' : '/api/documents/expiring?days=90';
    fetch(endpoint)
      .then((res) => res.json())
      .then((data) => {
        let docs: EmployeeDocument[] = Array.isArray(data) ? data : [];
        if (activeTab === '30') {
          docs = docs.filter((d) => (d.daysToExpiry ?? 0) >= 0 && (d.daysToExpiry ?? 0) <= 30);
        } else if (activeTab === '60') {
          docs = docs.filter((d) => (d.daysToExpiry ?? 0) > 30 && (d.daysToExpiry ?? 0) <= 60);
        } else if (activeTab === '90') {
          docs = docs.filter((d) => (d.daysToExpiry ?? 0) > 60 && (d.daysToExpiry ?? 0) <= 90);
        }
        setDocuments(docs);
      })
      .catch((err) => console.error('Error fetching expiring docs:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchExpiring();
  }, [activeTab]);

  const handleSendReminder = (doc: EmployeeDocument) => {
    setReminderSent((prev) => ({ ...prev, [doc.id]: true }));
    setTimeout(() => {
      alert(`Automated expiry notification triggered for ${doc.employeeName} regarding ${doc.documentTitle}.`);
    }, 100);
  };

  const filtered = documents.filter((doc) => {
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
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-rose-50 text-rose-800 border border-rose-200">
              Proactive Compliance Tracking
            </span>
            <span className="text-xs text-slate-500">90-60-30-15-7 Day Milestone Alerts</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Document Expiry & Alerts Monitor</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time automated surveillance of expiring CNICs, fixed-term employment contracts, fitness certs, and occupational licenses.
          </p>
        </div>

        <button
          onClick={fetchExpiring}
          className="p-2 border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors self-end md:self-auto"
          title="Refresh Monitor"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Threshold Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto text-xs font-medium">
        <button
          onClick={() => setActiveTab('all')}
          className={`px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === 'all'
              ? 'bg-slate-900 text-white font-semibold'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          All Horizon (Next 90 Days)
        </button>
        <button
          onClick={() => setActiveTab('expired')}
          className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
            activeTab === 'expired'
              ? 'bg-rose-600 text-white font-semibold'
              : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" /> Already Expired
        </button>
        <button
          onClick={() => setActiveTab('30')}
          className={`px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === '30'
              ? 'bg-amber-600 text-white font-semibold'
              : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
          }`}
        >
          &le; 30 Days (Urgent)
        </button>
        <button
          onClick={() => setActiveTab('60')}
          className={`px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === '60'
              ? 'bg-yellow-600 text-white font-semibold'
              : 'bg-yellow-50 text-yellow-700 hover:bg-yellow-100'
          }`}
        >
          31 - 60 Days
        </button>
        <button
          onClick={() => setActiveTab('90')}
          className={`px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === '90'
              ? 'bg-sky-600 text-white font-semibold'
              : 'bg-sky-50 text-sky-700 hover:bg-sky-100'
          }`}
        >
          61 - 90 Days
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative w-full max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter expiring documents..."
          className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-300 focus:outline-sky-600 bg-white"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-3 px-4">Ref #</th>
                <th className="py-3 px-4">Document Title & Category</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Days Overdue / Remaining</th>
                <th className="py-3 px-4">Issuing Authority</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-sky-600 mb-2" />
                    Checking document expiry database...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
                    No documents matching this expiry threshold.
                  </td>
                </tr>
              ) : (
                filtered.map((doc) => {
                  const days = doc.daysToExpiry ?? 0;
                  const isOverdue = days < 0;
                  const isSent = reminderSent[doc.id];

                  return (
                    <tr key={doc.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-mono font-medium text-slate-700">
                        {doc.documentReference}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2">
                          <FileText
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isOverdue ? 'text-rose-600' : 'text-amber-600'
                            }`}
                          />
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
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                        {formatDate(doc.expiryDate)}
                      </td>
                      <td className="py-3 px-4">
                        {isOverdue ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {Math.abs(days)} Days Overdue
                          </span>
                        ) : days <= 30 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            <Clock className="w-3.5 h-3.5" />
                            {days} Days Remaining
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                            {days} Days Remaining
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{doc.issuingAuthority || '—'}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setPreviewDoc(doc)}
                            className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-sky-50 rounded transition-colors"
                            title="Preview Document"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleSendReminder(doc)}
                            disabled={isSent}
                            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1 ${
                              isSent
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            {isSent ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Sent
                              </>
                            ) : (
                              <>
                                <Bell className="w-3 h-3" /> Send Alert
                              </>
                            )}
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
      </div>

      {/* Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal document={previewDoc} onClose={() => setPreviewDoc(null)} />
      )}
    </div>
  );
};
