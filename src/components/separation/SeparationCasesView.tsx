import React, { useState } from 'react';
import {
  UserMinus,
  Search,
  Filter,
  Plus,
  Eye,
  Calendar,
  Building2,
  CheckCircle2,
  Clock,
  Layers,
} from 'lucide-react';
import type { SeparationCase, SeparationType, SeparationStatus } from '../../types/separation.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import { formatDate } from '../../utils/dateUtils.ts';

interface SeparationCasesViewProps {
  cases: SeparationCase[];
  onOpenCase: (caseItem: SeparationCase) => void;
  onInitiateCase: () => void;
  filterType?: SeparationType | null;
}

export const SeparationCasesView: React.FC<SeparationCasesViewProps> = ({
  cases,
  onOpenCase,
  onInitiateCase,
  filterType = null,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>(filterType || 'ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filtered = cases.filter((c) => {
    if (typeFilter !== 'ALL' && c.separationType !== typeFilter) return false;
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;

    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;

    return (
      c.caseNumber.toLowerCase().includes(q) ||
      (c.employeeName && c.employeeName.toLowerCase().includes(q)) ||
      (c.employeeCode && c.employeeCode.toLowerCase().includes(q)) ||
      (c.departmentName && c.departmentName.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Top Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3 flex-1 max-w-lg">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by case #, employee name, or code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
          >
            <option value="ALL">All Separation Types</option>
            <option value="RESIGNATION">Resignation</option>
            <option value="TERMINATION">Termination</option>
            <option value="DISMISSAL">Dismissal</option>
            <option value="RETIREMENT">Retirement</option>
            <option value="CONTRACT_EXPIRY">Contract Expiry</option>
            <option value="POSITION_ABOLITION">Position Abolition</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="NOTICE_PERIOD">Notice Period</option>
            <option value="CLEARANCE_PENDING">Clearance Pending</option>
            <option value="SETTLEMENT_PENDING">Settlement Pending</option>
            <option value="COMPLETED">Completed / Closed</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onInitiateCase}
          className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Separation Case</span>
        </button>
      </div>

      {/* Cases Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
            <tr>
              <th className="py-3 px-4">Case #</th>
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">Current Stage</th>
              <th className="py-3 px-4">Notice Days</th>
              <th className="py-3 px-4">Last Working Date</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-400">
                  No separation cases match the selected filters.
                </td>
              </tr>
            ) : (
              filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">
                    {c.caseNumber}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-800">{c.employeeName}</div>
                    <div className="text-[11px] text-slate-400">
                      {c.employeeCode} • {c.departmentName}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900">
                      {formatStatusLabel(c.separationType)}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">
                      {formatStatusLabel(c.currentStage)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {c.contractualNoticeDays} Days
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800">
                    {formatDate(c.approvedLastWorkingDate || c.proposedLastWorkingDate, '—')}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      c.status === 'COMPLETED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : c.status === 'NOTICE_PERIOD'
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {formatStatusLabel(c.status)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenCase(c)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Dossier</span>
                    </button>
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
