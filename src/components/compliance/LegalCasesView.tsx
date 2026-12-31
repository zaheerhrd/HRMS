import React, { useState, useEffect } from 'react';
import {
  Scale,
  Plus,
  Search,
  Calendar,
  Building2,
  DollarSign,
  AlertTriangle,
  Clock,
  Loader2,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { ComplianceLegalCase } from '../../types/compliance.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface LegalCasesViewProps {
  onOpenAddCase: () => void;
}

export const LegalCasesView: React.FC<LegalCasesViewProps> = ({ onOpenAddCase }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [cases, setCases] = useState<ComplianceLegalCase[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchCases();
  }, [selectedCompanyId]);

  const fetchCases = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/compliance/legal-cases');
      if (res.ok) {
        const json = await res.json();
        setCases(json.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = cases.filter((c) => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      c.caseTitle.toLowerCase().includes(q) ||
      c.caseReference.toLowerCase().includes(q) ||
      c.courtAuthority.toLowerCase().includes(q) ||
      (c.legalCounsel && c.legalCounsel.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Top Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by suit #, title, court, or counsel..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>
        </div>

        <button
          onClick={onOpenAddCase}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Register New Legal Court Case</span>
        </button>
      </div>

      {/* Legal Cases Grid */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
          <p className="text-xs">Loading legal litigation records...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Scale className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-slate-700">No active legal cases on record</h4>
          <p className="text-xs text-slate-400 mt-1">Labour court, industrial tribunal, and claim filings will appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white text-slate-900 p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-indigo-300 transition-all space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-purple-50 text-purple-700 border border-purple-200 uppercase tracking-wider">
                      {formatStatusLabel(item.caseType)}
                    </span>
                    <span className="ml-2 font-mono text-[10px] text-slate-400">
                      {item.caseReference}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {formatStatusLabel(item.currentStatus)}
                  </span>
                </div>

                <h4 className="font-bold text-sm text-slate-900 leading-snug">
                  {item.caseTitle}
                </h4>

                <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-2">
                  <p>{item.caseSubject}</p>
                  {item.ordersJudgmentsSummary && (
                    <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-700">
                      <strong>Latest Proceedings / Order:</strong> {item.ordersJudgmentsSummary}
                    </div>
                  )}
                  {item.requiredActions && (
                    <div className="text-[11px] text-indigo-800 font-medium">
                      <strong>Required Action:</strong> {item.requiredActions}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 text-[11px] text-slate-600">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Court / Forum:</span>
                    <span className="font-semibold text-slate-800">{item.courtAuthority}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Counsel:</span>
                    <span className="font-medium text-slate-800">{item.legalCounsel || 'In-House'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Financial Exposure:</span>
                    <span className="font-mono font-bold text-rose-700">PKR {Number(item.financialExposure || 0).toLocaleString()}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-500">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>Filed: {item.filingDate}</span>
                </div>
                {item.nextHearingDate && (
                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 font-bold border border-purple-200">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Next Hearing: {item.nextHearingDate}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
