import React, { useState, useEffect } from 'react';
import {
  Globe,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  Building2,
  CalendarDays,
  Coins,
  Layers,
  Users,
  Award,
  Clock,
  Briefcase,
  Boxes,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';

interface SharedStandardsBannerProps {
  onStandardsUpdated?: () => void;
  entityName?: string;
}

export const SharedStandardsBanner: React.FC<SharedStandardsBannerProps> = ({
  onStandardsUpdated,
  entityName = 'Organizational standards',
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchStats = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/standards/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Failed to load standards stats', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [selectedCompanyId]);

  const handleShareAll = async () => {
    const confirmed = window.confirm(
      'This will convert all master records (Branches/Locations, Sections, Work Calendars & Holidays, Salary Structures, Departments, Designations, Grades, Positions, Cost Centres, Categories, Employment Types, and Shifts) into Global / Shared Standards. They will immediately become available across all current and future companies / legal entities.\n\nDo you want to proceed?'
    );
    if (!confirmed) return;

    try {
      setSharing(true);
      const res = await authFetch('/api/standards/share-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        setSuccessMessage('Successfully converted all organizational standards (including Employment Types, Branches, Sections, Holidays & Salary Structures) to Global / Shared!');
        await fetchStats();
        if (onStandardsUpdated) {
          onStandardsUpdated();
        }
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to share standards');
      }
    } catch (err: any) {
      alert(err.message || 'Error occurred');
    } finally {
      setSharing(false);
    }
  };

  const currentCompanyName = companies.find((c) => c.id === selectedCompanyId)?.companyName;

  return (
    <div className="bg-gradient-to-r from-indigo-50/90 via-sky-50/70 to-slate-50 border border-indigo-200/90 rounded-2xl p-4 shadow-xs">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-slate-900 tracking-tight">
                Cross-Company Shared Standards
              </h4>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Multi-Entity Active
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100/80 text-indigo-800 border border-indigo-200">
                Shared across all legal entities
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Standard masters created with <span className="font-semibold text-indigo-700">"All Companies (Shared Standard)"</span> are accessible across all companies, including <em>{currentCompanyName || 'Gifto Plastic Industries (SMC-Pvt) Ltd.'}</em> and any newly added legal entities.
            </p>
            {stats && (
              <div className="flex items-center gap-2 mt-2.5 flex-wrap text-[11px] text-slate-700 font-medium">
                {/* Prominent High-Priority Standards: Branches, Sections, Holidays, Salary Structures */}
                <span className="inline-flex items-center gap-1.5 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg shadow-2xs font-semibold text-slate-800">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Branches:</span>
                  <strong className="text-indigo-600 font-bold">{stats.locations?.shared || 0}</strong>/{stats.locations?.total || 0}
                  <span className="text-[10px] text-indigo-700 font-normal">shared</span>
                </span>
                <span className="inline-flex items-center gap-1.5 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg shadow-2xs font-semibold text-slate-800">
                  <Boxes className="w-3.5 h-3.5 text-sky-600" />
                  <span>Sections:</span>
                  <strong className="text-sky-600 font-bold">{stats.sections?.shared || 0}</strong>/{stats.sections?.total || 0}
                  <span className="text-[10px] text-sky-700 font-normal">shared</span>
                </span>
                <span className="inline-flex items-center gap-1.5 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg shadow-2xs font-semibold text-slate-800">
                  <CalendarDays className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Holidays & Calendars:</span>
                  <strong className="text-emerald-600 font-bold">{stats.workCalendars?.shared || 0}</strong>/{stats.workCalendars?.total || 0}
                  <span className="text-[10px] text-emerald-700 font-normal">shared</span>
                </span>
                <span className="inline-flex items-center gap-1.5 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg shadow-2xs font-semibold text-slate-800">
                  <Coins className="w-3.5 h-3.5 text-purple-600" />
                  <span>Salary Structures:</span>
                  <strong className="text-purple-600 font-bold">{stats.salaryStructures?.shared || 0}</strong>/{stats.salaryStructures?.total || 0}
                  <span className="text-[10px] text-purple-700 font-normal">shared</span>
                </span>
                <span className="inline-flex items-center gap-1 bg-white/90 border border-slate-200 px-2 py-0.5 rounded-md text-slate-600">
                  <span>Departments:</span> <strong className="text-slate-800">{stats.departments?.shared || 0}</strong>/{stats.departments?.total || 0}
                </span>
                <span className="inline-flex items-center gap-1 bg-white/90 border border-slate-200 px-2 py-0.5 rounded-md text-slate-600">
                  <span>Designations:</span> <strong className="text-slate-800">{stats.designations?.shared || 0}</strong>/{stats.designations?.total || 0}
                </span>
                <span className="inline-flex items-center gap-1 bg-white/90 border border-slate-200 px-2 py-0.5 rounded-md text-slate-600">
                  <span>Grades:</span> <strong className="text-slate-800">{stats.grades?.shared || 0}</strong>/{stats.grades?.total || 0}
                </span>
                <span className="inline-flex items-center gap-1 bg-white/90 border border-slate-200 px-2 py-0.5 rounded-md text-slate-600">
                  <span>Positions:</span> <strong className="text-slate-800">{stats.jobPositions?.shared || 0}</strong>/{stats.jobPositions?.total || 0}
                </span>
                <span className="inline-flex items-center gap-1 bg-white/90 border border-slate-200 px-2 py-0.5 rounded-md text-slate-600">
                  <span>Employment Types:</span> <strong className="text-slate-800">{stats.employmentTypes?.shared || 0}</strong>/{stats.employmentTypes?.total || 0}
                </span>
                <span className="inline-flex items-center gap-1 bg-white/90 border border-slate-200 px-2 py-0.5 rounded-md text-slate-600">
                  <span>Shifts:</span> <strong className="text-slate-800">{stats.shifts?.shared || 0}</strong>/{stats.shifts?.total || 0}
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-300 rounded-lg shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            title="Convert all company-specific master records to common global standards"
          >
            {sharing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            )}
            <span>Share All Standards Across Companies</span>
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="mt-3 p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-medium flex items-center gap-1.5 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}
    </div>
  );
};
