import React, { useState, useEffect } from 'react';
import {
  Search,
  Plus,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Eye,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERCase } from '../../types/er.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface GrievancesViewProps {
  onOpenCaseDetails: (id: string) => void;
  onOpenNewCase: (type?: 'GRIEVANCE') => void;
}

export const GrievancesView: React.FC<GrievancesViewProps> = ({
  onOpenCaseDetails,
  onOpenNewCase,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [cases, setCases] = useState<ERCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    loadGrievances();
  }, [selectedCompanyId, statusFilter]);

  const loadGrievances = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.append('caseType', 'GRIEVANCE');
      if (selectedCompanyId) params.append('companyId', selectedCompanyId);
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (search.trim()) params.append('search', search.trim());

      const res = await authFetch(`/api/er/cases?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load grievances');
      const data = await res.json();
      setCases(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadGrievances();
  };

  return (
    <div className="space-y-4">
      {/* Search and Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search grievances by #, subject, or employee..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500 bg-slate-50/50"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="HEARING">Hearing</option>
            <option value="RESOLUTION_PROPOSED">Resolution Proposed</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
            <option value="ESCALATED">Escalated (Appealed)</option>
          </select>

          <button
            onClick={() => onOpenNewCase('GRIEVANCE')}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Submit Grievance</span>
          </button>
        </div>
      </div>

      {/* Grievances Data Grid */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading grievance register...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg m-4">{error}</div>
        ) : cases.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No formal grievances logged. Click &quot;Submit Grievance&quot; to file a matter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Grievance #</th>
                  <th className="py-3 px-4">Subject & Scope</th>
                  <th className="py-3 px-4">Grievant</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Target SLA</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Assigned Officer</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cases.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => onOpenCaseDetails(c.id)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {c.caseNumber}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-medium text-slate-900 truncate">{c.subject}</div>
                      <div className="text-[11px] text-slate-400 truncate">{c.desiredOutcome || c.description}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{c.employeeName || 'Anonymous'}</div>
                      <div className="text-[10px] text-slate-400">{c.departmentName || '—'}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                      {c.categoryName || 'General Grievance'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                      {c.targetResolutionDate || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-medium text-indigo-600">{formatStatusLabel(c.status)}</span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                      {c.assignedUserName || <span className="text-slate-400 italic">Unassigned</span>}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenCaseDetails(c.id);
                        }}
                        className="text-xs text-indigo-600 group-hover:text-indigo-800 font-medium inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
