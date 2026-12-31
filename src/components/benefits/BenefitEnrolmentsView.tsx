import React, { useState } from 'react';
import {
  Shield,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  Users,
  DollarSign,
  Tag,
  Building,
  Calendar,
} from 'lucide-react';
import { EmployeeBenefitEnrolment } from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface BenefitEnrolmentsViewProps {
  enrolments: EmployeeBenefitEnrolment[];
  loading: boolean;
  onOpenEnrolModal: () => void;
  onViewDetails?: (enrolment: EmployeeBenefitEnrolment) => void;
}

export const BenefitEnrolmentsView: React.FC<BenefitEnrolmentsViewProps> = ({
  enrolments,
  loading,
  onOpenEnrolModal,
  onViewDetails,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const categories = Array.from(new Set(enrolments.map((e) => e.categoryCode).filter(Boolean) as string[]));

  const filtered = enrolments.filter((e) => {
    const matchesSearch =
      e.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.enrolmentNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.policyName?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCategory = categoryFilter === 'ALL' || e.categoryCode === categoryFilter;
    const matchesStatus = statusFilter === 'ALL' || e.status === statusFilter;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const totalMembers = enrolments.length;
  const activeMembers = enrolments.filter((e) => e.status === 'ACTIVE').length;
  const totalMonthlyEmployeeShare = enrolments.reduce(
    (acc, cur) => acc + (cur.employeeContribution || 0),
    0
  );
  const totalMonthlyEmployerShare = enrolments.reduce(
    (acc, cur) => acc + (cur.employerContribution || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Total Enrolments</p>
          <p className="text-2xl font-bold text-slate-800 mt-1">{totalMembers}</p>
          <p className="text-2xs text-slate-400 mt-0.5">Active coverage contracts</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Active Members</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{activeMembers}</p>
          <p className="text-2xs text-slate-400 mt-0.5">Currently participating</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Monthly Employee Deductions</p>
          <p className="text-xl font-bold text-indigo-600 mt-1">
            Rs. {totalMonthlyEmployeeShare.toLocaleString()}
          </p>
          <p className="text-2xs text-slate-400 mt-0.5">Via payroll salary components</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Monthly Employer Cost</p>
          <p className="text-xl font-bold text-purple-600 mt-1">
            Rs. {totalMonthlyEmployerShare.toLocaleString()}
          </p>
          <p className="text-2xs text-slate-400 mt-0.5">CPI company liability</p>
        </div>
      </div>

      {/* Control Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex flex-1 w-full flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by employee, policy, or enrolment #..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="TERMINATED">Terminated</option>
            </select>
          </div>
        </div>

        <button
          onClick={onOpenEnrolModal}
          className="w-full sm:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Enrol Employee</span>
        </button>
      </div>

      {/* Enrolment Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Enrolment #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Benefit Policy</th>
                <th className="py-3 px-4 text-right">Opted / Cap</th>
                <th className="py-3 px-4 text-right">Monthly Employee Share</th>
                <th className="py-3 px-4 text-right">Monthly CPI Share</th>
                <th className="py-3 px-4">Coverage Dates</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No active benefit enrolments match criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => onViewDetails && onViewDetails(item)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                      {item.enrolmentNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{item.employeeName}</div>
                      <div className="text-2xs text-slate-500">
                        {item.employeeCode} • {item.departmentName || 'General'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{item.policyName}</div>
                      <span className="inline-block px-1.5 py-0.5 rounded text-2xs bg-slate-100 text-slate-600 mt-0.5 font-medium">
                        {item.categoryCode}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-slate-700">
                      {item.optedAmount ? `Rs. ${item.optedAmount.toLocaleString()}` : 'Standard'}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-indigo-600">
                      Rs. {(item.employeeContribution || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-purple-600">
                      Rs. {(item.employerContribution || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-700">{item.coverageStartDate}</div>
                      <div className="text-2xs text-slate-400">
                        {item.coverageEndDate ? `to ${item.coverageEndDate}` : 'Ongoing'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold border ${
                          item.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : item.status === 'PENDING_APPROVAL'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {formatStatusLabel(item.status)}
                      </span>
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
