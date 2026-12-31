import React, { useState } from 'react';
import {
  Users,
  Calendar,
  Building2,
  MapPin,
  Clock,
  Briefcase,
  UserCheck,
  AlertCircle,
  FileSpreadsheet,
  RefreshCw,
  Search,
} from 'lucide-react';
import { HeadcountAnalyticsData } from '../../types/analytics';
import { formatDate } from '../../utils/dateUtils';

interface HeadcountAnalyticsViewProps {
  data: HeadcountAnalyticsData | null;
  loading: boolean;
  onRefresh: (asOfDate?: string) => void;
  onExport: () => void;
}

export const HeadcountAnalyticsView: React.FC<HeadcountAnalyticsViewProps> = ({
  data,
  loading,
  onRefresh,
  onExport,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(
    data?.asOfDate || new Date().toISOString().split('T')[0]
  );

  const handleDateChange = (newDate: string) => {
    setSelectedDate(newDate);
    onRefresh(newDate);
  };

  if (loading || !data) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-medium">Loading workforce headcount records...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* As-Of-Date Selection Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Workforce Headcount & Demographic Analytics</h2>
          <p className="text-xs text-slate-500">
            Calculated as of selected effective date based on authoritative assignment records.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-medium text-slate-700">As Of Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="bg-transparent border-0 font-bold text-slate-900 focus:outline-none focus:ring-0 p-0 text-xs"
            />
          </div>

          <button
            onClick={() => onRefresh(selectedDate)}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
            title="Recalculate Headcount"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onExport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Headcount Report
          </button>
        </div>
      </div>

      {/* Headcount Key Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Total Workforce</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.totalHeadcount}</div>
          <div className="text-xs text-slate-500 mt-0.5">As of {formatDate(data.asOfDate)}</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-emerald-600">Active Roster</span>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{data.activeCount}</div>
          <div className="text-xs text-slate-500 mt-0.5">Regular employees</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-amber-600">On Probation</span>
          <div className="text-2xl font-bold text-amber-700 mt-1">{data.probationCount}</div>
          <div className="text-xs text-slate-500 mt-0.5">Evaluation period</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-blue-600">Confirmed / Permanent</span>
          <div className="text-2xl font-bold text-blue-700 mt-1">{data.confirmedCount}</div>
          <div className="text-xs text-slate-500 mt-0.5">Confirmed status</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-indigo-600">Contractual Staff</span>
          <div className="text-2xl font-bold text-indigo-700 mt-1">{data.contractCount}</div>
          <div className="text-xs text-slate-500 mt-0.5">Fixed term contracts</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-purple-600">Retiring Soon (60d)</span>
          <div className="text-2xl font-bold text-purple-700 mt-1">{data.approachingRetirementCount}</div>
          <div className="text-xs text-slate-500 mt-0.5">Approaching 60 yrs</div>
        </div>
      </div>

      {/* Department-wise Headcount Breakdown */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-blue-600" />
            <h3 className="font-semibold text-slate-900">Departmental Headcount & Deployment</h3>
          </div>
          <span className="text-xs text-slate-500">Includes active, probation & confirmed staff</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.byDepartment.map((dept, index) => {
            const deptKey = `${dept.departmentId || (dept as any).id || dept.departmentName || 'dept'}-${index}`;
            const deptName = dept.departmentName || (dept as any).name || `Department ${index + 1}`;
            const pct = data.totalHeadcount > 0 ? ((dept.count / data.totalHeadcount) * 100).toFixed(1) : '0';
            return (
              <div key={deptKey} className="p-3.5 rounded-lg border border-slate-100 bg-slate-50/50">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-slate-800 line-clamp-1">{deptName}</span>
                  <span className="text-xs font-bold text-slate-900">{dept.count}</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5 mt-2">
                  <div
                    className="bg-blue-600 h-1.5 rounded-full"
                    style={{ width: `${Math.min(100, Number(pct))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2">
                  <span>{pct}% of workforce</span>
                  <span>
                    {dept.confirmed} Confirmed / {dept.probation} Probation
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Demographics & Tenure Analytics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Location Strength */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 mb-3">
            <MapPin className="w-4 h-4 text-emerald-600" />
            <h4 className="font-semibold text-xs uppercase tracking-wider text-slate-700">Deployment by Plant / Office</h4>
          </div>
          <div className="space-y-3 text-xs">
            {data.byLocation.map((loc, index) => {
              const locKey = `${loc.locationId || (loc as any).id || loc.locationName || 'loc'}-${index}`;
              const locName = loc.locationName || (loc as any).name || `Location ${index + 1}`;
              return (
                <div key={locKey} className="flex items-center justify-between py-1.5 border-b border-slate-50">
                  <span className="text-slate-700 font-medium">{locName}</span>
                  <span className="font-bold text-slate-900">{loc.count} employees</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Gender Breakdown */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 mb-3">
            <Users className="w-4 h-4 text-indigo-600" />
            <h4 className="font-semibold text-xs uppercase tracking-wider text-slate-700">Gender Distribution</h4>
          </div>
          <div className="space-y-3 text-xs">
            {data.byGender.map((g, index) => {
              const genderKey = `${g.gender || 'gender'}-${index}`;
              return (
                <div key={genderKey} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-700 font-medium">{g.gender}</span>
                    <span className="font-bold text-slate-900">
                      {g.count} ({g.percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full ${g.gender === 'Female' ? 'bg-pink-500' : 'bg-blue-600'}`}
                      style={{ width: `${g.percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tenure Distribution */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 mb-3">
            <Clock className="w-4 h-4 text-amber-600" />
            <h4 className="font-semibold text-xs uppercase tracking-wider text-slate-700">Service Duration / Tenure</h4>
          </div>
          <div className="space-y-3 text-xs">
            {data.byTenure.map((t, index) => {
              const tenureKey = `${t.bracket || 'tenure'}-${index}`;
              return (
                <div key={tenureKey} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-700 font-medium">{t.bracket}</span>
                    <span className="font-bold text-slate-900">
                      {t.count} ({t.percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-1.5">
                    <div
                      className="bg-amber-500 h-1.5 rounded-full"
                      style={{ width: `${t.percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
