import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Award,
  DollarSign,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  ArrowRight,
  Star,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeMovementRequest } from '../../types/movement.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const PromotionsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [promotions, setPromotions] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchPromotions = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const res = await authFetch(
        `/api/movement/requests?companyId=${selectedCompanyId}&movementType=PROMOTION`
      );
      if (res.ok) {
        setPromotions(await res.json());
      }
    } catch (err) {
      console.error('Error fetching promotions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPromotions();
  }, [selectedCompanyId]);

  const filtered = promotions.filter((p) => {
    const term = searchTerm.toLowerCase();
    return (
      p.employeeName?.toLowerCase().includes(term) ||
      p.employeeCode?.toLowerCase().includes(term) ||
      p.proposedDesignationName?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Merit & Appraisal Promotions</h2>
          <p className="text-xs text-slate-500">
            Controlled elevation of employee designations, job positions, and salary scales based on performance
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search promoted employees, designations, or employee IDs..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          />
        </div>
      </div>

      {/* Promotions Cards Grid */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading promotion records...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white border border-slate-200 rounded-2xl">
          <TrendingUp className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="font-semibold text-sm">No promotion records found</p>
          <p className="text-xs text-slate-400 mt-1">Initiate a promotion from the Movement Requests screen.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs hover:border-purple-300 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between pb-3 border-b border-slate-100 mb-3">
                  <div>
                    <div className="text-[10px] font-mono font-bold text-purple-700">{item.requestNumber}</div>
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{item.employeeName}</span>
                      {item.performanceRating && (
                        <span className="text-[10px] bg-purple-100 text-purple-800 font-extrabold px-1.5 py-0.2 rounded flex items-center gap-0.5">
                          <Star className="w-2.5 h-2.5 fill-purple-600 text-purple-600" />
                          <span>{item.performanceRating}</span>
                        </span>
                      )}
                    </h4>
                    <span className="text-[11px] text-slate-400 font-mono">{item.employeeCode}</span>
                  </div>

                  <span
                    className={`px-2 py-0.5 text-[10px] font-extrabold uppercase rounded ${
                      item.status === 'IMPLEMENTED'
                        ? 'bg-blue-100 text-blue-800'
                        : item.status === 'APPROVED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {formatStatusLabel(item.status)}
                  </span>
                </div>

                {/* Promotion Comparison Matrix */}
                <div className="grid grid-cols-2 gap-3 p-3 bg-purple-50/40 border border-purple-100 rounded-xl mb-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">
                      Prior Assignment
                    </span>
                    <div className="font-semibold text-slate-800 mt-1">
                      {item.currentDesignationName || 'Designation'}
                    </div>
                    <div className="text-[11px] text-slate-500">Grade: {item.currentGradeName || 'Current'}</div>
                  </div>

                  <div className="border-l border-purple-200 pl-3">
                    <span className="text-[10px] font-bold text-purple-700 uppercase tracking-wide block flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-purple-600" />
                      <span>Promoted To</span>
                    </span>
                    <div className="font-bold text-purple-950 mt-1">
                      {item.proposedDesignationName || 'New Designation'}
                    </div>
                    <div className="text-[11px] text-purple-800 font-semibold">
                      Grade: {item.proposedGradeName || 'Proposed'}
                    </div>
                  </div>
                </div>

                {/* Salary Revision Info if attached */}
                {item.proposedGrossSalary && (
                  <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg text-xs mb-3">
                    <span className="text-slate-500 font-medium">Proposed Compensation:</span>
                    <span className="font-mono font-bold text-emerald-700">
                      PKR {Number(item.proposedGrossSalary).toLocaleString()} Gross / mo
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                <span>
                  Effective: <strong className="text-slate-700">{formatDate(item.effectiveDate)}</strong>
                </span>
                <span className="truncate max-w-[220px]" title={item.reason}>
                  {item.reason}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
