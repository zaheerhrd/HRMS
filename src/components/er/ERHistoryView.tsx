import React, { useState, useEffect } from 'react';
import { History, Shield, Clock, Search, ArrowRight, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';

interface ERHistoryViewProps {
  onOpenCaseDetails: (id: string) => void;
}

export const ERHistoryView: React.FC<ERHistoryViewProps> = ({ onOpenCaseDetails }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [historyItems, setHistoryItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadHistory();
  }, [selectedCompanyId]);

  const loadHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/er/dashboard-stats${compParam}`);
      if (!res.ok) throw new Error('Failed to load history');
      const data = await res.json();
      setHistoryItems(data.recentActivities || []);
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
          <h2 className="text-sm font-semibold text-slate-900">Employee Relations Historical Audit Trail</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Immutable chronology of case creation, investigation actions, hearings, and resolution outcomes
          </p>
        </div>
      </div>

      {/* Timeline Stream */}
      <div className="p-6 bg-white rounded-xl border border-slate-200 shadow-xs">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading audit stream...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg">{error}</div>
        ) : historyItems.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">No audit events recorded yet.</div>
        ) : (
          <div className="relative border-l border-slate-200 ml-4 pl-6 space-y-6">
            {historyItems.map((item) => (
              <div key={item.id} className="relative group">
                <div className="absolute -left-[31px] top-1 w-3 h-3 rounded-full bg-indigo-600 border-2 border-white ring-2 ring-indigo-100" />
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-slate-900">{item.title}</span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {new Date(item.createdAt).toLocaleString()} · {item.actionByName || 'System'}
                  </span>
                </div>
                {item.details && (
                  <p className="text-xs text-slate-600 mt-1 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    {item.details}
                  </p>
                )}
                {item.caseId && (
                  <button
                    onClick={() => onOpenCaseDetails(item.caseId)}
                    className="mt-2 text-xs font-medium text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                  >
                    <span>View associated case dossier</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
