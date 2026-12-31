import React, { useState, useEffect } from 'react';
import { Plus, Eye, Clock, CheckCircle2, AlertCircle, Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface MyCasesViewProps {
  onOpenCaseDetails: (id: string) => void;
  onOpenNewCase: () => void;
}

export const MyCasesView: React.FC<MyCasesViewProps> = ({ onOpenCaseDetails, onOpenNewCase }) => {
  const { authFetch, dbUser } = useAuth();
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadMyCases();
  }, []);

  const loadMyCases = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/er/my-cases');
      if (!res.ok) throw new Error('Failed to load my cases');
      const data = await res.json();
      setCases(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Self-Service Banner */}
      <div className="p-4 bg-linear-to-r from-indigo-900 to-slate-900 rounded-xl text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base font-semibold">Employee Self-Service Relations Portal</h2>
          </div>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            Submit confidential complaints, workplace grievances, or policy review requests. Your identity is safeguarded under strict organizational anti-retaliation policies.
          </p>
        </div>

        <button
          onClick={onOpenNewCase}
          className="px-4 py-2 text-xs font-semibold text-slate-900 bg-white rounded-lg hover:bg-slate-100 transition-colors shadow-sm flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4 text-indigo-600" />
          <span>Submit New Case</span>
        </button>
      </div>

      {/* Cases List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            My Logged Cases & Grievances ({cases.length})
          </h3>
          <span className="text-xs text-slate-400">Strictly Confidential to You & HR Lead</span>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading your cases...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg m-4">{error}</div>
        ) : cases.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            You do not currently have any active or past employee relations cases on file.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {cases.map((c) => (
              <div
                key={c.id}
                onClick={() => onOpenCaseDetails(c.id)}
                className="p-4 hover:bg-slate-50/80 transition-colors cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                      {c.caseNumber}
                    </span>
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      {formatStatusLabel(c.caseType)}
                    </span>
                    <span className="text-xs text-indigo-600 font-semibold">{formatStatusLabel(c.status)}</span>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">{c.subject}</h4>
                  <p className="text-xs text-slate-500 line-clamp-1">{c.description}</p>
                </div>

                <div className="text-left sm:text-right shrink-0 space-y-1">
                  <div className="text-xs text-slate-400">
                    Logged: {formatDate(c.createdAt)}
                  </div>
                  {c.targetResolutionDate && (
                    <div className="text-[11px] text-slate-500">
                      Target Resolution: {c.targetResolutionDate}
                    </div>
                  )}
                  <button className="text-xs text-indigo-600 hover:text-indigo-800 font-medium inline-flex items-center gap-1 mt-1">
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Case Dossier</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
