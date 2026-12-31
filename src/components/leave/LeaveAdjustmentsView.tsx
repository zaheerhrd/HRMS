import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveAdjustment, LeaveType } from '../../types/leave.ts';
import { Modal } from '../common/Modal.tsx';
import { DocumentAttachmentField } from '../common/DocumentAttachmentField.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  SlidersHorizontal,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  FileText,
  Search,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';

export const LeaveAdjustmentsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [adjustments, setAdjustments] = useState<LeaveAdjustment[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [leaveTypesList, setLeaveTypesList] = useState<LeaveType[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form state
  const [employeeId, setEmployeeId] = useState('');
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [adjustmentType, setAdjustmentType] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [quantity, setQuantity] = useState('1.00');
  const [reason, setReason] = useState('');
  const [supportingDocumentUrl, setSupportingDocumentUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchAdjustments = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [adjRes, empRes, typesRes] = await Promise.all([
        authFetch(`/api/leave/adjustments${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
        authFetch(`/api/leave/types${compParam}`),
      ]);

      if (adjRes.ok) {
        const data = await adjRes.json();
        setAdjustments(data.adjustments || []);
      }
      if (empRes.ok) {
        const data = await empRes.json();
        const emps = (data.employees || data || []).filter(
          (e: any) => !isEmployeeProfileLocked(e)
        );
        setEmployeesList(emps);
        setEmployeeId((prev) =>
          prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
        );
      }
      if (typesRes.ok) {
        const data = await typesRes.json();
        const tps = data.leaveTypes || [];
        setLeaveTypesList(tps);
        if (tps.length > 0 && !leaveTypeId) setLeaveTypeId(tps[0].id);
      }
    } catch (err) {
      console.error('Error fetching adjustments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdjustments();
  }, [selectedCompany]);

  const handleCreateAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId || !leaveTypeId || !reason.trim() || Number(quantity) <= 0) {
      setErrorMsg('Please fill in all mandatory fields with valid quantity');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await authFetch('/api/leave/adjustments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId,
          leaveTypeId,
          adjustmentType,
          quantity,
          reason,
          supportingDocumentUrl: supportingDocumentUrl || null,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setReason('');
        setQuantity('1.00');
        fetchAdjustments();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to create adjustment');
      }
    } catch (err: any) {
      console.error('Adjustment error:', err);
      setErrorMsg('Error creating adjustment');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = adjustments.filter(
    (a) =>
      a.adjustmentNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.employeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.employeeCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.leaveTypeName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Leave Balance Adjustments</h2>
          <p className="text-xs text-slate-500">
            Authorized manual balance credits and debits with mandatory justification. All adjustments create auditable ledger transactions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search adjustments..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 w-56"
            />
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Adjustment
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3">Adjustment #</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Leave Type</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3 text-center">Quantity</th>
              <th className="px-4 py-3">Reason / Justification</th>
              <th className="px-4 py-3">Adjusted By</th>
              <th className="px-4 py-3 text-right">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  Loading adjustments...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  No manual adjustments recorded.
                </td>
              </tr>
            ) : (
              filtered.map((adj) => (
                <tr key={adj.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 font-mono font-bold text-blue-700">{adj.adjustmentNumber}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{adj.employeeName}</div>
                    <div className="text-[11px] text-slate-400 font-mono">{adj.employeeCode}</div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">{adj.leaveTypeName}</td>
                  <td className="px-4 py-3">
                    {adj.adjustmentType === 'CREDIT' ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1 w-max">
                        <ArrowUpRight className="w-3 h-3" /> Credit (+)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 flex items-center gap-1 w-max">
                        <ArrowDownLeft className="w-3 h-3" /> Debit (−)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-slate-900 text-sm">
                    {adj.adjustmentType === 'CREDIT' ? `+${adj.quantity}` : `-${adj.quantity}`} days
                  </td>
                  <td className="px-4 py-3 max-w-xs truncate text-slate-700" title={adj.reason}>
                    {adj.reason}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{adj.adjustedByName}</td>
                  <td className="px-4 py-3 text-right text-slate-400">
                    {formatDate(adj.createdAt)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Record Leave Balance Adjustment" maxWidth="xl">
        <form onSubmit={handleCreateAdjustment} className="space-y-4 text-xs text-slate-700">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block font-semibold mb-1">
              Employee <span className="text-rose-500">*</span>
            </label>
            <EmployeeSearchSelect
              employees={employeesList}
              value={employeeId}
              onChange={(val) => setEmployeeId(val)}
              placeholder="Search employee by ID or name..."
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Leave Type *</label>
              <select
                value={leaveTypeId}
                onChange={(e) => setLeaveTypeId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                required
              >
                {leaveTypesList.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.leaveName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Adjustment Action *</label>
              <select
                value={adjustmentType}
                onChange={(e) => setAdjustmentType(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                required
              >
                <option value="CREDIT">CREDIT (+ Add Days)</option>
                <option value="DEBIT">DEBIT (− Deduct Days)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Quantity (Days) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold"
              required
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Reason / Justification <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="State policy clause, management approval reference, or discrepancy resolution..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              required
            />
          </div>

          <div>
            <DocumentAttachmentField
              label="Supporting Sanction Letter / Document (Optional)"
              helperText="Upload official management sanction or approved adjustment memo (PDF, JPG, PNG, DOCX)"
              moduleName="leaves"
              value={supportingDocumentUrl}
              onChange={(doc) => setSupportingDocumentUrl(doc ? doc.url : '')}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-100 font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-sm"
            >
              {submitting ? 'Recording...' : 'Commit Adjustment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
