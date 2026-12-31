import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  Plus,
  AlertCircle,
  CheckCircle2,
  XCircle,
  X,
  Send,
  RefreshCw,
  Info,
  Paperclip,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { DocumentAttachmentField } from '../common/DocumentAttachmentField.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssLeaveSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, language } = useEss();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);

  // Form state
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDayType, setHalfDayType] = useState('FIRST_HALF');
  const [reason, setReason] = useState('');
  const [supportingDocumentUrl, setSupportingDocumentUrl] = useState('');
  const [supportingDocumentName, setSupportingDocumentName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [calcPreview, setCalcPreview] = useState<any>(null);
  const [calculatingPreview, setCalculatingPreview] = useState(false);

  const isUrdu = language === 'ur';

  const fetchLeaveData = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/leave/overview?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/leave/overview';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (json.balances?.length > 0 && !leaveTypeId) {
          setLeaveTypeId(json.balances[0].leaveTypeId);
        }
      }
    } catch (err) {
      console.error('Failed to load leave overview:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaveData();
  }, [selectedEmployeeId]);

  useEffect(() => {
    if (!isApplyModalOpen || !leaveTypeId || !startDate || !endDate || endDate < startDate) {
      setCalcPreview(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setCalculatingPreview(true);
        const res = await authFetch('/api/ess/leave/calculate-days', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
          },
          body: JSON.stringify({
            leaveTypeId,
            startDate,
            endDate,
            isHalfDay,
            halfDayType: isHalfDay ? halfDayType : 'NONE',
          }),
        });
        if (res.ok) {
          setCalcPreview(await res.json());
        } else {
          setCalcPreview(null);
        }
      } catch {
        setCalcPreview(null);
      } finally {
        setCalculatingPreview(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [isApplyModalOpen, leaveTypeId, startDate, endDate, isHalfDay, halfDayType, selectedEmployeeId]);

  // Fallback raw day count before server preview returns
  const calculateDays = () => {
    if (calcPreview && typeof calcPreview.workingDaysDeducted === 'number') {
      return calcPreview.workingDaysDeducted;
    }
    if (!startDate || !endDate) return 0;
    if (isHalfDay) return 0.5;
    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffTime = end.getTime() - start.getTime();
    if (diffTime < 0) return 0;
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  };

  const selectedBalance = data?.balances?.find((b: any) => b.leaveTypeId === leaveTypeId);
  const requestedDays = calculateDays();
  const remainingAfter = selectedBalance ? Number(selectedBalance.remainingDays) - requestedDays : 0;

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveTypeId || !startDate || !endDate || !reason.trim()) {
      setFeedback({ type: 'error', message: 'Please fill in all required fields.' });
      return;
    }

    if (requestedDays <= 0) {
      setFeedback({ type: 'error', message: 'End date must be on or after start date.' });
      return;
    }

    if (selectedBalance && Number(selectedBalance.remainingDays) < requestedDays) {
      setFeedback({
        type: 'error',
        message: `Insufficient leave balance! You have ${selectedBalance.remainingDays} days remaining, but requested ${requestedDays} days.`,
      });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);

      const res = await authFetch('/api/ess/leave/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          leaveTypeId,
          startDate,
          endDate,
          isHalfDay,
          halfDayType: isHalfDay ? halfDayType : 'NONE',
          reason,
          supportingDocumentUrl: supportingDocumentUrl || null,
          supportingDocumentName: supportingDocumentName || null,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'Leave application submitted successfully for manager and HR approval!',
        });
        await fetchLeaveData();
        setTimeout(() => {
          setIsApplyModalOpen(false);
          setFeedback(null);
          setReason('');
          setSupportingDocumentUrl('');
          setSupportingDocumentName('');
        }, 2000);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to apply for leave' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelApplication = async (appId: string) => {
    const confirmed = window.confirm('Are you sure you want to cancel this pending leave application?');
    if (!confirmed) return;

    try {
      const res = await authFetch(`/api/ess/leave/cancel/${appId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
      });

      if (res.ok) {
        await fetchLeaveData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to cancel application');
      }
    } catch (err: any) {
      alert(err.message || 'Network error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Apply Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isUrdu ? 'رخصت کی درخواست اور تفصیلات' : 'My Leave Balances & Applications'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Leave applications are evaluated against your authorized leave policy and company calendar.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsApplyModalOpen(true)}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isUrdu ? 'نئی رخصت کی درخواست' : 'Apply for Leave'}</span>
        </button>
      </div>

      {/* 1. Leave Balances Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {(data?.balances || [
          { typeName: 'Annual Leave', typeCode: 'AL', totalEntitled: 14, usedDays: 2, remainingDays: 12 },
          { typeName: 'Casual Leave', typeCode: 'CL', totalEntitled: 10, usedDays: 3, remainingDays: 7 },
          { typeName: 'Sick Leave', typeCode: 'SL', totalEntitled: 8, usedDays: 1, remainingDays: 7 },
          { typeName: 'Maternity / Special', typeCode: 'ML', totalEntitled: 0, usedDays: 0, remainingDays: 0 },
        ]).map((b: any, idx: number) => {
          const entitled = Number(b.totalEntitled || 0);
          const remaining = Number(b.remainingDays || 0);
          const used = Number(b.usedDays || 0);
          const pct = entitled > 0 ? Math.round(((entitled - remaining) / entitled) * 100) : 0;

          return (
            <div key={idx} className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">{b.typeName}</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {b.typeCode}
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-3xl font-extrabold text-slate-900">{remaining}</span>
                <span className="text-xs text-slate-500">/ {entitled} days</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5 mt-3 overflow-hidden">
                <div
                  className="bg-indigo-600 h-1.5 rounded-full"
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2">
                <span>Consumed: {used} days</span>
                <span>{pct}% used</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Applications Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-600" />
            <span>Leave Applications History</span>
          </h3>
          <span className="text-xs text-slate-500">
            {data?.applications?.length || 0} total applications
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Application #</th>
                <th className="py-3 px-4">Leave Type</th>
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-4">Days</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Document</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading leave records...</span>
                  </td>
                </tr>
              ) : !data?.applications || data.applications.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No leave applications submitted yet.
                  </td>
                </tr>
              ) : (
                data.applications.map((app: any) => {
                  const statusColors: Record<string, string> = {
                    PENDING_APPROVAL: 'bg-amber-50 text-amber-700 border-amber-200',
                    SUBMITTED: 'bg-amber-50 text-amber-700 border-amber-200',
                    APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
                    CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
                  };

                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {app.applicationNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {app.typeName}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {formatDate(app.fromDate)} to {formatDate(app.toDate)}
                      </td>
                      <td className="py-3 px-4 text-slate-900 font-bold">
                        {app.workingDaysDeducted} {Number(app.workingDaysDeducted) === 1 ? 'day' : 'days'}
                        {app.isHalfDay && <span className="text-[10px] text-slate-400 block font-normal">(Half Day)</span>}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={app.reason}>
                        {app.reason}
                      </td>
                      <td className="py-3 px-4">
                        {app.supportingDocumentUrl ? (
                          <a
                            href={app.supportingDocumentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-medium border border-indigo-200 transition-colors"
                            title={app.supportingDocumentName || 'View Document'}
                          >
                            <Paperclip className="w-3 h-3" />
                            <span className="truncate max-w-[80px]">{app.supportingDocumentName || 'Attachment'}</span>
                          </a>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusColors[app.status] || 'bg-slate-50 text-slate-700'}`}>
                          {formatStatusLabel(app.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {(app.status === 'PENDING_APPROVAL' || app.status === 'SUBMITTED') && (
                          <button
                            onClick={() => handleCancelApplication(app.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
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

      {/* 3. Upcoming Company Holidays */}
      {data?.holidays && data.holidays.length > 0 && (
        <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5">
          <h4 className="text-xs font-bold text-slate-800 flex items-center gap-2 mb-3">
            <Info className="w-4 h-4 text-indigo-600" />
            <span>Upcoming Public & Company Holidays</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {data.holidays.slice(0, 4).map((h: any) => (
              <div key={h.id} className="bg-white p-3 rounded-xl border border-slate-200">
                <span className="text-[11px] text-indigo-600 font-semibold block">{h.holidayDate}</span>
                <span className="text-xs font-bold text-slate-900 mt-0.5 block">{h.holidayName}</span>
                <span className="text-[10px] text-slate-400">{h.holidayType || 'Gazetted Holiday'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal: Apply for Leave */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-600" />
                <span>Submit Leave Application</span>
              </h3>
              <button
                onClick={() => setIsApplyModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApplyLeave} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Leave Type *</label>
                <select
                  required
                  value={leaveTypeId}
                  onChange={(e) => setLeaveTypeId(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  {(data?.balances || []).map((b: any) => (
                    <option key={b.leaveTypeId} value={b.leaveTypeId}>
                      {b.typeName} ({b.remainingDays} days remaining)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">From Date *</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (!endDate) setEndDate(e.target.value);
                    }}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">To Date *</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Half Day Option */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isHalfDay}
                    onChange={(e) => setIsHalfDay(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded"
                  />
                  <span className="text-xs font-semibold text-slate-800">Half Day Leave (0.5 day)</span>
                </label>

                {isHalfDay && (
                  <div className="flex items-center gap-3 pt-1">
                    <label className="flex items-center gap-1.5 text-xs text-slate-700">
                      <input
                        type="radio"
                        name="halfDayType"
                        value="FIRST_HALF"
                        checked={halfDayType === 'FIRST_HALF'}
                        onChange={(e) => setHalfDayType(e.target.value)}
                        className="text-indigo-600"
                      />
                      <span>First Half</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-slate-700">
                      <input
                        type="radio"
                        name="halfDayType"
                        value="SECOND_HALF"
                        checked={halfDayType === 'SECOND_HALF'}
                        onChange={(e) => setHalfDayType(e.target.value)}
                        className="text-indigo-600"
                      />
                      <span>Second Half</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Balance impact calculation preview */}
              {(requestedDays > 0 || calculatingPreview) && selectedBalance && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Deducted Working Days:</span>
                    <strong className="text-indigo-700">
                      {calculatingPreview ? 'Calculating...' : `${requestedDays} day(s)`}
                      {calcPreview?.totalCalendarDays ? ` (of ${calcPreview.totalCalendarDays} calendar days)` : ''}
                    </strong>
                  </div>
                  {calcPreview?.appliedPolicy?.sandwichRuleEnabled && Number(calcPreview?.sandwichDaysCount || 0) > 0 && (
                    <div className="flex justify-between text-rose-700">
                      <span>Sandwich Rule Applied ({calcPreview.appliedPolicy.policyName}):</span>
                      <strong>+{calcPreview.sandwichDaysCount} day(s)</strong>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-600">Current Remaining Balance:</span>
                    <strong className="text-slate-800">{selectedBalance.remainingDays} days</strong>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-indigo-200">
                    <span className="text-slate-600">Expected Balance After Approval:</span>
                    <strong className={remainingAfter >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                      {remainingAfter.toFixed(2)} days
                    </strong>
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Reason for Leave *</label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="State the reason for taking leave..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Document Attachment Field */}
              <DocumentAttachmentField
                label={isUrdu ? 'معاون دستاویز / میڈیکل سرٹیفکیٹ' : 'Supporting Document / Medical Certificate (Optional)'}
                helperText={
                  isUrdu
                    ? 'میڈیکل سرٹیفکیٹ، نسخہ یا کوئی متعلقہ فائل منسلک کریں (PDF, JPG, PNG, DOCX)'
                    : 'Attach medical certificate, doctor prescription, travel ticket or duty proof (PDF, JPG, PNG, DOCX)'
                }
                moduleName="leaves"
                value={
                  supportingDocumentUrl
                    ? { name: supportingDocumentName || 'Supporting_Document', url: supportingDocumentUrl }
                    : null
                }
                onChange={(doc) => {
                  if (doc) {
                    setSupportingDocumentUrl(doc.url);
                    setSupportingDocumentName(doc.name);
                  } else {
                    setSupportingDocumentUrl('');
                    setSupportingDocumentName('');
                  }
                }}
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
                  <span>{submitting ? 'Submitting...' : 'Apply for Leave'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
