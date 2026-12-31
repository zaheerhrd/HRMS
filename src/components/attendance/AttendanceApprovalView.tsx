import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AttendanceRegularizationRecord, AttendanceOvertimeRecord } from '../../types/attendance.ts';
import { Modal } from '../common/Modal.tsx';
import {
  CheckCircle2,
  XCircle,
  Clock,
  TrendingUp,
  SlidersHorizontal,
  RefreshCw,
  Search,
  Check,
  X,
  FileCheck2,
  Calendar,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AttendanceApprovalView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeTab, setActiveTab] = useState<'REGULARIZATIONS' | 'OVERTIME'>('REGULARIZATIONS');
  const [regularizations, setRegularizations] = useState<AttendanceRegularizationRecord[]>([]);
  const [overtimes, setOvertimes] = useState<AttendanceOvertimeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Approval modal states
  const [activeItem, setActiveItem] = useState<any | null>(null);
  const [actionType, setActionType] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [otHours, setOtHours] = useState('2.00');
  const [approvalRemarks, setApprovalRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchApprovals = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `companyId=${selectedCompany.id}&` : '';
      const [regRes, otRes] = await Promise.all([
        authFetch(`/api/attendance/regularizations?${compParam}status=SUBMITTED`),
        authFetch(`/api/attendance/overtime?${compParam}status=CALCULATED`),
      ]);

      if (regRes.ok) {
        const data = await regRes.json();
        setRegularizations(Array.isArray(data) ? data : []);
      }
      if (otRes.ok) {
        const data = await otRes.json();
        setOvertimes(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching approvals queue:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApprovals();
  }, [selectedCompany]);

  const handleOpenAction = (item: any, type: 'APPROVED' | 'REJECTED') => {
    setActiveItem(item);
    setActionType(type);
    setApprovalRemarks('');
    if (activeTab === 'OVERTIME') {
      setOtHours(item.eligibleHours);
    }
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;

    try {
      setSubmitting(true);
      if (activeTab === 'REGULARIZATIONS') {
        const res = await authFetch(`/api/attendance/regularizations/${activeItem.id}/approve`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: actionType,
            approvalRemarks: approvalRemarks.trim() || undefined,
          }),
        });
        if (res.ok) {
          setActiveItem(null);
          await fetchApprovals();
        }
      } else {
        const res = await authFetch(`/api/attendance/overtime/${activeItem.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: actionType,
            approvedHours: actionType === 'APPROVED' ? otHours : '0.00',
            approvalRemarks: approvalRemarks.trim() || undefined,
          }),
        });
        if (res.ok) {
          setActiveItem(null);
          await fetchApprovals();
        }
      }
    } catch (err) {
      console.error('Error executing approval action:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredRegs = regularizations.filter(
    (r) =>
      r.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.regularizationType?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredOts = overtimes.filter(
    (o) =>
      o.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.overtimeType?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Attendance Approval Workflow</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Centralized managerial and HR authorization queue for pending attendance regularizations and calculated overtime hours.
          </p>
        </div>

        <button
          onClick={fetchApprovals}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* Tabs and Search */}
      <div className="flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('REGULARIZATIONS')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'REGULARIZATIONS'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Pending Regularizations</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
              {regularizations.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('OVERTIME')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'OVERTIME'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Pending Overtime</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
              {overtimes.length}
            </span>
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search pending requests..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
          />
        </div>
      </div>

      {/* Content Section */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {activeTab === 'REGULARIZATIONS' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Employee</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Requested In / Out</th>
                  <th className="py-3 px-3">Justification</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-500 mb-2" />
                      <span>Loading pending regularizations...</span>
                    </td>
                  </tr>
                ) : filteredRegs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                      <span className="font-semibold text-slate-700 block">Queue Clear</span>
                      <span className="text-xs text-slate-400">No regularizations pending authorization.</span>
                    </td>
                  </tr>
                ) : (
                  filteredRegs.map((reg) => (
                    <tr key={reg.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">{formatDate(reg.attendanceDate)}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{reg.employeeName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{reg.employeeCode}</div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800">
                        {formatStatusLabel(reg.regularizationType)}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-indigo-700">
                        {reg.requestedIn || '—'} → {reg.requestedOut || '—'}
                      </td>
                      <td className="py-3 px-3 max-w-sm text-slate-600 truncate" title={reg.reason}>
                        {reg.reason}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenAction(reg, 'APPROVED')}
                            className="flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            onClick={() => handleOpenAction(reg, 'REJECTED')}
                            className="flex items-center gap-1 px-2.5 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Employee</th>
                  <th className="py-3 px-3">Duty Classification</th>
                  <th className="py-3 px-3">Calculated Hours</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-500 mb-2" />
                      <span>Loading pending overtimes...</span>
                    </td>
                  </tr>
                ) : filteredOts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                      <span className="font-semibold text-slate-700 block">Queue Clear</span>
                      <span className="text-xs text-slate-400">No overtime records pending authorization.</span>
                    </td>
                  </tr>
                ) : (
                  filteredOts.map((ot) => (
                    <tr key={ot.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">{formatDate(ot.overtimeDate)}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{ot.employeeName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{ot.employeeCode}</div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800">
                        {formatStatusLabel(ot.overtimeType)}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">
                        {ot.eligibleHours} hrs
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenAction(ot, 'APPROVED')}
                            className="flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Authorize</span>
                          </button>
                          <button
                            onClick={() => handleOpenAction(ot, 'REJECTED')}
                            className="flex items-center gap-1 px-2.5 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Action Dialog */}
      {activeItem && (
        <Modal
          isOpen={!!activeItem}
          onClose={() => setActiveItem(null)}
          title={`${actionType === 'APPROVED' ? 'Approve' : 'Reject'} ${activeTab === 'REGULARIZATIONS' ? 'Regularization' : 'Overtime'}`}
          maxWidth="md"
        >
          <form onSubmit={handleConfirmAction} className="space-y-4 text-xs text-slate-700">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Employee:</span>
                <span className="font-semibold text-slate-900">{activeItem.employeeName} ({activeItem.employeeCode})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span className="font-mono font-semibold">{formatDate(activeItem.attendanceDate || activeItem.overtimeDate)}</span>
              </div>
            </div>

            {activeTab === 'OVERTIME' && actionType === 'APPROVED' && (
              <div>
                <label className="block font-semibold mb-1">Approved Payable Hours</label>
                <input
                  type="number"
                  step="0.25"
                  value={otHours}
                  onChange={(e) => setOtHours(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">Managerial Review Remarks / Justification</label>
              <textarea
                value={approvalRemarks}
                onChange={(e) => setApprovalRemarks(e.target.value)}
                placeholder="Audit comment..."
                rows={3}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`px-4 py-2 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                  actionType === 'APPROVED' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {submitting ? 'Confirming...' : `Confirm ${actionType}`}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
