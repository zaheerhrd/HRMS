import React, { useState, useEffect } from 'react';
import {
  TrendingDown,
  AlertTriangle,
  Search,
  CheckCircle2,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeMovementRequest } from '../../types/movement.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const DemotionsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [demotions, setDemotions] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchDemotions = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const res = await authFetch(
        `/api/movement/requests?companyId=${selectedCompanyId}&movementType=DEMOTION`
      );
      if (res.ok) {
        setDemotions(await res.json());
      }
    } catch (err) {
      console.error('Error fetching demotions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDemotions();
  }, [selectedCompanyId]);

  const filtered = demotions.filter((d) => {
    const term = searchTerm.toLowerCase();
    return (
      d.employeeName?.toLowerCase().includes(term) ||
      d.employeeCode?.toLowerCase().includes(term) ||
      d.reason?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Controlled Demotions & Corrective Reassignments</h2>
        <p className="text-xs text-slate-500">
          Documented grade and title reassignments adhering to organizational governance and legal compliance
        </p>
      </div>

      {/* Compliance Notice Banner */}
      <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900">
          <span className="font-bold">Governance & Compliance Policy:</span> Demotions require documented HR
          verification, prior Performance Improvement Plan (PIP) completion or organizational restructuring
          authorizations, and dual HOD + Executive Management sign-off.
        </div>
      </div>

      {/* Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search demotion records by employee or reason..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          />
        </div>
      </div>

      {/* Cards */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading demotion records...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white border border-slate-200 rounded-2xl">
          <TrendingDown className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="font-semibold text-sm">No demotion records found</p>
          <p className="text-xs text-slate-400 mt-1">
            All employee movements are in good standing without corrective demotion actions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-rose-200 rounded-2xl p-4 shadow-xs"
            >
              <div className="flex items-start justify-between pb-3 border-b border-slate-100 mb-3">
                <div>
                  <div className="text-[10px] font-mono font-bold text-rose-600">{item.requestNumber}</div>
                  <h4 className="text-sm font-bold text-slate-900">{item.employeeName}</h4>
                  <span className="text-[11px] text-slate-400 font-mono">{item.employeeCode}</span>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase rounded bg-rose-100 text-rose-800">
                  {formatStatusLabel(item.status)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl mb-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Previous Grade</span>
                  <div className="font-bold text-slate-800 mt-1">{item.currentGradeName || 'Current Grade'}</div>
                  <div className="text-[11px] text-slate-500">{item.currentDesignationName}</div>
                </div>
                <div className="border-l border-slate-200 pl-3">
                  <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wide block">Reassigned To</span>
                  <div className="font-bold text-rose-900 mt-1">{item.proposedGradeName || 'Proposed Grade'}</div>
                  <div className="text-[11px] text-rose-700">{item.proposedDesignationName}</div>
                </div>
              </div>

              <div className="text-[11px] text-slate-600 bg-rose-50/50 p-2.5 rounded-lg border border-rose-100">
                <span className="font-semibold text-rose-950">Documented Reason:</span> {item.reason}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
