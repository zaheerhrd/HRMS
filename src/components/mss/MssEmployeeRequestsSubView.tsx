import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMss } from './MssContext';
import {
  Layers,
  Calendar,
  Clock,
  FileCheck,
  Search,
  Filter,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  XCircle,
  ChevronRight,
  User,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils';

interface UnifiedRequest {
  id: string;
  type: 'LEAVE' | 'REGULARIZATION' | 'OVERTIME' | 'TRAINING' | 'RESIGNATION';
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName?: string;
  title: string;
  details: string;
  date: string;
  status: string;
}

export const MssEmployeeRequestsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeManagerId, setActiveSubView } = useMss();

  const [requests, setRequests] = useState<UnifiedRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'LEAVE' | 'REGULARIZATION' | 'OVERTIME' | 'RESIGNATION'>('ALL');
  const [actingId, setActingId] = useState<string | null>(null);

  const fetchAllRequests = async () => {
    try {
      setLoading(true);
      setError(null);
      const queryParam = activeManagerId ? `?asManagerId=${activeManagerId}` : '';

      const [leavesRes, regsRes, otsRes, rsgRes] = await Promise.all([
        authFetch(`/api/mss/leaves/pending${queryParam}`),
        authFetch(`/api/mss/regularizations/pending${queryParam}`),
        authFetch(`/api/mss/overtimes/pending${queryParam}`),
        authFetch(`/api/mss/resignations/pending${queryParam}`),
      ]);

      const unified: UnifiedRequest[] = [];

      if (leavesRes.ok) {
        const leaves = await leavesRes.json();
        leaves.forEach((l: any) => {
          unified.push({
            id: l.id,
            type: 'LEAVE',
            employeeId: l.employeeId,
            employeeCode: l.employeeCode,
            employeeName: l.employeeName,
            departmentName: l.departmentName,
            title: `${l.leaveTypeName || 'Leave Application'} (${l.totalDays || 1} day(s))`,
            details: `From ${formatDate(l.startDate)} to ${formatDate(l.endDate)}. Reason: ${l.reason || 'Personal'}`,
            date: l.applicationDate || l.startDate,
            status: l.status || 'PENDING',
          });
        });
      }

      if (regsRes.ok) {
        const regs = await regsRes.json();
        regs.forEach((r: any) => {
          unified.push({
            id: r.id,
            type: 'REGULARIZATION',
            employeeId: r.employeeId,
            employeeCode: r.employeeCode,
            employeeName: r.employeeName,
            departmentName: r.departmentName,
            title: `Attendance Regularization (${r.regularizationType || 'Missing Punch'})`,
            details: `Date: ${formatDate(r.attendanceDate)}. Requested IN: ${r.requestedInTime || '—'}, OUT: ${r.requestedOutTime || '—'}. Reason: ${r.reason}`,
            date: r.attendanceDate,
            status: r.status || 'PENDING',
          });
        });
      }

      if (otsRes.ok) {
        const ots = await otsRes.json();
        ots.forEach((o: any) => {
          unified.push({
            id: o.id,
            type: 'OVERTIME',
            employeeId: o.employeeId,
            employeeCode: o.employeeCode,
            employeeName: o.employeeName,
            departmentName: o.departmentName,
            title: `Overtime Authorization (+${Number(o.calculatedOvertimeHours || 0).toFixed(1)} hrs)`,
            details: `Date: ${formatDate(o.attendanceDate)}. Shift: ${o.shiftName || 'Standard'}. Reason: ${o.overtimeReason || 'Operational workload'}`,
            date: o.attendanceDate,
            status: o.status || 'PENDING',
          });
        });
      }

      if (rsgRes.ok) {
        const rsgs = await rsgRes.json();
        rsgs.forEach((rsg: any) => {
          unified.push({
            id: rsg.id,
            type: 'RESIGNATION',
            employeeId: rsg.employeeId,
            employeeCode: rsg.employeeCode,
            employeeName: rsg.employeeName,
            departmentName: rsg.departmentName,
            title: `Resignation ${rsg.resignationNumber} (${rsg.noticePeriodDays || 30}d notice)`,
            details: `Proposed LWD: ${formatDate(rsg.proposedLastWorkingDate)}. Reason: ${rsg.reasonDetails || rsg.reasonCategory || 'Resignation'}`,
            date: rsg.submissionDate || rsg.proposedLastWorkingDate,
            status: rsg.status || 'SUBMITTED',
          });
        });
      }

      // Sort newest first
      unified.sort((a, b) => (a.date < b.date ? 1 : -1));
      setRequests(unified);
    } catch (e: any) {
      setError(e.message || 'Failed to aggregate employee requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllRequests();
  }, [activeManagerId]);

  const filtered = requests.filter((r) => {
    if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
    if (
      searchTerm &&
      !r.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) &&
      !r.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()) &&
      !r.title.toLowerCase().includes(searchTerm.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const getTypeBadge = (type: UnifiedRequest['type']) => {
    switch (type) {
      case 'LEAVE':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'REGULARIZATION':
        return 'bg-sky-100 text-sky-800 border-sky-200';
      case 'OVERTIME':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'RESIGNATION':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  const handleResignationDecision = async (id: string, action: 'approve' | 'reject') => {
    try {
      setActingId(id);
      setError(null);
      const queryParam = activeManagerId ? `?asManagerId=${activeManagerId}` : '';
      const res = await authFetch(`/api/mss/resignations/${id}/${action}${queryParam}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          remarks: action === 'approve' ? 'Approved by Manager via Unified Team Requests' : 'Rejected by Manager via Unified Team Requests',
        }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Failed to ${action} resignation`);
      }
      await fetchAllRequests();
    } catch (e: any) {
      setError(e.message || `Failed to ${action} resignation`);
    } finally {
      setActingId(null);
    }
  };

  const handleNavigateToWorkflow = (type: UnifiedRequest['type']) => {
    if (type === 'LEAVE') setActiveSubView('leaves');
    else if (type === 'REGULARIZATION') setActiveSubView('regularizations');
    else if (type === 'OVERTIME') setActiveSubView('overtimes');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-800 text-white flex items-center justify-center font-bold shadow-xs">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Unified Team Requests
              </h2>
              <p className="text-xs text-slate-500">
                Single aggregated queue for all leaves, attendance adjustments, and overtime approvals from your team
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-center">
          <button
            type="button"
            onClick={fetchAllRequests}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Type Filter Pills & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              typeFilter === 'ALL'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Requests ({requests.length})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('LEAVE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              typeFilter === 'LEAVE'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
            }`}
          >
            Leaves ({requests.filter((r) => r.type === 'LEAVE').length})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('REGULARIZATION')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              typeFilter === 'REGULARIZATION'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-sky-50 text-sky-700 hover:bg-sky-100'
            }`}
          >
            Regularizations ({requests.filter((r) => r.type === 'REGULARIZATION').length})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('OVERTIME')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              typeFilter === 'OVERTIME'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
            }`}
          >
            Overtime ({requests.filter((r) => r.type === 'OVERTIME').length})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('RESIGNATION')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              typeFilter === 'RESIGNATION'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            Resignations ({requests.filter((r) => r.type === 'RESIGNATION').length})
          </button>
        </div>

        <div className="relative max-w-xs w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search team requests..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
      </div>

      {/* List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-indigo-500" />
            <span>Aggregating employee requests...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-xs flex flex-col items-center justify-center gap-2">
            <AlertCircle className="w-6 h-6" />
            <span>{error}</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500" />
            <span className="font-semibold text-slate-700 text-sm">No Pending Requests</span>
            <span>All team requests have been processed or none are currently awaiting your action.</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => (
              <div
                key={`${item.type}-${item.id}`}
                className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${getTypeBadge(
                        item.type
                      )}`}
                    >
                      {item.type}
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">{item.title}</h4>
                    <span className="text-slate-400">•</span>
                    <span className="text-xs text-slate-500">{formatDate(item.date)}</span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-1">{item.details}</p>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-0.5">
                    <User className="w-3 h-3 text-slate-400" />
                    <span className="font-semibold text-slate-700">{item.employeeName}</span>
                    <span>({item.employeeCode})</span>
                    {item.departmentName && (
                      <>
                        <span>•</span>
                        <span>{item.departmentName}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {item.type === 'RESIGNATION' ? (
                    <>
                      <button
                        type="button"
                        disabled={actingId === item.id}
                        onClick={() => handleResignationDecision(item.id, 'approve')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={actingId === item.id}
                        onClick={() => handleResignationDecision(item.id, 'reject')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleNavigateToWorkflow(item.type)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <span>Process in Workflow</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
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
