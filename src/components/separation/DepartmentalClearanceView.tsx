import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Building2,
  Layers,
  Search,
  Filter,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { consolidateClearanceTasksByDepartment } from '../../utils/clearanceConsolidation.ts';
import type { SeparationClearanceTask } from '../../types/separation.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const DepartmentalClearanceView: React.FC = () => {
  const { authFetch } = useAuth();
  const [tasks, setTasks] = useState<SeparationClearanceTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');

  useEffect(() => {
    fetchTasks();
  }, []);

  const fetchTasks = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/separation/clearance-tasks');
      if (res.ok) {
        const json = await res.json();
        setTasks(consolidateClearanceTasksByDepartment(json.data || []));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: string) => {
    try {
      const remarks = prompt(`Enter remarks for marking ${newStatus}:`);
      if (remarks === null) return;
      await authFetch(`/api/separation/clearance-tasks/${id}/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus, remarks, syncDepartmentTasks: true }),
      });
      fetchTasks();
    } catch (err) {
      console.error(err);
    }
  };

  const filtered = tasks.filter((t) => {
    if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
    if (deptFilter !== 'ALL' && t.departmentCode !== deptFilter) return false;
    return true;
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <h3 className="font-bold text-slate-800 text-sm">Departmental Clearance Matrix</h3>
          <p className="text-xs text-slate-500">
            Cross-departmental checklists across Line Manager, IT, HR, Finance, Assets, Admin, Stores & Security
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white text-slate-800 [color-scheme:light]"
          >
            <option value="ALL">All Departments</option>
            <option value="LINE_MANAGER">Line Manager</option>
            <option value="HR">Human Resources</option>
            <option value="IT">IT & Systems</option>
            <option value="FINANCE_ACCOUNTS">Finance & Accounts</option>
            <option value="ADMIN_FACILITIES">Admin & Facilities</option>
            <option value="COMPANY_ASSETS">Company Assets</option>
            <option value="STORES_INVENTORY">Stores & Inventory</option>
            <option value="SECURITY">Security & Access</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white text-slate-800 [color-scheme:light]"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="CLEARED">Cleared</option>
            <option value="ISSUE_REPORTED">Issue Reported</option>
            <option value="WAIVED">Waived</option>
          </select>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
            <tr>
              <th className="py-3 px-4">Department</th>
              <th className="py-3 px-4">Checklist Items</th>
              <th className="py-3 px-4">Recovery Assessed</th>
              <th className="py-3 px-4">Remarks</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-amber-600 mb-1" />
                  <span>Loading clearance tasks...</span>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  No clearance tasks match the selected criteria.
                </td>
              </tr>
            ) : (
              filtered.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-semibold text-slate-800 block">{t.departmentName}</span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {t.departmentCode}{t.caseNumber ? ` • ${t.caseNumber}` : ''}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600 max-w-md">
                    {t.taskDescription || t.checklistSummary || 'Standard handover task'}
                  </td>
                  <td className="py-3 px-4 font-semibold text-rose-600">
                    {t.recoveryAmountAssessed && Number(t.recoveryAmountAssessed) > 0
                      ? `PKR ${Number(t.recoveryAmountAssessed).toLocaleString()}`
                      : '—'}
                  </td>
                  <td className="py-3 px-4 text-slate-500">
                    {t.remarks || '—'}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      t.status === 'CLEARED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : t.status === 'ISSUE_REPORTED'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {formatStatusLabel(t.status)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {t.status !== 'CLEARED' ? (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(t.id, 'CLEARED')}
                        className="px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        Clear
                      </button>
                    ) : (
                      <span className="text-emerald-600 font-semibold text-xs">Cleared</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
