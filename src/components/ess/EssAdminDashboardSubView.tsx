import React, { useState, useEffect } from 'react';
import {
  Users,
  Clock,
  Calendar,
  FileText,
  DollarSign,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Building,
  Activity,
  Layers,
  Check,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssAdminDashboardSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { language } = useEss();

  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [profileRequests, setProfileRequests] = useState<any[]>([]);
  const [hrRequests, setHrRequests] = useState<any[]>([]);
  const [acting, setActing] = useState<string | null>(null);

  const isUrdu = language === 'ur';

  const fetchAdminData = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/ess/admin-dashboard');
      if (res.ok) {
        const json = await res.json();
        setMetrics(json.metrics || null);
      }

      // Load pending profile change requests
      const pRes = await authFetch('/api/ess/profile-change-requests');
      if (pRes.ok) {
        const pJson = await pRes.json();
        setProfileRequests(pJson.requests || []);
      }

      // Load pending HR requests
      const hRes = await authFetch('/api/ess/hr-requests');
      if (hRes.ok) {
        const hJson = await hRes.json();
        setHrRequests(hJson.requests || []);
      }
    } catch (err) {
      console.error('Failed to load admin ESS dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleReviewProfileChange = async (reqId: string, action: 'APPROVED' | 'REJECTED') => {
    const remarks = window.prompt(`Enter HR remarks for this ${action.toLowerCase()} decision:`) || '';
    try {
      setActing(reqId);
      const res = await authFetch(`/api/ess/admin/profile-change-requests/${reqId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, remarks }),
      });

      if (res.ok) {
        await fetchAdminData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to review change request');
      }
    } catch (err: any) {
      alert(err.message || 'Network error');
    } finally {
      setActing(null);
    }
  };

  const handleCompleteHrRequest = async (reqId: string) => {
    const responseText = window.prompt('Enter HR response or document fulfillment notes:') || 'Request completed and document issued.';
    try {
      setActing(reqId);
      const res = await authFetch(`/api/ess/admin/hr-requests/${reqId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'COMPLETED', hrResponse: responseText }),
      });

      if (res.ok) {
        await fetchAdminData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to complete HR request');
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
          {isUrdu ? 'ایچ آر ایڈمنسٹریٹو ای ایس ایس کنٹرول پینل' : 'Administrative ESS Dashboard & Operations Queue'}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Real-time metrics on employee self-service adoption, punches, and pending operations queues.
        </p>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">Active Employees</span>
          <div className="text-2xl font-black text-slate-900 mt-1">
            {metrics?.totalEmployees || 0}
          </div>
          <span className="text-[10px] text-emerald-600 font-semibold mt-1 block">Registered in Master</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">ESS Punches Today</span>
          <div className="text-2xl font-black text-indigo-600 mt-1">
            {metrics?.todayPunchesThroughEss || 0}
          </div>
          <span className="text-[10px] text-indigo-500 font-semibold mt-1 block">GPS / Web punches</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">Pending Leaves</span>
          <div className="text-2xl font-black text-amber-600 mt-1">
            {metrics?.pendingLeaves || 0}
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">In supervisor queue</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">Regularizations</span>
          <div className="text-2xl font-black text-sky-600 mt-1">
            {metrics?.pendingRegularizations || 0}
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">Missing punch review</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">Profile Updates</span>
          <div className="text-2xl font-black text-purple-600 mt-1">
            {metrics?.pendingProfileChanges || 0}
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">Awaiting HR approval</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">HR Certificates</span>
          <div className="text-2xl font-black text-blue-600 mt-1">
            {metrics?.pendingHrRequests || 0}
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">Letters to issue</span>
        </div>
      </div>

      {/* Pending Profile Change Queue for HR */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-purple-50/60 border-b border-purple-200/60 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Pending Employee Profile Change Requests
          </h3>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
            {profileRequests.filter((r) => r.status === 'PENDING').length} pending approval
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Field</th>
                <th className="py-3 px-4">Current Master Value</th>
                <th className="py-3 px-4">Requested Value</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">HR Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profileRequests.filter((r) => r.status === 'PENDING').length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No pending profile change requests in queue.
                  </td>
                </tr>
              ) : (
                profileRequests
                  .filter((r) => r.status === 'PENDING')
                  .map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {r.fieldLabel || r.fieldName}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {r.currentValue || 'N/A'}
                      </td>
                      <td className="py-3 px-4 font-bold text-indigo-700">
                        {r.requestedValue}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={r.reason}>
                        {r.reason}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          {formatStatusLabel(r.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleReviewProfileChange(r.id, 'APPROVED')}
                            disabled={acting === r.id}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>Approve & Update Master</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewProfileChange(r.id, 'REJECTED')}
                            disabled={acting === r.id}
                            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending HR Service Requests Queue */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-sky-50/60 border-b border-sky-200/60 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Pending HR Service Requests (Letters & Certificates)
          </h3>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
            {hrRequests.filter((r) => r.status === 'PENDING').length} pending fulfillment
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Request #</th>
                <th className="py-3 px-4">Service Type</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4 text-right">Fulfillment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hrRequests.filter((r) => r.status === 'PENDING').length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No pending HR service requests in queue.
                  </td>
                </tr>
              ) : (
                hrRequests
                  .filter((r) => r.status === 'PENDING')
                  .map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {r.requestNumber}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {r.requestType}
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {r.subject}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {r.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={r.description}>
                        {r.description}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleCompleteHrRequest(r.id)}
                          disabled={acting === r.id}
                          className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded text-[11px] font-semibold transition-colors flex items-center gap-1 ml-auto cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          <span>Fulfill & Issue Document</span>
                        </button>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
