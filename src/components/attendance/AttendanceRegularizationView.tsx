import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AttendanceRegularizationRecord } from '../../types/attendance.ts';
import { Modal } from '../common/Modal.tsx';
import { DocumentAttachmentField } from '../common/DocumentAttachmentField.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import {
  SlidersHorizontal,
  Clock,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  FileCheck2,
  RefreshCw,
  Building2,
  Calendar,
  Paperclip,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AttendanceRegularizationView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [regularizations, setRegularizations] = useState<AttendanceRegularizationRecord[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form states
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [regType, setRegType] = useState('OFFICIAL_DUTY');
  const [requestedIn, setRequestedIn] = useState('09:00');
  const [requestedOut, setRequestedOut] = useState('18:00');
  const [reason, setReason] = useState('');
  const [supportingDocUrl, setSupportingDocUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchRegularizations = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `companyId=${selectedCompany.id}&` : '';
      const statusParam = statusFilter !== 'ALL' ? `status=${statusFilter}&` : '';
      const [regRes, empRes] = await Promise.all([
        authFetch(`/api/attendance/regularizations?${compParam}${statusParam}`),
        authFetch(
          `/api/employees${selectedCompany ? `?companyId=${selectedCompany.id}&activeOnly=true` : '?activeOnly=true'}`
        ),
      ]);

      if (regRes.ok) {
        const data = await regRes.json();
        setRegularizations(Array.isArray(data) ? data : []);
      }
      if (empRes.ok) {
        const data = await empRes.json();
        const emps = (Array.isArray(data) ? data : data.employees || []).filter(
          (e: any) => !isEmployeeProfileLocked(e)
        );
        setEmployeesList(emps);
        setSelectedEmpId((prev) =>
          prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
        );
      }
    } catch (err) {
      console.error('Error fetching regularizations:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRegularizations();
  }, [selectedCompany, statusFilter]);

  const handleCreateRegularization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId || !attendanceDate || !reason.trim()) {
      setErrorMsg('Please complete all required fields');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg(null);
      const res = await authFetch('/api/attendance/regularizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany?.id,
          employeeId: selectedEmpId,
          attendanceDate,
          regularizationType: regType,
          requestedIn,
          requestedOut,
          reason: reason.trim(),
          supportingDocumentUrl: supportingDocUrl.trim() || undefined,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setReason('');
        setSupportingDocUrl('');
        await fetchRegularizations();
      } else {
        const err = await res.json();
        setErrorMsg(err.message || err.error || 'Failed to submit regularization');
      }
    } catch (err) {
      setErrorMsg('An unexpected error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = regularizations.filter(
    (r) =>
      r.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.regularizationType?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.reason?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">APPROVED</span>;
      case 'REJECTED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">REJECTED</span>;
      case 'CANCELLED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">CANCELLED</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">PENDING REVIEW</span>;
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Attendance Regularization Requests</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Formal employee and managerial requests to adjust missing punches, recorded hours, official duties, and field visits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'SUBMITTED', 'APPROVED', 'REJECTED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === st ? 'bg-indigo-600 text-white shadow-xs' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {st === 'SUBMITTED' ? 'PENDING' : st}
            </button>
          ))}

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Request</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative w-full sm:w-80">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search employee, type, reason..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-3">Employee</th>
                <th className="py-3 px-3">Regularization Type</th>
                <th className="py-3 px-3">Requested Timing</th>
                <th className="py-3 px-3">Reason / Justification</th>
                <th className="py-3 px-3">Document</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Approval Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                      <span>Loading regularization records...</span>
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <SlidersHorizontal className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <span>No regularization requests found.</span>
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">{formatDate(r.attendanceDate)}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{r.employeeName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{r.employeeCode}</div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-800">
                      {formatStatusLabel(r.regularizationType)}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-indigo-700 font-semibold">
                      {r.requestedIn || '—'} → {r.requestedOut || '—'}
                    </td>
                    <td className="py-3 px-3 max-w-xs text-slate-600 truncate" title={r.reason}>
                      {r.reason}
                    </td>
                    <td className="py-3 px-3">
                      {r.supportingDocumentUrl ? (
                        <a
                          href={r.supportingDocumentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-medium border border-indigo-200 transition-colors"
                          title="View Supporting Document"
                        >
                          <Paperclip className="w-3 h-3" />
                          <span>View Slip</span>
                        </a>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3">{getStatusBadge(r.status)}</td>
                    <td className="py-3 px-3 text-slate-500 text-[11px]">{r.approvalRemarks || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Regularization Modal */}
      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title="Submit Attendance Regularization Request"
          maxWidth="md"
        >
          <form onSubmit={handleCreateRegularization} className="space-y-4 text-xs text-slate-700">
            {errorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">Employee <span className="text-rose-500">*</span></label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={selectedEmpId}
                onChange={(val) => setSelectedEmpId(val)}
                placeholder="Search employee by ID or name..."
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Attendance Date <span className="text-rose-500">*</span></label>
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Regularization Type</label>
                <select
                  value={regType}
                  onChange={(e) => setRegType(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="OFFICIAL_DUTY">Official Duty (OD)</option>
                  <option value="FIELD_VISIT">Client / Field Visit</option>
                  <option value="MISSING_IN">Missing Check-In</option>
                  <option value="MISSING_OUT">Missing Check-Out</option>
                  <option value="WRONG_PUNCH">Biometric Device Error</option>
                  <option value="EXCUSED_LATE">Excused Late Coming</option>
                  <option value="MANUAL_ATTENDANCE">Manual Attendance</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Requested IN</label>
                <input
                  type="time"
                  value={requestedIn}
                  onChange={(e) => setRequestedIn(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Requested OUT</label>
                <input
                  type="time"
                  value={requestedOut}
                  onChange={(e) => setRequestedOut(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>
            </div>

            <div>
              <DocumentAttachmentField
                label="Supporting Document / Duty Slip (Optional)"
                helperText="Upload official gate pass, travel slip, doctor note or signed regularization voucher (PDF, JPG, PNG, DOCX)"
                moduleName="attendance"
                value={supportingDocUrl}
                onChange={(doc) => setSupportingDocUrl(doc ? doc.url : '')}
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Reason / Justification <span className="text-rose-500">*</span></label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Describe official duty or reason for attendance adjustment..."
                rows={3}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
