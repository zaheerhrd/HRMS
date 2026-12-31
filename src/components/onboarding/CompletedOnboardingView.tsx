import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { OnboardingDetailModal } from './OnboardingDetailModal.tsx';
import {
  CheckCircle2,
  Calendar,
  Building2,
  UserCheck,
  Search,
  Award,
  Sparkles,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';

interface Props {
  onNavigateToEmployeeProfile?: (employeeId: string) => void;
}

export const CompletedOnboardingView: React.FC<Props> = ({ onNavigateToEmployeeProfile }) => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const res = await authFetch(`/api/onboarding/records${q}`);
      if (res.ok) {
        setRecords(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [activeCompany]);

  const completedList = records.filter(
    (r) =>
      r.status === 'COMPLETED' &&
      (r.candidate?.fullName.toLowerCase().includes(search.toLowerCase()) ||
        r.onboardingNumber.toLowerCase().includes(search.toLowerCase()) ||
        (r.employee?.employeeId && r.employee.employeeId.toLowerCase().includes(search.toLowerCase())))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">Completed Employee Onboardings</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Archival repository of new employees who have satisfied all 25-point compliance checklist items, verified documents, and IT access.
          </p>
        </div>

        <span className="text-xs font-semibold px-3 py-1.5 bg-teal-50 text-teal-800 rounded-lg border border-teal-200">
          Total Completed: {completedList.length} Successful Joinings
        </span>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search completed onboardings by candidate name, employee ID, or onboarding number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-3.5">Employee ID & Name</th>
                <th className="p-3.5">Designation & Department</th>
                <th className="p-3.5">Joining Date</th>
                <th className="p-3.5">Completion Date</th>
                <th className="p-3.5">Duration Taken</th>
                <th className="p-3.5">Compliance Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">Loading completed records...</td>
                </tr>
              ) : completedList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No onboarding records marked as COMPLETED yet.
                  </td>
                </tr>
              ) : (
                completedList.map((rec) => {
                  const start = new Date(rec.onboardingStartDate);
                  const end = new Date(rec.onboardingCompletionDate || rec.updatedAt);
                  const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));

                  return (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="p-3.5">
                        <div className="font-bold text-slate-900">{rec.candidate?.fullName}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.2 rounded">
                            {rec.employee?.employeeId}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">({rec.onboardingNumber})</span>
                        </div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-slate-800">{rec.designation?.designationName}</div>
                        <div className="text-[10px] text-slate-400">{rec.department?.departmentName}</div>
                      </td>
                      <td className="p-3.5 text-slate-700">{rec.actualJoiningDate || rec.expectedJoiningDate}</td>
                      <td className="p-3.5 text-slate-700">{rec.onboardingCompletionDate || rec.updatedAt.split('T')[0]}</td>
                      <td className="p-3.5 font-bold text-slate-800">{days} Days</td>
                      <td className="p-3.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>100% Cleared</span>
                        </span>
                      </td>
                      <td className="p-3.5 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedRecordId(rec.id)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                        >
                          View Dossier
                        </button>
                        {rec.employeeId && (
                          <button
                            type="button"
                            onClick={() => onNavigateToEmployeeProfile && onNavigateToEmployeeProfile(rec.employeeId!)}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold"
                          >
                            Employee Master
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Modal */}
      <OnboardingDetailModal
        onboardingId={selectedRecordId}
        isOpen={!!selectedRecordId}
        onClose={() => setSelectedRecordId(null)}
        onRefresh={fetchRecords}
        onNavigateToEmployee={onNavigateToEmployeeProfile}
      />
    </div>
  );
};
