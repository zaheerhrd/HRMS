import React, { useState, useEffect } from 'react';
import { AlertCircle, Clock, CheckCircle2, ArrowRight, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

interface PendingActionsViewProps {
  onOpenCaseDetails: (id: string) => void;
}

export const PendingActionsView: React.FC<PendingActionsViewProps> = ({ onOpenCaseDetails }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [actions, setActions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPendingActions();
  }, [selectedCompanyId]);

  const loadPendingActions = async () => {
    setLoading(true);
    setError(null);
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/er/pending-actions${compParam}`);
      if (!res.ok) throw new Error('Failed to load pending actions queue');
      const data = await res.json();
      setActions(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Info */}
      <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Pending Actions & Workflows Queue</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Operational bottlenecks requiring HR officer acknowledgement, investigation progress, or follow-up
          </p>
        </div>
        <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded">
          {actions.length} Action{actions.length === 1 ? '' : 's'} Due
        </span>
      </div>

      {/* Action Items List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading pending actions queue...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg m-4">{error}</div>
        ) : actions.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500" />
            <span>All action items up-to-date! No pending acknowledgements or overdue investigations.</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {actions.map((act, index) => (
              <div
                key={index}
                onClick={() => act.itemType === 'CASE' && onOpenCaseDetails(act.id)}
                className="p-4 hover:bg-slate-50/80 transition-colors cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 group"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {act.itemType}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-800">{act.caseNumber}</span>
                    <span className="text-xs text-slate-600 font-medium">{act.actionNeeded}</span>
                  </div>
                  <h4 className="text-xs text-slate-700">{act.subject}</h4>
                </div>

                <div className="text-left sm:text-right shrink-0 space-y-1">
                  <div className="text-xs text-slate-400">
                    Due: {act.date ? formatDate(act.date) : 'Immediate'}
                  </div>
                  <div className="text-xs font-medium text-indigo-600 group-hover:text-indigo-800 flex items-center gap-1 justify-end">
                    <span>Inspect item</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
