import React, { useState, useEffect } from 'react';
import { useMss } from './MssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import {
  Users,
  Search,
  Filter,
  Eye,
  Mail,
  Phone,
  Building2,
  MapPin,
  Calendar,
  Clock,
  Shield,
  Briefcase,
  X,
  FileText,
  RefreshCw,
  Award,
} from 'lucide-react';

export const MssTeamDirectorySubView: React.FC = () => {
  const { mssFetch, activeManagerId } = useMss();
  const [team, setTeam] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedMember, setSelectedMember] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<any>(null);

  const fetchTeam = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      if (statusFilter) params.append('status', statusFilter);

      const res = await mssFetch(`/api/mss/team?${params.toString()}`);
      if (res.ok) {
        setTeam(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeam();
  }, [activeManagerId, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTeam();
  };

  const openDrillDown = async (member: any) => {
    setSelectedMember(member);
    try {
      setDetailLoading(true);
      const res = await mssFetch(`/api/mss/team/${member.id}`);
      if (res.ok) {
        setDetailData(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Search */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              <span>Authorized Team Directory</span>
            </h2>
            <p className="text-xs text-slate-500">
              Direct reports and organizational team members under your supervision
            </p>
          </div>

          <span className="px-3 py-1 text-xs font-bold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 self-start md:self-auto">
            {team.length} Members in Scope
          </span>
        </div>

        {/* Filter Bar */}
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by name, employee code, designation..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white"
          >
            <option value="">All Employment Statuses</option>
            <option value="PROBATION">Probation</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="NOTICE_PERIOD">Notice Period</option>
            <option value="ACTIVE">Active</option>
          </select>

          <button
            type="submit"
            className="px-4 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white rounded-xl transition-all"
          >
            Filter
          </button>

          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setStatusFilter('');
              fetchTeam();
            }}
            className="px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            Reset
          </button>
        </form>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
            <span>Loading authorized team records...</span>
          </div>
        ) : team.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            No employees found within your authorized team scope matching criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[10px] font-bold">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Role & Department</th>
                  <th className="py-3 px-4">Location / Plant</th>
                  <th className="py-3 px-4">Shift</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Joining Date</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {team.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{m.fullName}</div>
                      <div className="text-[11px] font-mono text-slate-400">{m.employeeId}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{m.designationName || '—'}</div>
                      <div className="text-[11px] text-slate-500">
                        {m.departmentName} {m.sectionName ? `• ${m.sectionName}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{m.locationName || 'General Location'}</td>
                    <td className="py-3 px-4 text-slate-600">{m.shiftName || 'Standard Office'}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          m.employmentStatus === 'CONFIRMED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : m.employmentStatus === 'PROBATION'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {m.employmentStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{formatDate(m.joiningDate)}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDrillDown(m)}
                        className="px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition-colors flex items-center gap-1 ml-auto"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Profile</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Drill-Down Profile Modal (Section 6) */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-300">
                  Team Member Profile Drill-Down
                </span>
                <h3 className="text-lg font-bold text-white">{selectedMember.fullName}</h3>
                <p className="text-xs text-slate-300">
                  {selectedMember.employeeId} • {selectedMember.designationName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedMember(null);
                  setDetailData(null);
                }}
                className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {detailLoading ? (
                <div className="p-8 text-center text-slate-400">Loading full profile details...</div>
              ) : (
                <>
                  {/* Organization & Assignment */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Current Departmental Assignment</span>
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                      <div>
                        <span className="text-slate-400 block text-[10px]">Company</span>
                        <span className="font-semibold text-slate-800">
                          {detailData?.employee?.companyName || selectedMember.companyName}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Department</span>
                        <span className="font-semibold text-slate-800">
                          {detailData?.employee?.departmentName || selectedMember.departmentName}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Section</span>
                        <span className="font-semibold text-slate-800">
                          {detailData?.employee?.sectionName || selectedMember.sectionName || 'General'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Designation</span>
                        <span className="font-semibold text-indigo-900">
                          {detailData?.employee?.designationName || selectedMember.designationName}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Work Location</span>
                        <span className="font-semibold text-slate-800">
                          {detailData?.employee?.locationName || selectedMember.locationName}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Assigned Shift</span>
                        <span className="font-semibold text-slate-800">
                          {detailData?.employee?.shiftName || selectedMember.shiftName}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Employment Details */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Employment Tenure & Status</span>
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                      <div>
                        <span className="text-slate-400 block text-[10px]">Joining Date</span>
                        <span className="font-semibold text-slate-800 font-mono">
                          {formatDate(detailData?.employee?.joiningDate || selectedMember.joiningDate)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Status</span>
                        <span className="font-semibold text-emerald-700">
                          {formatStatusLabel(detailData?.employee?.employmentStatus || selectedMember.employmentStatus)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Employment Type</span>
                        <span className="font-semibold text-slate-800">
                          {detailData?.employee?.employmentTypeName || 'Permanent'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">OT Entitled</span>
                        <span className="font-semibold text-slate-800">
                          {selectedMember.isOvertimeEligible ? 'Yes' : 'No'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Leave Balances Snapshot */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Current Year Leave Balances</span>
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {(detailData?.leaveBalances || []).length === 0 ? (
                        <div className="col-span-3 text-slate-400 py-3 text-center bg-slate-50 rounded-xl">
                          Standard annual leave entitlements applied.
                        </div>
                      ) : (
                        detailData.leaveBalances.map((b: any) => (
                          <div
                            key={b.leaveTypeId}
                            className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between"
                          >
                            <div>
                              <span className="font-semibold text-slate-800 block">{b.leaveTypeName}</span>
                              <span className="text-[10px] text-slate-400">
                                Allocated: {b.allocatedDays} | Used: {b.consumedDays}
                              </span>
                            </div>
                            <span className="text-sm font-bold text-indigo-600">
                              {b.balanceDays} d
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Permitted Contact info */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Authorized Communication</span>
                    </h4>
                    <div className="flex flex-wrap gap-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-medium text-slate-700">
                          {selectedMember.officialEmail || 'No official email on record'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-medium text-slate-700">
                          {selectedMember.mobileNumber || 'No mobile number on record'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Confidentiality Notice */}
                  <div className="p-3 bg-amber-50/60 border border-amber-200 text-amber-800 rounded-xl text-[11px] flex items-center gap-2">
                    <Shield className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Confidential financial, payroll, banking, statutory, and medical records are restricted to HR administrators per company data governance policies.
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSelectedMember(null);
                  setDetailData(null);
                }}
                className="px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white rounded-xl"
              >
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
