import React, { useState, useEffect } from 'react';
import {
  History,
  Calendar,
  Building2,
  MapPin,
  TrendingUp,
  Award,
  DollarSign,
  Briefcase,
  UserCheck,
  CheckCircle2,
  Clock,
  ArrowRight,
  Search,
  Filter,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { CareerHistoryItem } from '../../types/movement.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';

export const CareerHistoryView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [timeline, setTimeline] = useState<CareerHistoryItem[]>([]);
  const [employeeProfile, setEmployeeProfile] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Fetch employees list
  useEffect(() => {
    if (!selectedCompanyId) return;
    const fetchEmployees = async () => {
      try {
        const res = await authFetch(`/api/employees?companyId=${selectedCompanyId}`);
        if (res.ok) {
          const data = await res.json();
          const emps = Array.isArray(data) ? data : data.employees || [];
          setEmployeesList(emps);
          setSelectedEmployeeId((prev) => {
            const next = prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || '';
            if (!next) {
              setEmployeeProfile(null);
              setTimeline([]);
            }
            return next;
          });
        }
      } catch (err) {
        console.error('Error fetching employees for career history:', err);
      }
    };
    fetchEmployees();
  }, [selectedCompanyId]);

  // Fetch career history when selected employee changes
  useEffect(() => {
    if (!selectedEmployeeId) return;
    const fetchCareerHistory = async () => {
      try {
        setLoading(true);
        const res = await authFetch(`/api/movement/career-history/${selectedEmployeeId}`);
        if (res.ok) {
          const data = await res.json();
          setEmployeeProfile(data.employee);
          setTimeline(data.timeline);
        }
      } catch (err) {
        console.error('Error fetching employee career history:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchCareerHistory();
  }, [selectedEmployeeId]);

  const getTimelineIcon = (type: string) => {
    if (type.includes('PROMOTION')) {
      return <TrendingUp className="w-4 h-4 text-purple-600" />;
    }
    if (type.includes('TRANSFER')) {
      return <MapPin className="w-4 h-4 text-indigo-600" />;
    }
    if (type.includes('SALARY')) {
      return <DollarSign className="w-4 h-4 text-emerald-600" />;
    }
    if (type.includes('TEMPORARY')) {
      return <Clock className="w-4 h-4 text-blue-600" />;
    }
    if (type.includes('JOINING')) {
      return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
    }
    return <Award className="w-4 h-4 text-slate-600" />;
  };

  const getTimelineBadge = (type: string) => {
    if (type.includes('PROMOTION')) {
      return 'bg-purple-100 text-purple-800 border-purple-200';
    }
    if (type.includes('TRANSFER')) {
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    }
    if (type.includes('SALARY')) {
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    }
    if (type.includes('TEMPORARY')) {
      return 'bg-blue-100 text-blue-800 border-blue-200';
    }
    if (type.includes('JOINING')) {
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    }
    return 'bg-slate-100 text-slate-800 border-slate-200';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Consolidated Employee Career History</h2>
          <p className="text-xs text-slate-500">
            Unified chronological journey from official appointment through transfers, promotions, and scale adjustments
          </p>
        </div>

        {/* Employee Selector Dropdown */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-slate-600">Select Employee:</label>
          <EmployeeSearchSelect
            employees={employeesList}
            value={selectedEmployeeId}
            onChange={(val) => setSelectedEmployeeId(val)}
            placeholder="Search employee by ID or name..."
            emptyLabel="Select Employee"
            includeInactive
            className="min-w-[260px]"
            size="sm"
          />
        </div>
      </div>

      {/* Selected Employee Summary Card */}
      {employeeProfile && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center font-bold text-base shadow-sm">
              {employeeProfile.fullName?.[0] || 'E'}
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">{employeeProfile.fullName}</h3>
              <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                <span className="font-mono font-semibold text-indigo-700">{employeeProfile.employeeId}</span>
                <span>•</span>
                <span>{employeeProfile.officialEmail || 'No official email'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs border-t sm:border-t-0 sm:border-l border-slate-100 pt-3 sm:pt-0 sm:pl-5">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Induction Date</span>
              <span className="font-bold text-slate-800">{formatDate(employeeProfile.joiningDate)}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Career Milestones</span>
              <span className="font-bold text-indigo-700">{timeline.length} Recorded Events</span>
            </div>
          </div>
        </div>
      )}

      {/* Visual Chronological Timeline */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-6 flex items-center gap-1.5">
          <History className="w-4 h-4 text-indigo-600" />
          <span>Chronological Progression Timeline</span>
        </h4>

        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">Loading career history...</div>
        ) : timeline.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-sm">
            No history records found for this employee.
          </div>
        ) : (
          <div className="relative pl-6 sm:pl-8 border-l-2 border-slate-200 space-y-8 my-2">
            {timeline.map((item, idx) => (
              <div key={item.id} className="relative group">
                {/* Node circle on the line */}
                <div
                  className={`absolute -left-[31px] sm:-left-[39px] top-1 w-8 h-8 rounded-full bg-white border-2 flex items-center justify-center shadow-xs ${
                    item.isCurrent ? 'border-emerald-500 bg-emerald-50 ring-4 ring-emerald-100' : 'border-slate-300'
                  }`}
                >
                  {getTimelineIcon(item.type)}
                </div>

                {/* Event Card */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 hover:border-indigo-300 hover:bg-indigo-50/20 transition-all">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{item.title}</span>
                      <span
                        className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${getTimelineBadge(
                          item.type
                        )}`}
                      >
                        {item.type.replace(/_/g, ' ')}
                      </span>
                      {item.isCurrent && (
                        <span className="text-[9px] font-bold bg-emerald-500 text-white px-1.5 py-0.2 rounded-full">
                          Current Assignment
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-slate-500 flex items-center gap-1 font-mono">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatDate(item.date)}</span>
                      {item.effectiveTo && <span> → {formatDate(item.effectiveTo)}</span>}
                    </span>
                  </div>

                  {/* Details row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 mt-2">
                    <div>
                      <span className="text-[11px] text-slate-400 block font-medium">Assignment Details</span>
                      <span className="font-semibold text-slate-800">{item.toValue}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block font-medium">Movement Justification</span>
                      <span className="text-slate-600">{item.reason}</span>
                    </div>
                  </div>

                  {item.notes && (
                    <div className="mt-2 text-[11px] text-slate-500 bg-white p-2 rounded border border-slate-100">
                      <strong>Remarks:</strong> {item.notes}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
