import React, { useState, useEffect } from 'react';
import { Award, Search, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeMovementRequest } from '../../types/movement.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const DesignationChangesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [designations, setDesignations] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchDesignations = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const res = await authFetch(
        `/api/movement/requests?companyId=${selectedCompanyId}&movementType=DESIGNATION_CHANGE`
      );
      if (res.ok) {
        setDesignations(await res.json());
      }
    } catch (err) {
      console.error('Error fetching designation changes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDesignations();
  }, [selectedCompanyId]);

  const filtered = designations.filter((d) => {
    const term = searchTerm.toLowerCase();
    return (
      d.employeeName?.toLowerCase().includes(term) ||
      d.proposedDesignationName?.toLowerCase().includes(term) ||
      d.currentDesignationName?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Designation & Title Adjustments</h2>
        <p className="text-xs text-slate-500">
          Re-designations, role title harmonizations, and functional specialty alignment
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by employee or designation title..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading designation changes...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white border border-slate-200 rounded-2xl">
          <Award className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="font-semibold text-sm">No designation change requests found</p>
          <p className="text-xs text-slate-400 mt-1">Initiate re-designation via the Movement Requests screen.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div key={item.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <div className="flex items-start justify-between pb-3 border-b border-slate-100 mb-3">
                <div>
                  <div className="text-[10px] font-mono font-bold text-indigo-600">{item.requestNumber}</div>
                  <h4 className="text-sm font-bold text-slate-900">{item.employeeName}</h4>
                  <span className="text-[11px] text-slate-400 font-mono">{item.employeeCode}</span>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase rounded bg-amber-50 text-amber-700">
                  {formatStatusLabel(item.status)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl mb-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">
                    Former Designation
                  </span>
                  <div className="font-semibold text-slate-800 mt-1">{item.currentDesignationName}</div>
                </div>
                <div className="border-l border-slate-200 pl-3">
                  <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wide block">
                    New Designation
                  </span>
                  <div className="font-bold text-indigo-900 mt-1">{item.proposedDesignationName}</div>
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
