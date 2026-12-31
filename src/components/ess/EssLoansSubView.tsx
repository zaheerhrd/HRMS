import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  Plus,
  AlertCircle,
  CheckCircle2,
  Calendar,
  CreditCard,
  History,
  X,
  Send,
  RefreshCw,
  Wallet,
  Paperclip,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { DocumentAttachmentField } from '../common/DocumentAttachmentField.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssLoansSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, language } = useEss();

  const [activeLoans, setActiveLoans] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);

  // Form
  const [loanType, setLoanType] = useState('SALARY_ADVANCE');
  const [amount, setAmount] = useState('');
  const [tenureMonths, setTenureMonths] = useState(3);
  const [reason, setReason] = useState('');
  const [supportingDocs, setSupportingDocs] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isUrdu = language === 'ur';

  const fetchLoans = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/loans?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/loans';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setActiveLoans(json.activeLoans || []);
        setApplications(json.loanApplications || []);
      }
    } catch (err) {
      console.error('Failed to load loans:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLoans();
  }, [selectedEmployeeId]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0 || !reason.trim()) {
      setFeedback({ type: 'error', message: 'Valid amount and reason are required.' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);

      const res = await authFetch('/api/ess/loans/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          loanType,
          amount,
          installmentCount: tenureMonths,
          reason,
          supportingDocuments: supportingDocs.length > 0 ? supportingDocs : null,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'Loan / Advance application submitted for HR and Finance approval!',
        });
        await fetchLoans();
        setTimeout(() => {
          setIsApplyModalOpen(false);
          setFeedback(null);
          setAmount('');
          setReason('');
          setSupportingDocs([]);
        }, 2000);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to submit loan application.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setSubmitting(false);
    }
  };

  // Calculations
  let totalLoanAmount = 0;
  let totalOutstanding = 0;
  let totalMonthlyInstallment = 0;
  activeLoans.forEach((l) => {
    totalLoanAmount += Number(l.loanAmount || 0);
    totalOutstanding += Number(l.outstandingBalance || 0);
    totalMonthlyInstallment += Number(l.monthlyInstallment || 0);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isUrdu ? 'قرضہ اور پیشگی تنخواہ' : 'My Loans & Salary Advances'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            View active loan balances, repayment schedule deductions, and apply for salary advances.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsApplyModalOpen(true)}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isUrdu ? 'قرضے کی نئی درخواست' : 'Apply for Advance / Loan'}</span>
        </button>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <span className="text-xs font-semibold text-slate-500">Active Loans Total</span>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            Rs. {totalLoanAmount.toLocaleString()}
          </div>
          <p className="text-xs text-slate-500 mt-1">{activeLoans.length} active facilities</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <span className="text-xs font-semibold text-slate-500">Current Outstanding Balance</span>
          <div className="text-2xl font-bold text-amber-600 mt-2">
            Rs. {totalOutstanding.toLocaleString()}
          </div>
          <p className="text-xs text-slate-500 mt-1">Remaining principal to be recovered</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <span className="text-xs font-semibold text-slate-500">Monthly Payroll Deduction</span>
          <div className="text-2xl font-bold text-indigo-600 mt-2">
            Rs. {totalMonthlyInstallment.toLocaleString()}
          </div>
          <p className="text-xs text-slate-500 mt-1">Deducted on monthly pay slip</p>
        </div>
      </div>

      {/* Active Loans & Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-indigo-600" />
            <span>Active Loan Facilities</span>
          </h3>
          <span className="text-xs text-slate-500">{activeLoans.length} facilities</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Loan Code</th>
                <th className="py-3 px-4">Sanctioned Amount</th>
                <th className="py-3 px-4">Outstanding Balance</th>
                <th className="py-3 px-4">Monthly Installment</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Disbursed Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading loans...</span>
                  </td>
                </tr>
              ) : activeLoans.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No active loan facilities found.
                  </td>
                </tr>
              ) : (
                activeLoans.map((l: any) => (
                  <tr key={l.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {l.loanNumber || `LN-${l.id.slice(0, 6)}`}
                    </td>
                    <td className="py-3 px-4 text-slate-800 font-semibold">
                      Rs. {Number(l.loanAmount || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-amber-600 font-bold">
                      Rs. {Number(l.outstandingBalance || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      Rs. {Number(l.monthlyInstallment || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {formatStatusLabel(l.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {formatDate(l.disbursementDate || l.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Applications in progress */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-600" />
            <span>Recent Loan & Advance Applications</span>
          </h3>
          <span className="text-xs text-slate-500">{applications.length} submitted</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Application #</th>
                <th className="py-3 px-4">Requested Amount</th>
                <th className="py-3 px-4">Tenure (Months)</th>
                <th className="py-3 px-4">Purpose</th>
                <th className="py-3 px-4">Documents</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Submitted Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {applications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    No pending or historical loan applications.
                  </td>
                </tr>
              ) : (
                applications.map((app: any) => {
                  const statusColors: Record<string, string> = {
                    PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
                    APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
                  };

                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {app.applicationNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-900 font-bold">
                        Rs. {Number(app.requestedAmount || 0).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {app.requestedTenureMonths || 3} months
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={app.purpose}>
                        {app.purpose}
                      </td>
                      <td className="py-3 px-4">
                        {app.supportingDocuments && Array.isArray(app.supportingDocuments) && app.supportingDocuments.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {app.supportingDocuments.map((doc: any, dIdx: number) => (
                              <a
                                key={dIdx}
                                href={doc.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-medium border border-indigo-200 transition-colors"
                                title={doc.name || 'View Document'}
                              >
                                <Paperclip className="w-2.5 h-2.5" />
                                <span className="truncate max-w-[65px]">{doc.name || `Doc ${dIdx + 1}`}</span>
                              </a>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusColors[app.status] || 'bg-slate-50 text-slate-700'}`}>
                          {formatStatusLabel(app.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        {formatDate(app.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Apply for Loan / Advance */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-indigo-600" />
                <span>Apply for Loan / Salary Advance</span>
              </h3>
              <button
                onClick={() => setIsApplyModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApply} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Facility Type *</label>
                <select
                  value={loanType}
                  onChange={(e) => setLoanType(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="SALARY_ADVANCE">Emergency Salary Advance (1-3 months recovery)</option>
                  <option value="COMPANY_LOAN">Company Personal Loan (6-12 months recovery)</option>
                  <option value="MOTORCYCLE_LOAN">Motorcycle / Conveyance Assistance Loan</option>
                  <option value="MEDICAL_EMERGENCY">Medical Emergency Advance</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Requested Amount (PKR) *</label>
                <input
                  type="number"
                  required
                  min={1000}
                  step={500}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 50000"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Repayment Tenure (Months) *</label>
                <select
                  value={tenureMonths}
                  onChange={(e) => setTenureMonths(Number(e.target.value))}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value={1}>1 Month (Full deduction on next pay slip)</option>
                  <option value={2}>2 Months</option>
                  <option value={3}>3 Months</option>
                  <option value={6}>6 Months</option>
                  <option value={12}>12 Months</option>
                </select>
              </div>

              {Number(amount) > 0 && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Estimated Monthly Deduction:</span>
                    <strong className="text-indigo-700">
                      Rs. {Math.round(Number(amount) / tenureMonths).toLocaleString()} / month
                    </strong>
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Reason / Genuine Justification *</label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Specify the reason for advance request (e.g. Medical emergency, urgent home repair, school fees)..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Document Attachments */}
              <DocumentAttachmentField
                label={isUrdu ? 'معاون دستاویزات' : 'Supporting Documents (Medical, Bills, Undertaking)'}
                helperText={
                  isUrdu
                    ? 'متعلقہ بل، میڈیکل رسید یا کوئی اور تصدیقی دستاویز منسلک کریں (PDF, JPG, PNG, DOCX)'
                    : 'Upload proof of need, bill, fee challan, or signed undertaking (PDF, JPG, PNG, DOCX)'
                }
                moduleName="loans"
                multiple={true}
                value={supportingDocs}
                onChange={(docs) => setSupportingDocs(docs || [])}
              />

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
                  <span>{submitting ? 'Submitting...' : 'Apply for Advance'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
