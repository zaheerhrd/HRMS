import React, { useState, useEffect } from 'react';
import { Layers, Search, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeMovementRequest } from '../../types/movement.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const GradeChangesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [gradesList, setGradesList] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchGrades = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const res = await authFetch(
        `/api/movement/requests?companyId=${selectedCompanyId}&movementType=GRADE_CHANGE`
      );
      if (res.ok) {
        setGradesList(await res.json());
      }
    } catch (err) {
      console.error('Error fetching grade changes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGrades();
  }, [selectedCompanyId]);

  const filtered = gradesList.filter((g) => {
    const term = searchTerm.toLowerCase();
    return (
      g.employeeName?.toLowerCase().includes(term) ||
      g.proposedGradeName?.toLowerCase().includes(term) ||
      g.currentGradeName?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Grade & Salary Band Changes</h2>
        <p className="text-xs text-slate-500">
          Organizational grading scale progression, band restructuring, and pay level adjustments
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by employee name or grade..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading grade changes...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white border border-slate-200 rounded-2xl">
          <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="font-semibold text-sm">No grade change requests found</p>
          <p className="text-xs text-slate-400 mt-1">Initiate a grade change via the Movement Requests screen.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div key={item.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <div className="flex items-start justify-between pb-3 border-b border-slate-100 mb-3">
                <div>
                  <div className="text-[10px] font-mono font-bold text-emerald-600">{item.requestNumber}</div>
                  <h4 className="text-sm font-bold text-slate-900">{item.employeeName}</h4>
                  <span className="text-[11px] text-slate-400 font-mono">{item.employeeCode}</span>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase rounded bg-emerald-50 text-emerald-700">
                  {formatStatusLabel(item.status)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl mb-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">
                    Current Grade
                  </span>
                  <div className="font-semibold text-slate-800 mt-1">{item.currentGradeName || 'Current Grade'}</div>
                </div>
                <div className="border-l border-slate-200 pl-3">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wide block">
                    Target Grade
                  </span>
                  <div className="font-bold text-emerald-900 mt-1">{item.proposedGradeName || 'Target Grade'}</div>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 flex items-center justify-between">
                <span>Effective: {formatDate(item.effectiveDate)}</span>
                <span className="truncate max-w-[200px]" title={item.reason}>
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
