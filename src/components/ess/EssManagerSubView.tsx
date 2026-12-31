import React, { useState, useEffect } from 'react';
import {
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  RefreshCw,
  AlertCircle,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

export const EssManagerSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, currentEmployee, language } = useEss();

  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [pendingTeamLeaves, setPendingTeamLeaves] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);

  const isUrdu = language === 'ur';

  const fetchTeamData = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/manager/team?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/manager/team';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setTeamMembers(json.teamMembers || []);
        setPendingTeamLeaves(json.pendingTeamLeaves || []);
      }
    } catch (err) {
      console.error('Failed to load manager team data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeamData();
  }, [selectedEmployeeId]);

  const handleAction = async (requestId: string, action: 'APPROVE' | 'REJECT') => {
    const remarks = window.prompt(`Enter supervisor remarks for this ${action.toLowerCase()} decision:`) || '';
    try {
      setActing(requestId);
      const res = await authFetch('/api/ess/manager/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          requestType: 'LEAVE',
          requestId,
          action,
          remarks,
        }),
      });

      if (res.ok) {
        await fetchTeamData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to process team approval');
      }
    } catch (err: any) {
      alert(err.message || 'Network error');
    } finally {
      setActing(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          {isUrdu ? 'منیجر سیلف سروس (ٹیم کا جائزہ اور منظوریاں)' : 'Manager Self-Service (Supervisor Portal)'}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          View today's attendance for your direct reporting team and review pending subordinate leave applications.
        </p>
      </div>

      {/* Pending Subordinate Leave Approvals */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-amber-50/60 border-b border-amber-200/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-amber-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Pending Team Leave Approvals
            </h3>
          </div>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
            {pendingTeamLeaves.length} pending decisions
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Application #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Requested Dates</th>
                <th className="py-3 px-4">Days</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4 text-right">Supervisor Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading pending team leaves...</span>
                  </td>
                </tr>
              ) : pendingTeamLeaves.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No pending leave applications from your team reportees.
                  </td>
                </tr>
              ) : (
                pendingTeamLeaves.map((app: any) => {
                  const emp = teamMembers.find((m) => m.id === app.employeeId);
                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {app.applicationNumber}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {emp?.fullName || 'Subordinate Staff'}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {formatDate(app.fromDate)} to {formatDate(app.toDate)}
                      </td>
                      <td className="py-3 px-4 font-bold text-indigo-700">
                        {app.workingDaysDeducted} days
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={app.reason}>
                        {app.reason}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleAction(app.id, 'APPROVE')}
                            disabled={acting === app.id}
                            className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAction(app.id, 'REJECT')}
                            disabled={acting === app.id}
                            className="px-3 py-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Team Attendance Today */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Direct Reportees — Today's Attendance
            </h3>
          </div>
          <span className="text-xs text-slate-500">{teamMembers.length} team members</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Employee ID</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Today's Attendance Status</th>
                <th className="py-3 px-4">First IN Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {teamMembers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-400">
                    No direct reportees found under your reporting hierarchy.
                  </td>
                </tr>
              ) : (
                teamMembers.map((m: any) => {
                  const statusColors: Record<string, string> = {
                    PRESENT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    LATE: 'bg-amber-50 text-amber-700 border-amber-200',
                    ABSENT: 'bg-rose-50 text-rose-700 border-rose-200',
                    ON_LEAVE: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                    NOT_MARKED: 'bg-slate-100 text-slate-600 border-slate-200',
                  };

                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {m.employeeId}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {m.fullName}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusColors[m.todayAttendance] || 'bg-slate-50 text-slate-700'}`}>
                          {m.todayAttendance}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {m.firstIn ? new Date(m.firstIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
