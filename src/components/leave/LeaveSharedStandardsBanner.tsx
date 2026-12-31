import React, { useState, useEffect } from 'react';
import {
  Globe,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  FileText,
  Layers,
  Building2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';

interface LeaveSharedStandardsBannerProps {
  onStandardsUpdated?: () => void;
  entityName?: string;
}

export const LeaveSharedStandardsBanner: React.FC<LeaveSharedStandardsBannerProps> = ({
  onStandardsUpdated,
  entityName = 'Leave Policies & Leave Types',
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();
  const [stats, setStats] = useState<any>(null);
  const [sharing, setSharing] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchStats = async () => {
    try {
      const res = await authFetch('/api/leave/standards/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Failed to load leave standards stats', err);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [selectedCompanyId]);

  const handleShareAll = async () => {
    const confirmed = window.confirm(
      `This will convert all company-specific Leave Types and Leave Policies into Global / Shared Standards.\n\nOnce shared, they will immediately appear and work across all companies (including newly added companies like Trading World and future legal entities).\n\nDo you want to proceed?`
    );
    if (!confirmed) return;

    try {
      setSharing(true);
      setErrorMessage(null);
      const res = await authFetch('/api/leave/standards/share-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok) {
        setSuccessMessage(
          data.message ||
            'All Leave Types and Leave Policies are now shared across all companies!'
        );
        await fetchStats();
        if (onStandardsUpdated) {
          onStandardsUpdated();
        }
        setTimeout(() => setSuccessMessage(null), 5000);
      } else {
        setErrorMessage(data.error || 'Failed to share leave standards');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error sharing leave standards');
    } finally {
      setSharing(false);
    }
  };

  const currentCompanyName = companies.find((c) => c.id === selectedCompanyId)?.companyName;
  const allShared =
    stats &&
    (stats.leaveTypes?.total || 0) > 0 &&
    stats.leaveTypes?.shared === stats.leaveTypes?.total &&
    stats.leavePolicies?.shared === stats.leavePolicies?.total;

  return (
    <div className="bg-gradient-to-r from-indigo-50/90 via-blue-50/70 to-slate-50 border border-indigo-200/90 rounded-2xl p-4 shadow-xs">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-slate-900 tracking-tight">
                Cross-Company Shared Leave Standards ({entityName})
              </h4>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Multi-Entity Active
              </span>
              {allShared && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-800 border border-indigo-200">
                  All Types &amp; Policies Shared
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Leave Types and Leave Policies configured with{' '}
              <span className="font-semibold text-indigo-700">&quot;All Companies (Shared Standard)&quot;</span> apply
              uniformly across all legal entities, including <em>{currentCompanyName || 'all active companies'}</em> and newly created companies.
            </p>
            {stats && (
              <div className="flex items-center gap-2 mt-2.5 flex-wrap text-[11px] text-slate-700 font-medium">
                <span className="inline-flex items-center gap-1.5 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg shadow-2xs font-semibold text-slate-800">
                  <Layers className="w-3.5 h-3.5 text-blue-600" />
                  <span>Leave Types:</span>
                  <strong className="text-blue-600 font-bold">{stats.leaveTypes?.shared || 0}</strong>/
                  {stats.leaveTypes?.total || 0}
                  <span className="text-[10px] text-blue-700 font-normal">shared</span>
                </span>
                <span className="inline-flex items-center gap-1.5 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg shadow-2xs font-semibold text-slate-800">
                  <FileText className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Leave Policies:</span>
                  <strong className="text-indigo-600 font-bold">{stats.leavePolicies?.shared || 0}</strong>/
                  {stats.leavePolicies?.total || 0}
                  <span className="text-[10px] text-indigo-700 font-normal">shared</span>
                </span>
                <span className="inline-flex items-center gap-1.5 bg-white border border-slate-200 px-2.5 py-1 rounded-lg shadow-2xs text-slate-700">
                  <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Companies w/ Open Leave Year:</span>
                  <strong className="text-slate-900">
                    {stats.companiesWithOpenLeaveYear || 0}/{stats.companiesCount || 0}
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
          <button
            type="button"
            onClick={handleShareAll}
            disabled={sharing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-300 rounded-xl shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            title="Convert all company-specific leave types and leave policies into global shared standards for every company"
          >
            {sharing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            )}
            <span>Share Leave Policies &amp; Types Across Companies</span>
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="mt-3 p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-medium flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="mt-3 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-medium">
          {errorMessage}
        </div>
      )}
    </div>
  );
};
