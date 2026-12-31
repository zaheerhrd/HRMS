import React, { useState, useEffect } from 'react';
import {
  Clock,
  UserCheck,
  Calendar,
  AlertCircle,
  Search,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeMovementRequest } from '../../types/movement.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const TemporaryAssignmentsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [tempAssignments, setTempAssignments] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchTempAssignments = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const res = await authFetch(
        `/api/movement/requests?companyId=${selectedCompanyId}&isTemporary=true`
      );
      if (res.ok) {
        setTempAssignments(await res.json());
      }
    } catch (err) {
      console.error('Error fetching temporary assignments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTempAssignments();
  }, [selectedCompanyId]);

  const filtered = tempAssignments.filter((t) => {
    const term = searchTerm.toLowerCase();
    return (
      t.employeeName?.toLowerCase().includes(term) ||
      t.temporaryPurpose?.toLowerCase().includes(term) ||
      t.reason?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Temporary Assignments & Acting Positions</h2>
        <p className="text-xs text-slate-500">
          Time-bound secondments, project deployments, and acting responsibilities with permanent assignment preservation
        </p>
      </div>

      {/* Safety Notice Banner */}
      <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-900">
          <span className="font-bold">Permanent Assignment Safeguard:</span> Temporary and acting duties do not overwrite
          the employee's primary permanent organizational assignment. Upon end-date expiration, the employee returns to
          their substantive permanent role unless an approved permanent movement is implemented.
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by employee name or purpose..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading temporary assignments...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white border border-slate-200 rounded-2xl">
          <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="font-semibold text-sm">No temporary assignments recorded</p>
          <p className="text-xs text-slate-400 mt-1">Initiate a temporary assignment via Movement Requests.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div key={item.id} className="bg-white border border-blue-200 rounded-2xl p-4 shadow-xs">
              <div className="flex items-start justify-between pb-3 border-b border-slate-100 mb-3">
                <div>
                  <div className="text-[10px] font-mono font-bold text-blue-600">{item.requestNumber}</div>
                  <h4 className="text-sm font-bold text-slate-900">{item.employeeName}</h4>
                  <span className="text-[11px] text-slate-400 font-mono">{item.employeeCode}</span>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase rounded bg-blue-100 text-blue-800">
                  {formatStatusLabel(item.status)}
                </span>
              </div>

              {/* Duration and Role */}
              <div className="p-3 bg-blue-50/50 rounded-xl mb-3 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600 font-medium">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    <span>Duration:</span>
                  </span>
                  <span className="font-bold text-blue-950">
                    {formatDate(item.temporaryStartDate || item.effectiveDate)} → {item.temporaryEndDate ? formatDate(item.temporaryEndDate) : 'Open-ended'}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Acting Duty</span>
                  <div className="font-bold text-slate-800">
                    {item.proposedDesignationName || 'Acting Role'} ({item.proposedDepartmentName || 'Department'})
                  </div>
                </div>

                {item.temporaryPurpose && (
                  <div className="pt-1 text-[11px] text-slate-500">
                    <strong>Purpose:</strong> {item.temporaryPurpose}
                  </div>
                )}
              </div>

              <div className="text-[11px] text-slate-500 flex items-center justify-between">
                <span>Reason: {item.reason}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
