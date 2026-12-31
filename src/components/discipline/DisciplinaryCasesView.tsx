import React, { useState } from 'react';
import {
  Scale,
  Search,
  Plus,
  Filter,
  Eye,
  Send,
  CheckCircle,
  AlertTriangle,
  ChevronRight,
  Shield,
} from 'lucide-react';
import type { DisciplineCase, DisciplineMisconductCategory } from '../../types/discipline.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface DisciplinaryCasesViewProps {
  cases: DisciplineCase[];
  categories: DisciplineMisconductCategory[];
  onOpenCase: (caseItem: DisciplineCase) => void;
  onInitiateCase: () => void;
  onOpenShowCause: (caseItem: DisciplineCase) => void;
  onOpenDecision: (caseItem: DisciplineCase) => void;
}

export const DisciplinaryCasesView: React.FC<DisciplinaryCasesViewProps> = ({
  cases,
  categories,
  onOpenCase,
  onInitiateCase,
  onOpenShowCause,
  onOpenDecision,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStage, setSelectedStage] = useState('ALL');
  const [selectedPriority, setSelectedPriority] = useState('ALL');

  const filtered = cases.filter((c) => {
    if (selectedStage !== 'ALL' && c.currentStage !== selectedStage) return false;
    if (selectedPriority !== 'ALL' && c.priority !== selectedPriority) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchNumber = c.caseNumber?.toLowerCase().includes(term);
      const matchEmp = c.employeeName?.toLowerCase().includes(term) || c.employeeCode?.toLowerCase().includes(term);
      const matchTitle = c.allegedViolation?.toLowerCase().includes(term);
      if (!matchNumber && !matchEmp && !matchTitle) return false;
    }
    return true;
  });

  const priorityBadge = (p: string) => {
    switch (p) {
      case 'CRITICAL':
        return <span className="text-[10px] bg-red-900/60 text-red-300 font-bold px-2 py-0.5 rounded border border-red-700/50">CRITICAL</span>;
      case 'HIGH':
        return <span className="text-[10px] bg-orange-900/60 text-orange-300 font-bold px-2 py-0.5 rounded border border-orange-700/50">HIGH</span>;
      case 'MEDIUM':
        return <span className="text-[10px] bg-blue-900/60 text-blue-300 font-semibold px-2 py-0.5 rounded border border-blue-700/50">MEDIUM</span>;
      default:
        return <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded">LOW</span>;
    }
  };

  const stageBadge = (stage: string) => {
    const map: Record<string, string> = {
      CASE_INITIATION: 'bg-slate-800 text-slate-300',
      INITIAL_REVIEW: 'bg-blue-900/40 text-blue-300 border border-blue-800/40',
      SHOW_CAUSE: 'bg-amber-900/40 text-amber-300 border border-amber-800/40',
      INVESTIGATION: 'bg-purple-900/40 text-purple-300 border border-purple-800/40',
      HEARING: 'bg-indigo-900/40 text-indigo-300 border border-indigo-800/40',
      DECISION: 'bg-teal-900/40 text-teal-300 border border-teal-800/40',
      WARNING_ISSUED: 'bg-orange-900/40 text-orange-300 border border-orange-800/40',
      PENALTY_ENFORCED: 'bg-red-900/40 text-red-300 border border-red-800/40',
      APPEAL: 'bg-pink-900/40 text-pink-300 border border-pink-800/40',
      CLOSED: 'bg-emerald-900/40 text-emerald-300 border border-emerald-800/40',
    };
    return (
      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${map[stage] || 'bg-slate-800 text-slate-300'}`}>
        {formatStatusLabel(stage)}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Search & Action Bar */}
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between shadow-xs">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search case #, employee, violation..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
            />
          </div>

          <select
            value={selectedStage}
            onChange={(e) => setSelectedStage(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 focus:outline-hidden focus:border-indigo-500"
          >
            <option value="ALL">All Stages</option>
            <option value="CASE_INITIATION">1. Case Initiation</option>
            <option value="INITIAL_REVIEW">2. Initial Review</option>
            <option value="SHOW_CAUSE">3. Show Cause Notice</option>
            <option value="INVESTIGATION">4. Investigation</option>
            <option value="HEARING">5. Formal Hearing</option>
            <option value="DECISION">6. Decision</option>
            <option value="WARNING_ISSUED">7. Warning Issued</option>
            <option value="PENALTY_ENFORCED">8. Penalty Enforced</option>
            <option value="APPEAL">9. Appeal</option>
            <option value="CLOSED">10. Closed</option>
          </select>

          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 focus:outline-hidden focus:border-indigo-500"
          >
            <option value="ALL">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>

        <button
          onClick={onInitiateCase}
          className="w-full md:w-auto px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Initiate Disciplinary Case</span>
        </button>
      </div>

      {/* Table Ledger */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Case #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Alleged Violation</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-indigo-400 whitespace-nowrap">
                    {c.caseNumber}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{c.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{c.employeeCode} • {c.departmentName || 'Dept N/A'}</div>
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <div className="font-medium text-slate-200 line-clamp-1">{c.allegedViolation}</div>
                    <div className="text-[10px] text-slate-400">Incident: {formatDate(c.incidentDate)}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="text-slate-300">{c.categoryName || 'General'}</span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {priorityBadge(c.priority)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {stageBadge(c.currentStage)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="text-[10px] font-mono text-slate-400">{formatStatusLabel(c.status)}</span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => onOpenCase(c)}
                        title="Open Case Dossier"
                        className="px-2.5 py-1 bg-indigo-600/30 hover:bg-indigo-600 text-indigo-200 rounded text-[11px] font-medium border border-indigo-500/40 transition-colors flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Dossier</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    No disciplinary cases matching criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
