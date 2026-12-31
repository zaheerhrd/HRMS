import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import {
  Employee,
  Company,
  Location,
  Department,
  Section,
  Designation,
  JobPosition,
  Grade,
  CostCentre,
  Shift,
  EmploymentType,
  EmployeeCategory,
  EmploymentStatusType,
} from '../../types/hrms.ts';
import { EmployeeProfileModal } from './EmployeeProfileModal.tsx';
import { EmployeeFormModal } from './EmployeeFormModal.tsx';
import { EmployeeAssignmentModal } from './EmployeeAssignmentModal.tsx';
import { EmployeeStatusChangeModal } from './EmployeeStatusChangeModal.tsx';
import { EmployeeAvatar } from './EmployeeAvatar.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import {
  Users,
  Search,
  Filter,
  Plus,
  LayoutGrid,
  List,
  Download,
  Eye,
  Edit2,
  TrendingUp,
  Clock,
  Sparkles,
  AlertCircle,
  Building2,
  MapPin,
  Briefcase,
  ChevronRight,
  Phone,
  Mail,
  UserCheck,
  Fingerprint,
  Lock,
  X,
} from 'lucide-react';
import { isEmployeeProfileLocked, isSuperAdminUser } from '../../utils/employeeProfileLock.ts';

interface EmployeeMasterProps {
  onNavigateToOrgChart?: () => void;
  onNavigateToEmploymentTypes?: () => void;
}

