import React, { useState } from 'react';
import {
  Building2,
  Users,
  Search,
  Eye,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  X,
  UserCheck,
} from 'lucide-react';
import { DepartmentHeadcountItem } from '../../types/analytics';
import { formatDate } from '../../utils/dateUtils.ts';

interface DepartmentHeadcountViewProps {
  departments: DepartmentHeadcountItem[];
  loading: boolean;
  onRefresh: () => void;
  onExport: (filteredData?: DepartmentHeadcountItem[]) => void;
}

export const DepartmentHeadcountView: React.FC<DepartmentHeadcountViewProps> = ({
  departments,
  loading,
  onRefresh,
  onExport,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDeptForDrilldown, setSelectedDeptForDrilldown] = useState<DepartmentHeadcountItem | null>(null);

  const filtered = departments.filter((d) =>
    d.departmentName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Department Headcount & Benchmarking</h2>
          <p className="text-xs text-slate-500">
            Actual headcount vs approved budgeted positions with drill-down to employee assignment records.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Filter department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <button
            onClick={onRefresh}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => onExport(searchQuery ? filtered : departments)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Summary
          </button>
        </div>
      </div>

      {/* Departments Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <th className="py-3 px-4">Department Name</th>
                <th className="py-3 px-3">Location / Plant</th>
                <th className="py-3 px-3 text-right">Actual Count</th>
                <th className="py-3 px-3 text-right">Budgeted</th>
                <th className="py-3 px-3 text-right">Variance</th>
                <th className="py-3 px-3 text-center">Vacancies</th>
                <th className="py-3 px-3 text-center">Staffing Status</th>
                <th className="py-3 px-4 text-center">Drill-Down</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No department headcount records found.
                  </td>
                </tr>
              ) : (
                filtered.map((dept, index) => (
                  <tr key={`${dept.departmentId || (dept as any).id || 'dept'}-${index}`} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900">{dept.departmentName}</td>
                    <td className="py-3 px-3 text-slate-600">{dept.locationName}</td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900">{dept.actualHeadcount}</td>
                    <td className="py-3 px-3 text-right text-slate-600">
                      {dept.budgetedHeadcount !== null ? dept.budgetedHeadcount : 'N/A'}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-semibold ${
                        (dept.variance || 0) < 0
                          ? 'text-amber-600'
                          : (dept.variance || 0) > 0
                          ? 'text-blue-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {dept.variance !== null ? `${dept.variance > 0 ? '+' : ''}${dept.variance}` : '-'}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {dept.vacantPositions > 0 ? (
                        <span className="px-2 py-0.5 rounded font-semibold bg-amber-100 text-amber-800 text-[10px]">
                          {dept.vacantPositions} open
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                          dept.staffingStatus === 'ON_BUDGET'
                            ? 'bg-emerald-100 text-emerald-800'
                            : dept.staffingStatus === 'UNDERSTAFFED'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {dept.staffingStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => setSelectedDeptForDrilldown(dept)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 text-slate-700 rounded text-xs font-medium transition-colors border border-slate-200"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Staff ({dept.employees.length})
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drilldown Employee Modal */}
      {selectedDeptForDrilldown && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl overflow-hidden border border-slate-200 flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  {selectedDeptForDrilldown.departmentName} - Employee Assignment Roster
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedDeptForDrilldown.actualHeadcount} Active Personnel deployed in this department
                </p>
              </div>
              <button
                onClick={() => setSelectedDeptForDrilldown(null)}
                className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-500 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <th className="py-2.5 px-3">Emp Code</th>
                      <th className="py-2.5 px-3">Full Name</th>
                      <th className="py-2.5 px-3">Designation</th>
                      <th className="py-2.5 px-3">Grade</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Joining Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedDeptForDrilldown.employees.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          No individual employees assigned to this department.
                        </td>
                      </tr>
                    ) : (
                      selectedDeptForDrilldown.employees.map((emp, index) => (
                        <tr key={emp.id || emp.employeeCode || `emp-drill-${index}`} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{emp.employeeCode}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-800">{emp.fullName}</td>
                          <td className="py-2.5 px-3 text-slate-600">{emp.designationName}</td>
                          <td className="py-2.5 px-3 text-slate-600">{emp.gradeName}</td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                              {emp.employmentStatus}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-500">{formatDate(emp.joiningDate)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                onClick={() => setSelectedDeptForDrilldown(null)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
