import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  Plus,
  Receipt,
  CheckCircle2,
  AlertCircle,
  X,
  Send,
  RefreshCw,
  FileText,
  Paperclip,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { DocumentAttachmentField } from '../common/DocumentAttachmentField.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssClaimsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, language } = useEss();

  const [claims, setClaims] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);

  // Form
  const [claimCategory, setClaimCategory] = useState('LOCAL_CONVEYANCE');
  const [claimDate, setClaimDate] = useState(new Date().toISOString().split('T')[0]);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isUrdu = language === 'ur';

  const fetchClaims = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/claims?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/claims';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setClaims(json.claims || []);
      }
    } catch (err) {
      console.error('Failed to load claims:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClaims();
  }, [selectedEmployeeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0 || !description.trim()) {
      setFeedback({ type: 'error', message: 'Valid amount and business purpose are required.' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);

      const res = await authFetch('/api/ess/claims/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          claimCategory,
          claimDate,
          amount,
          description,
          receiptUrl,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'Expense claim submitted for supervisor and accounts verification!',
        });
        await fetchClaims();
        setTimeout(() => {
          setIsApplyModalOpen(false);
          setFeedback(null);
          setAmount('');
          setDescription('');
          setReceiptUrl('');
        }, 2000);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to submit claim.' });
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
            {isUrdu ? 'اخراجات اور معاوضے کے کلیمز' : 'My Expenses & Reimbursement Claims'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Submit claims for travel, client conveyance, medical OPD, and official purchases.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsApplyModalOpen(true)}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isUrdu ? 'نیا کلیم جمع کریں' : 'Submit New Claim'}</span>
        </button>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="w-4 h-4 text-indigo-600" />
            <span>Claims History</span>
          </h3>
          <span className="text-xs text-slate-500">{claims.length} claims</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Claim Ref #</th>
                <th className="py-3 px-4">Expense Date</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Amount Claimed</th>
                <th className="py-3 px-4">Amount Approved</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Receipt</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading claims...</span>
                  </td>
                </tr>
              ) : claims.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No expense claims submitted yet. Click "Submit New Claim" to reimburse official expenses.
                  </td>
                </tr>
              ) : (
                claims.map((c: any) => {
                  const statusColors: Record<string, string> = {
                    SUBMITTED: 'bg-amber-50 text-amber-700 border-amber-200',
                    APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
                    PAID: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                  };

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {c.claimReference}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {c.claimDate}
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {c.claimCategory || 'Official Reimbursement'}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        Rs. {Number(c.claimedAmount || 0).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-700">
                        {Number(c.approvedAmount) > 0 ? `Rs. ${Number(c.approvedAmount).toLocaleString()}` : '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={c.remarks}>
                        {c.remarks}
                      </td>
                      <td className="py-3 px-4">
                        {c.receiptDocsUrl ? (
                          <a
                            href={c.receiptDocsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-medium border border-indigo-200 transition-colors"
                            title="View Attached Receipt"
                          >
                            <Paperclip className="w-2.5 h-2.5" />
                            <span>Receipt</span>
                          </a>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusColors[c.status] || 'bg-slate-50 text-slate-700'}`}>
                          {formatStatusLabel(c.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Submit Claim */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-indigo-600" />
                <span>Submit Expense Claim</span>
              </h3>
              <button
                onClick={() => setIsApplyModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Expense Category *</label>
                <select
                  value={claimCategory}
                  onChange={(e) => setClaimCategory(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="LOCAL_CONVEYANCE">Local Conveyance / Fuel / Taxi</option>
                  <option value="BUSINESS_TRAVEL">Official Business Travel / Lodging</option>
                  <option value="MEDICAL_REIMBURSEMENT">Medical OPD Reimbursement</option>
                  <option value="CLIENT_ENTERTAINMENT">Client Entertainment / Meetings</option>
                  <option value="OFFICE_PURCHASE">Official Urgent Purchase</option>
                  <option value="OTHER">Other Configured Expense</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Expense Date *</label>
                  <input
                    type="date"
                    required
                    value={claimDate}
                    onChange={(e) => setClaimDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Amount Claimed (PKR) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 3500"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <DocumentAttachmentField
                label={isUrdu ? 'رسید / بل منسلک کریں' : 'Receipt / Invoice Document (Optional)'}
                helperText={
                  isUrdu
                    ? 'اصلی رسید، بل یا ٹیکسی فیئر پرچی کی تصویر یا پی ڈی ایف منسلک کریں (PDF, JPG, PNG, DOCX)'
                    : 'Attach official bill, conveyance voucher, or receipt invoice (PDF, JPG, PNG, DOCX)'
                }
                moduleName="claims"
                value={receiptUrl}
                onChange={(doc) => setReceiptUrl(doc ? doc.url : '')}
              />

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Business Purpose & Details *</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the official business purpose and attach receipt references..."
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
                  onClick={() => setIsApplyModalOpen(false)}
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
                  <span>{submitting ? 'Submitting...' : 'Submit Claim'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
