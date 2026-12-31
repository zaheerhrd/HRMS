import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Eye,
  Plus,
  ArrowRight,
  ShieldAlert,
  Clock,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERResolution } from '../../types/er.ts';

interface ResolutionsViewProps {
  onOpenCaseDetails: (id: string) => void;
}

export const ResolutionsView: React.FC<ResolutionsViewProps> = ({ onOpenCaseDetails }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [resolutions, setResolutions] = useState<ERResolution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Appeal Modal State
  const [activeAppealResolution, setActiveAppealResolution] = useState<ERResolution | null>(null);
  const [appealReason, setAppealReason] = useState('');
  const [isSubmittingAppeal, setIsSubmittingAppeal] = useState(false);

  useEffect(() => {
    loadResolutions();
  }, [selectedCompanyId]);

  const loadResolutions = async () => {
    setLoading(true);
    setError(null);
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/er/resolutions${compParam}`);
      if (!res.ok) throw new Error('Failed to load resolutions');
      const data = await res.json();
      setResolutions(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEmployeeAccept = async (resId: string) => {
    try {
      const res = await authFetch(`/api/er/resolutions/${resId}/employee-response`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          response: 'ACCEPTED',
          remarks: 'Employee signed off and accepted proposed resolution terms.',
        }),
      });
      if (!res.ok) throw new Error('Failed to record acceptance');
      loadResolutions();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleLodgeAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAppealResolution) return;

    setIsSubmittingAppeal(true);
    try {
      const res = await authFetch(`/api/er/resolutions/${activeAppealResolution.id}/employee-response`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          response: 'APPEALED',
          appealReason,
        }),
      });
      if (!res.ok) throw new Error('Failed to lodge appeal');
      setActiveAppealResolution(null);
      setAppealReason('');
      loadResolutions();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsSubmittingAppeal(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Case Resolutions & Employee Appeals</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Formal findings, corrective and preventive action directives, employee accords, and appeal reviews
          </p>
        </div>
      </div>

      {/* Grid */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading resolutions...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg m-4">{error}</div>
        ) : resolutions.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No formal resolutions on record.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Resolution #</th>
                  <th className="py-3 px-4">Associated Case</th>
                  <th className="py-3 px-4">Resolution Type & Decision</th>
                  <th className="py-3 px-4">Corrective Action</th>
                  <th className="py-3 px-4">Acceptance Status</th>
                  <th className="py-3 px-4">Appeal Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resolutions.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {r.resolutionNumber}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono text-indigo-600 font-medium">{r.caseNumber}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[160px]">{r.caseSubject}</div>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-semibold text-slate-800">{r.resolutionType}</div>
                      <div className="text-[11px] text-slate-600 line-clamp-2">{r.decisionSummary}</div>
                    </td>
                    <td className="py-3 px-4 max-w-xs text-[11px] text-slate-600">
                      {r.correctiveActions || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`font-semibold ${r.employeeAcceptanceStatus === 'ACCEPTED' ? 'text-emerald-600' : r.employeeAcceptanceStatus === 'APPEALED' ? 'text-rose-600' : 'text-amber-600'}`}>
                        {r.employeeAcceptanceStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {r.appealStatus && r.appealStatus !== 'NONE' ? (
                        <span className="font-semibold text-rose-600">{r.appealStatus}</span>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {r.employeeAcceptanceStatus === 'PENDING' && (
                        <>
                          <button
                            onClick={() => handleEmployeeAccept(r.id)}
                            className="px-2 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => setActiveAppealResolution(r)}
                            className="px-2 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded border border-rose-200"
                          >
                            Lodge Appeal
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => onOpenCaseDetails(r.caseId)}
                        className="text-xs text-indigo-600 hover:text-indigo-800 font-medium inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Case</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Lodge Appeal Modal */}
      {activeAppealResolution && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">Lodge Formal Grievance Appeal</h3>
              <button onClick={() => setActiveAppealResolution(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleLodgeAppeal} className="p-6 space-y-4">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs">
                <strong>Resolution:</strong> {activeAppealResolution.resolutionNumber}
                <p className="text-slate-600 mt-1">{activeAppealResolution.decisionSummary}</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Grounds for Appeal <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  placeholder="Detail the specific findings disputed, new evidence, or procedural objections..."
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveAppealResolution(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAppeal}
                  className="px-4 py-2 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
                >
                  {isSubmittingAppeal ? 'Submitting...' : 'Lodge Formal Appeal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
