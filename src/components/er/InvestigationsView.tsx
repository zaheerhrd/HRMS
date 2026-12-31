import React, { useState, useEffect } from 'react';
import {
  Search,
  Shield,
  Eye,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERInvestigation } from '../../types/er.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface InvestigationsViewProps {
  onOpenCaseDetails: (id: string) => void;
}

export const InvestigationsView: React.FC<InvestigationsViewProps> = ({ onOpenCaseDetails }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [investigations, setInvestigations] = useState<ERInvestigation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    loadInvestigations();
  }, [selectedCompanyId, statusFilter]);

  const loadInvestigations = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedCompanyId) params.append('companyId', selectedCompanyId);
      if (statusFilter !== 'ALL') params.append('status', statusFilter);

      const res = await authFetch(`/api/er/investigations?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load investigations');
      const data = await res.json();
      setInvestigations(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Investigations Dossier & Inquiries</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Structured probe, evidence collection, witness interview statements, and objective findings
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="ON_HOLD">On Hold</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Investigations List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading investigations...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg m-4">{error}</div>
        ) : investigations.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No active or archived investigations on file for this organization.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Investigation #</th>
                  <th className="py-3 px-4">Associated Case</th>
                  <th className="py-3 px-4">Lead Investigator</th>
                  <th className="py-3 px-4">Start / Target Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Conclusion</th>
                  <th className="py-3 px-4">Disciplinary Referral</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {investigations.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => onOpenCaseDetails(inv.caseId)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {inv.investigationNumber}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-mono text-indigo-600 font-medium">{inv.caseNumber}</div>
                      <div className="text-slate-700 truncate">{inv.caseSubject}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-800">
                      {inv.leadInvestigatorName || 'Unassigned'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-slate-500">
                      <div>{inv.startDate || '—'}</div>
                      <div className="text-slate-400">Target: {inv.targetCompletionDate || 'Not set'}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-semibold text-slate-800">{formatStatusLabel(inv.status)}</span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {inv.conclusion ? (
                        <span className="font-medium text-slate-700">{inv.conclusion}</span>
                      ) : (
                        <span className="text-slate-400 italic">Inquiry Open</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {inv.disciplinaryReferral ? (
                        <span className="text-rose-600 font-semibold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Referred</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenCaseDetails(inv.caseId);
                        }}
                        className="text-xs text-indigo-600 group-hover:text-indigo-800 font-medium inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Case Dossier</span>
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
