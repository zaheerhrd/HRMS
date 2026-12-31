import React, { useState, useEffect } from 'react';
import {
  Search,
  Users,
  Eye,
  Plus,
  ArrowRight,
  Handshake,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERConflict } from '../../types/er.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const ConflictManagementView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [conflicts, setConflicts] = useState<ERConflict[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadConflicts();
  }, [selectedCompanyId]);

  const loadConflicts = async () => {
    setLoading(true);
    setError(null);
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/er/conflicts${compParam}`);
      if (!res.ok) throw new Error('Failed to load conflicts');
      const data = await res.json();
      setConflicts(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Workplace Conflict Management & Mediation</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Interpersonal disputes, supervisor friction, and team alignment facilitated through formal conciliation
          </p>
        </div>
      </div>

      {/* Grid */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading conflict records...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg m-4">{error}</div>
        ) : conflicts.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No active workplace conflicts recorded. All teams are operating smoothly.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Conflict #</th>
                  <th className="py-3 px-4">Type & Description</th>
                  <th className="py-3 px-4">Mediator</th>
                  <th className="py-3 px-4">Mediation Date</th>
                  <th className="py-3 px-4">Agreed Terms / Accord</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {conflicts.map((cnf) => (
                  <tr key={cnf.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {cnf.conflictNumber}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-semibold text-slate-800">{cnf.conflictType}</div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">{cnf.description}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                      {cnf.mediatorName || <span className="text-slate-400 italic">Unassigned</span>}
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-600">
                      {cnf.mediationScheduledDate || 'Not scheduled'}
                    </td>
                    <td className="py-3 px-4 max-w-xs text-[11px] text-slate-600">
                      {cnf.agreedTerms || <span className="text-slate-400 italic">Pending accord</span>}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-semibold text-indigo-600">{formatStatusLabel(cnf.status)}</span>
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