export const EmployeeMaster: React.FC<EmployeeMasterProps> = ({
  onNavigateToOrgChart,
  onNavigateToEmploymentTypes,
}) => {
  const { authFetch, currentUser } = useAuth();
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const { selectedCompanyId, companies } = useCompany();

  // Data states
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [managerDirectory, setManagerDirectory] = useState<Employee[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    probation: 0,
    confirmed: 0,
    noticePeriod: 0,
    inactive: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Auxiliary masters
  const [locations, setLocations] = useState<Location[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [costCentres, setCostCentres] = useState<CostCentre[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [employmentTypes, setEmploymentTypes] = useState<EmploymentType[]>([]);
  const [categories, setCategories] = useState<EmployeeCategory[]>([]);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  // Modals state
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [employeeToEdit, setEmployeeToEdit] = useState<Employee | null>(null);

  const [assignmentModalEmployee, setAssignmentModalEmployee] = useState<Employee | null>(null);
  const [statusChangeEmployee, setStatusChangeEmployee] = useState<Employee | null>(null);
  const [confirmToggleEmployee, setConfirmToggleEmployee] = useState<Employee | null>(null);

  // Fetch employees
  const fetchEmployees = async (overrideSearch?: string) => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (selectedCompanyId) params.append('companyId', selectedCompanyId);
      if (selectedLocation) params.append('locationId', selectedLocation);
      if (selectedDepartment) params.append('departmentId', selectedDepartment);
      if (selectedStatus) params.append('employmentStatus', selectedStatus);
      if (overrideSearch) params.append('search', overrideSearch);

      const res = await authFetch(`/api/employees?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setEmployees(data.employees || []);
        if (data.stats) setStats(data.stats);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to fetch employees');
      }
    } catch (err: any) {
      setError(err.message || 'Error occurred while loading employees');
    } finally {
      setLoading(false);
    }
  };

  // Instant real-time live filtering on every keystroke
  const filteredEmployees = useMemo(() => {
    if (!searchTerm.trim()) return employees;
    const searchWords = searchTerm.trim().toLowerCase().split(/\s+/).filter(Boolean);

    return employees.filter((emp) => {
      const searchableFields = [
        emp.fullName,
        emp.firstName,
        emp.middleName,
        emp.lastName,
        emp.fatherName,
        emp.employeeId,
        emp.employeeCode,
        emp.officialEmail,
        emp.personalEmail,
        emp.mobileNumber,
        emp.alternateMobileNumber,
        emp.cnic,
        emp.designationName,
        emp.departmentName,
        emp.locationName,
        emp.sectionName,
        emp.gradeName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchWords.every((word) => searchableFields.includes(word));
    });
  }, [employees, searchTerm]);

  // Unfiltered directory for Reporting Line Manager selection across departments/locations/filters
  const fetchManagerDirectory = async () => {
    try {
      const res = await authFetch('/api/employees?format=array');
      if (res.ok) {
        const data = await res.json();
        setManagerDirectory(Array.isArray(data) ? data : data.employees || []);
      }
    } catch (e) {
      console.warn('Could not load reporting manager directory:', e);
    }
  };

  // Fetch organizational reference masters
  const fetchAuxMasters = async () => {
    try {
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const safeJson = async (res: Response) => {
        try {
          if (!res.ok) return [];
          const text = await res.text();
          if (!text || text.startsWith('<')) return [];
          return JSON.parse(text);
        } catch {
          return [];
        }
      };

      const [
        locRes,
        deptRes,
        secRes,
        desigRes,
        posRes,
        grdRes,
        ccRes,
        shfRes,
        etRes,
        catRes,
      ] = await Promise.all([
        authFetch(`/api/locations${q}`),
        authFetch(`/api/departments${q}`),
        authFetch(`/api/sections${q}`),
        authFetch(`/api/designations${q}`),
        authFetch(`/api/positions${q}`),
        authFetch(`/api/grades${q}`),
        authFetch(`/api/cost-centres${q}`),
        authFetch(`/api/shifts${q}`),
        authFetch(`/api/employment-types${q}`),
        authFetch(`/api/employee-categories${q}`),
      ]);

      if (!etRes.ok) {
        console.warn('Failed to fetch employment types:', etRes.status, etRes.statusText);
      }

      const [locs, depts, secs, desigs, poss, grds, ccs, shfs, ets, cats] = await Promise.all([
        safeJson(locRes),
        safeJson(deptRes),
        safeJson(secRes),
        safeJson(desigRes),
        safeJson(posRes),
        safeJson(grdRes),
        safeJson(ccRes),
        safeJson(shfRes),
        safeJson(etRes),
        safeJson(catRes),
      ]);

      setLocations(locs);
      setDepartments(depts);
      setSections(secs);
      setDesignations(desigs);
      setPositions(poss);
      setGrades(grds);
      setCostCentres(ccs);
      setShifts(shfs);
      setEmploymentTypes(ets);
      setCategories(cats);
    } catch (e) {
      console.error('Failed to fetch auxiliary masters:', e);
    }
  };

  useEffect(() => {
    fetchEmployees();
    fetchAuxMasters();
    fetchManagerDirectory();
  }, [selectedCompanyId, selectedLocation, selectedDepartment, selectedStatus]);

  // Handle Search submit
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
  };

  // Export CSV
  const handleExportCSV = () => {
    if (filteredEmployees.length === 0) return;
    const headers = [
      'Employee ID',
      'Full Name',
      'Father Name',
      'Gender',
      'Date of Birth',
      'Mobile',
      'Official Email',
      'Company',
      'Location',
      'Department',
      'Designation',
      'Grade',
      'Joining Date',
      'Employment Status',
      'Status',
    ];
    const rows = filteredEmployees.map((e) => [
      e.employeeId,
      `"${e.fullName}"`,
      `"${e.fatherName}"`,
      e.gender,
      e.dateOfBirth ? formatDate(e.dateOfBirth) : '',
      `"${e.mobileNumber}"`,
      e.officialEmail || '',
      `"${e.companyName || ''}"`,
      `"${e.locationName || ''}"`,
      `"${e.departmentName || ''}"`,
      `"${e.designationName || ''}"`,
      `"${e.gradeName || ''}"`,
      e.joiningDate ? formatDate(e.joiningDate) : '',
      e.employmentStatus,
      e.status,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `employees_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Save new / edited employee
  const handleSaveEmployee = async (employeeData: any) => {
    const isEdit = Boolean(employeeToEdit);
    const url = isEdit ? `/api/employees/${employeeToEdit!.id}` : '/api/employees';
    const method = isEdit ? 'PUT' : 'POST';

    const overrideHeader =
      employeeData && typeof employeeData.overrideReason === 'string' && employeeData.overrideReason.trim()
        ? { 'X-Profile-Override-Reason': employeeData.overrideReason.trim() }
        : {};

    const res = await authFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...overrideHeader },
      body: JSON.stringify(employeeData),
    });

    if (res.ok) {
      setIsFormModalOpen(false);
      setEmployeeToEdit(null);
      await Promise.all([fetchEmployees(), fetchManagerDirectory()]);
    } else {
      const err = await res.json();
      throw new Error(err.error || 'Failed to save employee');
    }
  };

  // Record assignment / promotion
  const handleSaveAssignment = async (assignmentData: any) => {
    if (!assignmentModalEmployee) return;
    const res = await authFetch(`/api/employees/${assignmentModalEmployee.id}/assignments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(assignmentData),
    });
    if (res.ok) {
      setAssignmentModalEmployee(null);
      await Promise.all([fetchEmployees(), fetchManagerDirectory()]);
      if (selectedProfileId === assignmentModalEmployee.id) {
        // Trigger re-fetch inside profile if open
        setSelectedProfileId(null);
        setTimeout(() => setSelectedProfileId(assignmentModalEmployee.id), 50);
      }
    } else {
      const err = await res.json();
      throw new Error(err.error || 'Failed to record assignment');
    }
  };

  // Status change
  const handleSaveStatusChange = async (
    newStatus: EmploymentStatusType,
    changeReason: string,
    effectiveDate: string,
    remarks?: string
  ) => {
    if (!statusChangeEmployee) return;
    const res = await authFetch(`/api/employees/${statusChangeEmployee.id}/status-change`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newStatus, changeReason, effectiveDate, remarks }),
    });
    if (res.ok) {
      setStatusChangeEmployee(null);
      await fetchEmployees();
      if (selectedProfileId === statusChangeEmployee.id) {
        setSelectedProfileId(null);
        setTimeout(() => setSelectedProfileId(statusChangeEmployee.id), 50);
      }
    } else {
      const err = await res.json();
      throw new Error(err.error || 'Failed to change status');
    }
  };

  // Toggle active/inactive
  const handleToggleStatus = async () => {
    if (!confirmToggleEmployee) return;
    const nextStatus = confirmToggleEmployee.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const res = await authFetch(`/api/employees/${confirmToggleEmployee.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setConfirmToggleEmployee(null);
      await fetchEmployees();
    }
  };

  const getStatusBadge = (status: EmploymentStatusType) => {
    switch (status) {
      case 'CONFIRMED':
      case 'ACTIVE':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'PROBATION':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'NOTICE_PERIOD':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'SUSPENDED':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'ON_LEAVE':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Employee Master / Personnel Management
            </h2>
          </div>
          <p className="text-sm text-slate-500">
            Centralized employee record repository, career assignment timelines, and statutory profiles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredEmployees.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 shadow-2xs transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEmployeeToEdit(null);
              setIsFormModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Onboard Employee</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Total Headcount
          </span>
          <span className="text-2xl font-bold text-slate-900 mt-0.5 block">{stats.total}</span>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider block">
            Confirmed Regular
          </span>
          <span className="text-2xl font-bold text-emerald-700 mt-0.5 block">{stats.confirmed}</span>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider block">
            On Probation
          </span>
          <span className="text-2xl font-bold text-amber-700 mt-0.5 block">{stats.probation}</span>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-purple-600 uppercase tracking-wider block">
            On Notice Period
          </span>
          <span className="text-2xl font-bold text-purple-700 mt-0.5 block">{stats.noticePeriod}</span>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider block">
            Active Status
          </span>
          <span className="text-2xl font-bold text-indigo-700 mt-0.5 block">{stats.active}</span>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            Inactive / Separated
          </span>
          <span className="text-2xl font-bold text-slate-500 mt-0.5 block">{stats.inactive}</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Employee ID, Name, Father Name, Phone, CNIC, Designation, Department..."
              className="w-full pl-9 pr-8 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 transition-colors"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">All Locations</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.locationName}
                </option>
              ))}
            </select>

            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">All Statuses</option>
              <option value="PROBATION">Probation</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="ACTIVE">Active</option>
              <option value="NOTICE_PERIOD">Notice Period</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="RESIGNED">Resigned</option>
              <option value="TERMINATED">Terminated</option>
              <option value="DISMISSED">Dismissed</option>
              <option value="RETIRED">Retired</option>
              <option value="CONTRACT_EXPIRED">Contract Expired</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded-lg transition-colors"
            >
              Filter
            </button>

            {/* Toggle View Mode */}
            <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden ml-auto">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-2 transition-colors ${
                  viewMode === 'table' ? 'bg-indigo-50 text-indigo-600' : 'bg-white text-slate-400 hover:text-slate-600'
                }`}
                title="Table View"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-2 transition-colors ${
                  viewMode === 'grid' ? 'bg-indigo-50 text-indigo-600' : 'bg-white text-slate-400 hover:text-slate-600'
                }`}
                title="Grid / Directory View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </form>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-red-700 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* EMPLOYEE DATA VIEW */}
      {loading ? (
        <div className="py-16 text-center text-slate-500 flex flex-col items-center">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-3"></div>
          <p className="text-sm font-medium">Loading Employee Master Data...</p>
        </div>
      ) : employees.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-xl border border-slate-200">
          <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-900">No Employees Found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
            No employee records match the selected company or filters. Click "Onboard Employee" to register a new employee.
          </p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setEmployeeToEdit(null);
                setIsFormModalOpen(true);
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
            >
              Onboard Employee
            </button>
          </div>
        </div>
      ) : filteredEmployees.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-xl border border-slate-200">
          <Search className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-900">No Matching Employees</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
            No employee matches your search for "<span className="font-semibold text-slate-700">{searchTerm}</span>". Check the spelling or search by Employee ID, Phone, Department, or Designation.
          </p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
            >
              Clear Search Filter
            </button>
          </div>
        </div>
      ) : viewMode === 'table' ? (
        /* TABLE VIEW */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Employee ID</th>
                  <th className="px-4 py-3">Name & Father Name</th>
                  <th className="px-4 py-3">Department & Designation</th>
                  <th className="px-4 py-3">Location / Plant</th>
                  <th className="px-4 py-3">Joining Date</th>
                  <th className="px-4 py-3">Employment Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-mono">
                      <button
                        type="button"
                        onClick={() => setSelectedProfileId(emp.id)}
                        className="font-bold text-indigo-600 hover:text-indigo-800 hover:underline px-2 py-0.5 bg-indigo-50 rounded border border-indigo-100"
                      >
                        {emp.employeeId}
                      </button>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <EmployeeAvatar
                          src={emp.profilePhotoUrl}
                          firstName={emp.firstName}
                          lastName={emp.lastName}
                          fullName={emp.fullName}
                          className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 font-bold text-slate-700 text-xs"
                        />
                        <div>
                          <span
                            onClick={() => setSelectedProfileId(emp.id)}
                            className="font-bold text-slate-900 block hover:text-indigo-600 cursor-pointer"
                          >
                            {emp.fullName}
                          </span>
                          <span className="text-[11px] text-slate-400">S/D/W/O: {emp.fatherName}</span>
                          {emp.cnic && (
                            <span className="text-[10px] font-mono text-indigo-600 font-medium block">
                              CNIC: {emp.cnic}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900 block">{emp.designationName || '—'}</span>
                      <span className="text-[11px] text-slate-500">{emp.departmentName || '—'}</span>
                    </td>

                    <td className="px-4 py-3 text-slate-700">
                      <span>{emp.locationName}</span>
                    </td>

                    <td className="px-4 py-3 font-mono text-slate-600">
                      {formatDate(emp.joiningDate)}
                    </td>

                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-full border ${getStatusBadge(emp.employmentStatus)}`}>
                        {formatStatusLabel(emp.employmentStatus)}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {isEmployeeProfileLocked(emp) && (
                          <span
                            className="p-1.5 text-slate-500 bg-slate-100 border border-slate-200 rounded inline-flex items-center justify-center"
                            title="Read-only locked profile"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => setSelectedProfileId(emp.id)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                          title={isEmployeeProfileLocked(emp) ? 'View Read-Only Profile Dossier' : 'View 360 Profile Dossier'}
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {!isEmployeeProfileLocked(emp) && (
                          <>
                            <button
                              type="button"
                              onClick={() => setAssignmentModalEmployee(emp)}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                              title="Promote / Transfer"
                            >
                              <TrendingUp className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setStatusChangeEmployee(emp)}
                              className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded"
                              title="Change Employment Status"
                            >
                              <Clock className="w-4 h-4" />
                            </button>
                          </>
                        )}

                        {(!isEmployeeProfileLocked(emp) || isSuperAdmin) && (
                          <button
                            type="button"
                            onClick={() => {
                              setEmployeeToEdit(emp);
                              setIsFormModalOpen(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded"
                            title={
                              isEmployeeProfileLocked(emp)
                                ? 'SUPER_ADMIN: Unlock & Correct Data'
                                : 'Edit Details'
                            }
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* GRID / CARDS VIEW */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEmployees.map((emp) => (
            <div
              key={emp.id}
              className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs hover:shadow-md hover:border-indigo-300 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <EmployeeAvatar
                      src={emp.profilePhotoUrl}
                      firstName={emp.firstName}
                      lastName={emp.lastName}
                      fullName={emp.fullName}
                      className="w-12 h-12 rounded-full bg-indigo-50 border border-indigo-200 font-bold text-indigo-700 text-base"
                    />
                    <div>
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-indigo-900 border">
                        {emp.employeeId}
                      </span>
                      <h4
                        onClick={() => setSelectedProfileId(emp.id)}
                        className="font-bold text-sm text-slate-900 mt-0.5 hover:text-indigo-600 cursor-pointer"
                      >
                        {emp.fullName}
                      </h4>
                      <p className="text-xs text-slate-500">{emp.designationName}</p>
                    </div>
                  </div>

                  <span className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded-full border ${getStatusBadge(emp.employmentStatus)}`}>
                    {formatStatusLabel(emp.employmentStatus)}
                  </span>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{emp.departmentName || '—'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{emp.locationName}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{emp.mobileNumber}</span>
                  </div>
                  {emp.cnic && (
                    <div className="flex items-center gap-1.5 font-mono text-[11px] text-indigo-600">
                      <Fingerprint className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      <span>{emp.cnic}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-mono">
                  Joined: {formatDate(emp.joiningDate)}
                </span>

                <button
                  type="button"
                  onClick={() => setSelectedProfileId(emp.id)}
                  className="px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 rounded transition-colors flex items-center gap-1"
                >
                  <span>Dossier</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 360 PROFILE DOSSIER MODAL */}
      <EmployeeProfileModal
        isOpen={Boolean(selectedProfileId)}
        onClose={() => setSelectedProfileId(null)}
        employeeId={selectedProfileId}
        onOpenStatusChange={(emp) => setStatusChangeEmployee(emp)}
        onOpenAssignment={(emp) => setAssignmentModalEmployee(emp)}
        onOpenEdit={(emp) => {
          setSelectedProfileId(null);
          setEmployeeToEdit(emp);
          setIsFormModalOpen(true);
        }}
        onRefreshList={fetchEmployees}
      />

      {/* ONBOARDING & EDIT FORM MODAL */}
      <EmployeeFormModal
        isOpen={isFormModalOpen}
        onClose={() => {
          setIsFormModalOpen(false);
          setEmployeeToEdit(null);
        }}
        employeeToEdit={employeeToEdit}
        companies={companies}
        locations={locations}
        departments={departments}
        sections={sections}
        designations={designations}
        positions={positions}
        grades={grades}
        costCentres={costCentres}
        shifts={shifts}
        employmentTypes={employmentTypes}
        categories={categories}
        allEmployees={managerDirectory.length > 0 ? managerDirectory : employees}
        selectedCompanyId={selectedCompanyId}
        onSave={handleSaveEmployee}
        onNavigateToEmploymentTypes={onNavigateToEmploymentTypes}
      />

      {/* ASSIGNMENT PROMOTION/TRANSFER MODAL */}
      <EmployeeAssignmentModal
        isOpen={Boolean(assignmentModalEmployee)}
        onClose={() => setAssignmentModalEmployee(null)}
        employee={assignmentModalEmployee}
        companies={companies}
        locations={locations}
        departments={departments}
        sections={sections}
        designations={designations}
        positions={positions}
        grades={grades}
        costCentres={costCentres}
        shifts={shifts}
        employmentTypes={employmentTypes}
        categories={categories}
        allEmployees={managerDirectory.length > 0 ? managerDirectory : employees}
        onSave={handleSaveAssignment}
      />

      {/* STATUS CHANGE MODAL */}
      <EmployeeStatusChangeModal
        isOpen={Boolean(statusChangeEmployee)}
        onClose={() => setStatusChangeEmployee(null)}
        employee={statusChangeEmployee}
        onSave={handleSaveStatusChange}
      />

      {/* STATUS TOGGLE CONFIRMATION */}
      <ConfirmModal
        isOpen={Boolean(confirmToggleEmployee)}
        onClose={() => setConfirmToggleEmployee(null)}
        onConfirm={handleToggleStatus}
        title={confirmToggleEmployee?.status === 'ACTIVE' ? 'Deactivate Employee' : 'Activate Employee'}
        message={`Are you sure you want to change the status of ${confirmToggleEmployee?.fullName} to ${
          confirmToggleEmployee?.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
        }?`}
        confirmText={confirmToggleEmployee?.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmToggleEmployee?.status === 'ACTIVE' ? 'danger' : 'primary'}
      />
    </div>
  );
};
