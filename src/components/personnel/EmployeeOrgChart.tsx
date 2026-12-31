import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Employee } from '../../types/hrms.ts';
import { Users, ChevronDown, ChevronRight, User, Phone, Mail, Building2, MapPin } from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface EmployeeNodeProps {
  employee: Employee;
  subordinates: Employee[];
  allEmployees: Employee[];
  onSelectEmployee: (emp: Employee) => void;
}

const EmployeeNode: React.FC<EmployeeNodeProps> = ({
  employee,
  subordinates,
  allEmployees,
  onSelectEmployee,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const directReports = allEmployees.filter((e) => e.reportingToEmployeeId === employee.id);

  return (
    <div className="flex flex-col items-center">
      {/* Employee Box Card */}
      <div
        onClick={() => onSelectEmployee(employee)}
        className="w-64 bg-white border border-slate-200 rounded-xl p-3 shadow-xs hover:shadow-md hover:border-indigo-400 transition-all cursor-pointer relative group text-left"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center font-bold text-indigo-700 text-sm shrink-0">
            {employee.firstName[0]}{employee.lastName[0]}
          </div>
          <div className="min-w-0 flex-1">
            <h5 className="font-bold text-xs text-slate-900 truncate group-hover:text-indigo-600 transition-colors">
              {employee.fullName}
            </h5>
            <p className="text-[11px] text-slate-500 truncate">{employee.designationName || 'Unassigned'}</p>
            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400 font-mono">
              <span>{employee.employeeId}</span>
              <span>•</span>
              <span className="text-emerald-600 font-semibold font-sans">{formatStatusLabel(employee.employmentStatus)}</span>
            </div>
          </div>
        </div>

        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
          <span className="truncate">{employee.departmentName || 'General Dept'}</span>
          {directReports.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded(!isExpanded);
              }}
              className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100 transition-colors"
            >
              <span>{directReports.length} reports</span>
              {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
          )}
        </div>
      </div>

      {/* Down Connector */}
      {directReports.length > 0 && isExpanded && (
        <div className="w-px h-6 bg-indigo-300" />
      )}

      {/* Subordinates Branch */}
      {directReports.length > 0 && isExpanded && (
        <div className="relative flex justify-center gap-6 pt-2">
          {directReports.map((sub) => (
            <EmployeeNode
              key={sub.id}
              employee={sub}
              subordinates={allEmployees.filter((e) => e.reportingToEmployeeId === sub.id)}
              allEmployees={allEmployees}
              onSelectEmployee={onSelectEmployee}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface EmployeeOrgChartProps {
  onSelectEmployee: (emp: Employee) => void;
}

export const EmployeeOrgChart: React.FC<EmployeeOrgChartProps> = ({ onSelectEmployee }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchEmps = async () => {
      try {
        setLoading(true);
        const url = selectedCompanyId ? `/api/employees?companyId=${selectedCompanyId}` : '/api/employees';
        const res = await authFetch(url);
        if (res.ok) {
          const data = await res.json();
          setEmployees(data.employees || []);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchEmps();
  }, [selectedCompanyId]);

  // Root employees (those without reportingToEmployeeId or whose reportingTo is not in this list)
  const rootEmployees = employees.filter((e) => {
    if (!e.reportingToEmployeeId) return true;
    return !employees.some((other) => other.id === e.reportingToEmployeeId);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Organizational Hierarchy & Reporting Chain</h2>
          <p className="text-sm text-slate-500">
            Interactive organizational chart demonstrating line management, span of control, and supervisory paths.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-slate-500 flex flex-col items-center">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-3"></div>
          <p className="text-sm">Generating Organizational Chart...</p>
        </div>
      ) : employees.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-xl border border-slate-200 text-slate-500">
          <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="text-sm">No employees recorded for this company.</p>
        </div>
      ) : (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 overflow-x-auto min-h-[500px] flex justify-center">
          <div className="flex flex-wrap justify-center gap-12">
            {rootEmployees.map((root) => (
              <EmployeeNode
                key={root.id}
                employee={root}
                subordinates={employees.filter((e) => e.reportingToEmployeeId === root.id)}
                allEmployees={employees}
                onSelectEmployee={onSelectEmployee}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
