import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveApplication } from '../../types/leave.ts';
import { ApplyLeaveModal } from './ApplyLeaveModal.tsx';
import { LeaveDetailModal } from './LeaveDetailModal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { canUserAccessView } from '../../utils/rbacRules.ts';
import {
  FileText,
  Search,
  Plus,
  Filter,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  RotateCcw,
  AlertCircle,
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';

interface LeaveApplicationsViewProps {
  onOpenBulkImport?: () => void;
}

export const LeaveApplicationsView: React.FC<LeaveApplicationsViewProps> = ({ onOpenBulkImport }) => {
  const { authFetch, currentUser } = useAuth();
  const { selectedCompany } = useCompany();
  const canOpenBulkImport = Boolean(onOpenBulkImport && canUserAccessView(currentUser, 'bulk-import'));

  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [duplicates, setDuplicates] = useState<any[]>([]);
  const [resolvingDuplicates, setResolvingDuplicates] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);

  const fetchApplications = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const [res, dupsRes] = await Promise.all([
        authFetch(`/api/leave/applications${compParam}`),
        authFetch(`/api/leave/applications/duplicates${compParam}`),
      ]);

      if (res.ok) {
        const data = await res.json();
        setApplications(data.applications || []);
      }
      if (dupsRes.ok) {
        const dupsData = await dupsRes.json();
        setDuplicates(dupsData.duplicates || []);
      }
    } catch (err) {
      console.error('Error fetching applications:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleResolveDuplicates = async () => {
    if (
      !confirm(
        'Duplicate Resolution Confirmation:\n\nThe system will retain the primary leave application and automatically withdraw duplicate applications for the same date, restoring leave entitlement balances. Continue?'
      )
    ) {
      return;
    }

    setResolvingDuplicates(true);
    try {
      const res = await authFetch('/api/leave/applications/cleanup-duplicates', {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        alert(data.message || 'Duplicate leave applications resolved successfully.');
        await fetchApplications();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to resolve duplicate applications');
      }
    } catch (e: any) {
      alert(e.message || 'Error resolving duplicates');
    } finally {
      setResolvingDuplicates(false);
    }
  };

  useEffect(() => {
    fetchApplications();
  }, [selectedCompany]);

  const filtered = applications.filter((app) => {
    const matchesSearch =
      app.applicationNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (app.employeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (app.employeeCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (app.leaveTypeName || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'ALL' || app.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">Leave Applications Registry</h2>
          <p className="text-xs text-slate-500">
            Audit-tracked leave requests, approval status, calendar day itemization, and cancellation workflow.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search app # or employee..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 w-48"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 font-medium shrink-0"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="WITHDRAWN">Withdrawn</option>
          </select>

          {canOpenBulkImport && (
            <button
              type="button"
              onClick={() => {
                try {
                  sessionStorage.setItem('bulk_import_preselect_type', 'LEAVE_APPLICATIONS');
                } catch {
                  // Ignore storage restrictions
                }
                onOpenBulkImport?.();
              }}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <UploadCloud className="w-4 h-4" /> Bulk Upload (Excel)
            </button>
          )}

          <button
            onClick={() => setIsApplyModalOpen(true)}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" /> Apply for Leave
          </button>
        </div>
      </div>

      {/* Duplicate Leave Applications Alert & Quick Fix */}
      {duplicates.length > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-4.5 shadow-sm text-xs text-rose-900">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-rose-600 text-white rounded-xl shadow-xs shrink-0 mt-0.5">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-rose-950 text-sm">
                    {duplicates.length} Duplicate Leave Application{duplicates.length > 1 ? 's' : ''} Detected
                  </span>
                  <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-rose-300">
                    Same-Date Conflict
                  </span>
                </div>
                <p className="text-rose-800 leading-relaxed">
                  Conflicting duplicate leave records exist for the same employee and date. Click the button to automatically withdraw duplicate applications and reconcile employee balances.
                </p>
              </div>
            </div>
            <button
              onClick={handleResolveDuplicates}
              disabled={resolvingDuplicates}
              className="px-4 py-2.5 bg-rose-700 hover:bg-rose-800 disabled:bg-rose-400 text-white font-bold rounded-xl shadow-xs text-xs flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              {resolvingDuplicates ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Resolving...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" /> Resolve & Withdraw Duplicates
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Applications Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3">App Number</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Leave Type</th>
              <th className="px-4 py-3">Dates</th>
              <th className="px-3 py-3 text-center">Calendar Days</th>
              <th className="px-3 py-3 text-center font-bold text-blue-700">Deducted Days</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                  Loading applications...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-medium text-slate-600">No leave applications found</p>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    {searchTerm
                      ? `No applications matching "${searchTerm}". Newly onboarded employees have active balances but no submitted leave requests yet.`
                      : 'No leave applications match the selected criteria.'}
                  </p>
                  {searchTerm && (
                    <button
                      onClick={() => setIsApplyModalOpen(true)}
                      className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Apply Leave for Employee
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              filtered.map((app) => (
                <tr key={app.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-blue-700">{app.applicationNumber}</div>
                    {duplicates.some((d) => d.duplicateApplication.id === app.id) && (
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold bg-rose-100 text-rose-700 border border-rose-300 px-1.5 py-0.5 rounded-full mt-1">
                        <AlertTriangle className="w-2.5 h-2.5" /> Duplicate Overlap
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{app.employeeName}</div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {app.employeeCode} • {app.departmentName}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold text-white"
                      style={{ backgroundColor: app.colorCode || '#2563EB' }}
                    >
                      {app.leaveTypeName}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-slate-800 font-medium">
                      {formatDate(app.fromDate)} → {formatDate(app.toDate)}
                    </div>
                    {app.isHalfDay && (
                      <span className="text-[10px] text-blue-600 block">
                        Half Day ({app.halfDayType === 'FIRST_HALF' ? '1st' : '2nd'} Half)
                      </span>
                    )}
                    {app.isHourly && (
                      <span className="text-[10px] text-purple-600 block">
                        {app.startTime} - {app.endTime} ({app.requestedHours}h)
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-center text-slate-500">{app.totalCalendarDays}</td>
                  <td className="px-3 py-3 text-center font-bold text-blue-700 text-sm">
                    {app.workingDaysDeducted}
                  </td>
                  <td className="px-4 py-3 max-w-xs truncate text-slate-600" title={app.reason}>
                    {app.reason}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {app.status === 'APPROVED' && (
                      <span className="px-2.5 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 rounded-full">
                        Approved
                      </span>
                    )}
                    {app.status === 'PENDING_APPROVAL' && (
                      <span className="px-2.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-800 rounded-full">
                        Pending
                      </span>
                    )}
                    {app.status === 'REJECTED' && (
                      <span className="px-2.5 py-0.5 text-[10px] font-semibold bg-rose-100 text-rose-800 rounded-full">
                        Rejected
                      </span>
                    )}
                    {app.status === 'CANCELLED' && (
                      <span className="px-2.5 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-700 rounded-full">
                        Cancelled
                      </span>
                    )}
                    {app.status === 'WITHDRAWN' && (
                      <span className="px-2.5 py-0.5 text-[10px] font-semibold bg-slate-100 text-slate-500 rounded-full">
                        Withdrawn
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => setSelectedAppId(app.id)}
                      className="px-2.5 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 font-medium text-slate-700 rounded-lg transition-colors cursor-pointer"
                    >
                      Details
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modals */}
      <ApplyLeaveModal
        isOpen={isApplyModalOpen}
        onClose={() => setIsApplyModalOpen(false)}
        onSuccess={() => fetchApplications()}
      />

      {selectedAppId && (
        <LeaveDetailModal
          isOpen={Boolean(selectedAppId)}
          applicationId={selectedAppId}
          onClose={() => setSelectedAppId(null)}
          onActionComplete={() => fetchApplications()}
        />
      )}
    </div>
  );
};
