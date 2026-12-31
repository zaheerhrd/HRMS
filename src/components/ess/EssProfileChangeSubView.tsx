import React, { useState, useEffect } from 'react';
import {
  Edit3,
  Plus,
  CheckCircle2,
  AlertCircle,
  X,
  Send,
  RefreshCw,
  User,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssProfileChangeSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentEmployee, selectedEmployeeId, language } = useEss();

  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form
  const [fieldName, setFieldName] = useState('mobileNumber');
  const [requestedValue, setRequestedValue] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isUrdu = language === 'ur';

  const fieldOptions = [
    { value: 'mobileNumber', label: 'Mobile Number', current: currentEmployee?.mobileNumber },
    { value: 'personalEmail', label: 'Personal Email', current: currentEmployee?.personalEmail },
    { value: 'maritalStatus', label: 'Marital Status', current: currentEmployee?.maritalStatus },
    { value: 'residentialAddress', label: 'Residential Address', current: currentEmployee?.residentialAddress },
    { value: 'emergencyContact', label: 'Emergency Contact', current: currentEmployee?.emergencyContact },
    { value: 'bankAccount', label: 'Bank Account Number', current: currentEmployee?.bankDetails?.accountNumber },
  ];

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/profile-change-requests?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/profile-change-requests';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setRequests(json.requests || []);
      }
    } catch (err) {
      console.error('Failed to load profile changes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [selectedEmployeeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestedValue.trim() || !reason.trim()) {
      setFeedback({ type: 'error', message: 'Requested value and reason are required.' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);
      const selectedOption = fieldOptions.find((f) => f.value === fieldName);

      const res = await authFetch('/api/ess/profile-change-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          fieldName,
          fieldLabel: selectedOption?.label || fieldName,
          requestedValue,
          reason,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'Update request submitted to HR Operations for approval. Master data will be updated upon review.',
        });
        await fetchRequests();
        setTimeout(() => {
          setIsModalOpen(false);
          setFeedback(null);
          setRequestedValue('');
          setReason('');
        }, 2000);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to submit request.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isUrdu ? 'ذاتی معلومات کی تبدیلی کی درخواستیں' : 'Personal Information Update Requests'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Submit modifications to contact numbers, addresses, and bank accounts. Official records are updated upon HR approval.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const match = fieldOptions.find((f) => f.value === fieldName);
            setRequestedValue(match?.current || '');
            setIsModalOpen(true);
          }}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isUrdu ? 'معلومات تبدیلی کی درخواست' : 'Request New Update'}</span>
        </button>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Edit3 className="w-4 h-4 text-indigo-600" />
            <span>Update Requests Log</span>
          </h3>
          <span className="text-xs text-slate-500">{requests.length} requests</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Field</th>
                <th className="py-3 px-4">Current Master Value</th>
                <th className="py-3 px-4">Requested New Value</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">HR Review Remarks</th>
                <th className="py-3 px-4">Requested At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading requests...</span>
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No profile update requests submitted.
                  </td>
                </tr>
              ) : (
                requests.map((r: any) => {
                  const statusColors: Record<string, string> = {
                    PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
                    APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
                  };

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {r.fieldLabel || r.fieldName}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {r.currentValue || 'N/A'}
                      </td>
                      <td className="py-3 px-4 font-bold text-indigo-700">
                        {r.requestedValue}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={r.reason}>
                        {r.reason}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusColors[r.status] || 'bg-slate-50 text-slate-700'}`}>
                          {formatStatusLabel(r.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {r.reviewRemarks || '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        {formatDate(r.requestedAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-600" />
                <span>Submit Profile Information Update Request</span>
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Field to Update *</label>
                <select
                  value={fieldName}
                  onChange={(e) => {
                    setFieldName(e.target.value);
                    const match = fieldOptions.find((f) => f.value === e.target.value);
                    setRequestedValue(match?.current || '');
                  }}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  {fieldOptions.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Current Master Record Value</label>
                <input
                  type="text"
                  readOnly
                  value={fieldOptions.find((f) => f.value === fieldName)?.current || 'N/A'}
                  className="w-full text-xs px-3 py-2 border border-slate-200 bg-slate-50 rounded-lg text-slate-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Requested New Value *</label>
                <input
                  type="text"
                  required
                  value={requestedValue}
                  onChange={(e) => setRequestedValue(e.target.value)}
                  placeholder="Enter the updated information..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Reason for Update *</label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="State why this change is needed..."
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
                  onClick={() => setIsModalOpen(false)}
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
                  <span>{submitting ? 'Submitting...' : 'Submit Request'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
