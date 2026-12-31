import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Search,
  Filter,
  RefreshCw,
  ShieldCheck,
  Building,
  UserCheck,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { EmployeeBenefitEligibility } from '../../types/benefit';

interface BenefitEligibilityViewProps {
  eligibilityList: EmployeeBenefitEligibility[];
  loading: boolean;
  onRefresh: () => void;
  onEnrolClick?: (eligibility: EmployeeBenefitEligibility) => void;
}

export const BenefitEligibilityView: React.FC<BenefitEligibilityViewProps> = ({
  eligibilityList,
  loading,
  onRefresh,
  onEnrolClick,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ELIGIBLE' | 'INELIGIBLE' | 'ENROLLED'>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');

  const departments = Array.from(
    new Set(eligibilityList.map((e) => e.departmentName).filter(Boolean) as string[])
  );

  const filtered = eligibilityList.filter((item) => {
    const matchesSearch =
      item.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.policyName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.policyCode?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === 'ALL'
        ? true
        : statusFilter === 'ENROLLED'
        ? item.isEnrolled
        : statusFilter === 'ELIGIBLE'
        ? item.isEligible && !item.isEnrolled
        : !item.isEligible;

    const matchesDept =
      departmentFilter === 'ALL' || item.departmentName === departmentFilter;

    return matchesSearch && matchesStatus && matchesDept;
  });

  const totalEvaluated = eligibilityList.length;
  const totalEligible = eligibilityList.filter((e) => e.isEligible).length;
  const totalEnrolled = eligibilityList.filter((e) => e.isEnrolled).length;
  const pendingEnrolment = eligibilityList.filter((e) => e.isEligible && !e.isEnrolled).length;

  return (
    <div className="space-y-6">
      {/* Header Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Evaluated Records</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{totalEvaluated}</p>
            <p className="text-2xs text-slate-400 mt-0.5">Policy-Employee Matrix</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Eligible Employees</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{totalEligible}</p>
            <p className="text-2xs text-slate-400 mt-0.5">Meet criteria & tenure</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Actively Enrolled</p>
            <p className="text-2xl font-bold text-blue-600 mt-1">{totalEnrolled}</p>
            <p className="text-2xs text-slate-400 mt-0.5">Confirmed membership</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Eligible (Not Enrolled)</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{pendingEnrolment}</p>
            <p className="text-2xs text-slate-400 mt-0.5">Awaiting active onboarding</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Control Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-1 w-full flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by employee name, code, policy name or code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="ENROLLED">Enrolled</option>
              <option value="ELIGIBLE">Eligible (Not Enrolled)</option>
              <option value="INELIGIBLE">Ineligible</option>
            </select>

            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={onRefresh}
          disabled={loading}
          className="w-full sm:w-auto px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Re-Evaluate Matrix</span>
        </button>
      </div>

      {/* Eligibility Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Department & Grade</th>
                <th className="py-3 px-4">Benefit Policy</th>
                <th className="py-3 px-4">Tenure / Service</th>
                <th className="py-3 px-4">Eligibility Status</th>
                <th className="py-3 px-4">Enrolment</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No matching eligibility records found.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{item.employeeName}</div>
                      <div className="text-2xs text-slate-500">{item.employeeCode}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-700">{item.departmentName || '—'}</div>
                      <div className="text-2xs font-medium text-indigo-600">
                        {item.gradeName ? `Grade: ${item.gradeName}` : 'No Grade'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{item.policyName}</div>
                      <div className="text-2xs text-slate-500 flex items-center gap-1">
                        <span className="font-mono">{item.policyCode}</span>
                        <span>•</span>
                        <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                          {item.categoryCode}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-700 font-medium">
                        {item.serviceMonths} mos
                      </div>
                      <div className="text-2xs text-slate-400">
                        Required: {item.minServiceMonthsRequired || 0} mos
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      {item.isEligible ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-2xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          Eligible
                        </span>
                      ) : (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-2xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            <XCircle className="w-3 h-3" />
                            Ineligible
                          </span>
                          {item.ineligibilityReason && (
                            <p className="text-2xs text-slate-400 line-clamp-1 max-w-xs">
                              {item.ineligibilityReason}
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {item.isEnrolled ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          <ShieldCheck className="w-3 h-3" />
                          Enrolled
                        </span>
                      ) : (
                        <span className="text-2xs text-slate-400 font-medium">Not Enrolled</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {item.isEligible && !item.isEnrolled && onEnrolClick && (
                        <button
                          onClick={() => onEnrolClick(item)}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-2xs font-semibold rounded-md shadow-2xs transition-colors"
                        >
                          Enrol Now
                        </button>
                      )}
                      {item.isEnrolled && (
                        <span className="text-2xs text-emerald-600 font-medium">Active Member</span>
                      )}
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
