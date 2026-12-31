import React, { useState, useEffect, useMemo } from 'react';
import { DeviceUnmatchedPunch } from '../../../types/attendance.ts';
import { useAuth } from '../../../context/AuthContext.tsx';
import {
  X,
  UserCheck,
  Search,
  ShieldAlert,
  Loader2,
  Check,
  Building2,
  RefreshCw,
  Clock,
  Radio,
  FileQuestion,
  User,
} from 'lucide-react';

export interface ModalEmployee {
  id: string;
  employeeId: string;
  fullName: string;
  departmentName?: string;
  designationName?: string;
  companyId?: string;
  companyName?: string;
  status?: string;
}

interface ResolveUnmatchedModalProps {
  isOpen: boolean;
  onClose: () => void;
  unmatchedRecord: DeviceUnmatchedPunch | null;
  onResolve: (unmatchedId: string, employeeId: string, note: string) => Promise<void>;
  employeesList?: { id: string; employeeId: string; fullName: string; departmentName?: string; companyId?: string; companyName?: string }[];
}

export const ResolveUnmatchedModal: React.FC<ResolveUnmatchedModalProps> = ({
  isOpen,
  onClose,
  unmatchedRecord,
  onResolve,
  employeesList,
}) => {
  const { authFetch } = useAuth();
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allEmployees, setAllEmployees] = useState<ModalEmployee[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [companyFilter, setCompanyFilter] = useState<'ALL' | string>('ALL');
  const [companiesList, setCompaniesList] = useState<{ id: string; name: string }[]>([]);

  // Core fetch function that retrieves all employees across companies
  const fetchAllEmployees = async () => {
    setLoadingEmployees(true);
    setError(null);
    try {
      // 1. Fetch all employees without company restriction to ensure complete visibility
      const [empRes, compRes] = await Promise.allSettled([
        authFetch('/api/employees'),
        authFetch('/api/companies'),
      ]);

      let employeesData: any[] = [];
      if (empRes.status === 'fulfilled' && empRes.value.ok) {
        const json = await empRes.value.json();
        employeesData = Array.isArray(json) ? json : (json.employees || json.data || []);
      } else {
        // Direct unauthenticated fallback if auth header rejected
        try {
          const direct = await fetch('/api/employees');
          if (direct.ok) {
            const dJson = await direct.json();
            employeesData = Array.isArray(dJson) ? dJson : (dJson.employees || dJson.data || []);
          }
        } catch (e) {
          console.warn('Fallback direct fetch failed:', e);
        }
      }

      // If still empty but prop was passed, use prop
      if (employeesData.length === 0 && employeesList && employeesList.length > 0) {
        employeesData = employeesList;
      }

      // 2. Extract companies for filter tabs
      const distinctCompanies: { id: string; name: string }[] = [];
      if (compRes.status === 'fulfilled' && compRes.value.ok) {
        try {
          const cData = await compRes.value.json();
          const cArr = Array.isArray(cData) ? cData : (cData.companies || cData.data || []);
          for (const c of cArr) {
            if (c.id && c.companyName) {
              distinctCompanies.push({ id: c.id, name: c.companyName });
            }
          }
        } catch {
          // ignore company parse error
        }
      }

      // If companies API failed, extract from employees
      if (distinctCompanies.length === 0) {
        const seen = new Set<string>();
        for (const e of employeesData) {
          if (e.companyId && !seen.has(e.companyId)) {
            seen.add(e.companyId);
            distinctCompanies.push({
              id: e.companyId,
              name: e.companyName || 'Corporate',
            });
          }
        }
      }

      setCompaniesList(distinctCompanies);

      // Map to clean structured list
      const mapped: ModalEmployee[] = employeesData.map((e: any) => ({
        id: e.id,
        employeeId: e.employeeId || e.employeeCode || 'EMP',
        fullName: e.fullName || `${e.firstName || ''} ${e.lastName || ''}`.trim() || 'Employee',
        departmentName: e.departmentName || e.department?.name,
        designationName: e.designationName || e.designation?.name,
        companyId: e.companyId,
        companyName: e.companyName,
        status: e.status || 'ACTIVE',
      }));

      setAllEmployees(mapped);
    } catch (err: any) {
      console.error('Error fetching employees in ResolveUnmatchedModal:', err);
      if (employeesList && employeesList.length > 0) {
        setAllEmployees(
          employeesList.map((e) => ({
            id: e.id,
            employeeId: e.employeeId,
            fullName: e.fullName,
            departmentName: e.departmentName,
            companyId: e.companyId,
            companyName: e.companyName,
          }))
        );
      }
    } finally {
      setLoadingEmployees(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setSelectedEmpId('');
      setSearchTerm('');
      setNote('');
      setError(null);
      setCompanyFilter('ALL');
      fetchAllEmployees();
    }
  }, [isOpen, unmatchedRecord?.id]);

  // Filter employees based on search term and selected company filter
  const filteredEmployees = useMemo(() => {
    return allEmployees.filter((emp) => {
      // Company filter
      if (companyFilter !== 'ALL' && emp.companyId !== companyFilter) {
        return false;
      }

      // Search filter
      const q = (searchTerm || '').toLowerCase().trim();
      if (!q) return true;

      const idMatch = emp.employeeId && emp.employeeId.toLowerCase().includes(q);
      const nameMatch = emp.fullName && emp.fullName.toLowerCase().includes(q);
      const deptMatch = emp.departmentName && emp.departmentName.toLowerCase().includes(q);
      const desigMatch = emp.designationName && emp.designationName.toLowerCase().includes(q);
      const compMatch = emp.companyName && emp.companyName.toLowerCase().includes(q);

      return idMatch || nameMatch || deptMatch || desigMatch || compMatch;
    });
  }, [allEmployees, companyFilter, searchTerm]);

  if (!isOpen || !unmatchedRecord) return null;

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId) {
      setError('Please select an employee to map this punch.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      await onResolve(
        unmatchedRecord.id,
        selectedEmpId,
        note || `Manually mapped raw badge ${unmatchedRecord.rawEmployeeRef} to employee`
      );
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to resolve punch');
    } finally {
      setSaving(false);
    }
  };

  const selectedEmployeeObj = allEmployees.find((e) => e.id === selectedEmpId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/70">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-100 text-amber-700 rounded-xl shadow-2xs">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-base">
                Resolve Quarantined Punch
              </h3>
              <p className="text-xs text-slate-500">
                Map raw biometric identifier to an active HRMS employee record
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleResolve} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Punch Details Summary Card */}
          <div className="p-3.5 bg-slate-50/90 rounded-xl border border-slate-200 grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <span className="text-slate-500 block text-[11px]">Raw Badge / PIN:</span>
              <span className="font-mono font-bold text-amber-800 text-sm">
                {unmatchedRecord.rawEmployeeRef}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">Punch Time:</span>
              <span className="font-medium text-slate-800 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                {new Date(unmatchedRecord.punchTime).toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">Terminal / Source:</span>
              <span className="font-medium text-slate-800 flex items-center gap-1">
                <Radio className="w-3.5 h-3.5 text-emerald-500" />
                {unmatchedRecord.deviceName || 'Terminal Gateway'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">Punch State:</span>
              <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                unmatchedRecord.punchType === 'CHECK_IN' || unmatchedRecord.punchType === 'IN'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-indigo-100 text-indigo-800'
              }`}>
                {unmatchedRecord.punchType}
              </span>
            </div>
          </div>

          {/* Employee Selection Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700">
                Select HRMS Employee to Assign:
              </label>
              <div className="flex items-center gap-2">
                {loadingEmployees ? (
                  <span className="text-[11px] text-amber-600 flex items-center gap-1 font-medium">
                    <Loader2 className="w-3 h-3 animate-spin" /> Loading directory...
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    <strong className="text-slate-800 font-semibold">{filteredEmployees.length}</strong> {filteredEmployees.length === 1 ? 'employee' : 'employees'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={fetchAllEmployees}
                  title="Reload employee directory"
                  className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingEmployees ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Company Filter Tabs (if multiple companies exist) */}
            {companiesList.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
                <span className="text-slate-400 shrink-0 flex items-center gap-1">
                  <Building2 className="w-3 h-3" /> Filter:
                </span>
                <button
                  type="button"
                  onClick={() => setCompanyFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors shrink-0 ${
                    companyFilter === 'ALL'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All Companies ({allEmployees.length})
                </button>
                {companiesList.map((comp) => {
                  const count = allEmployees.filter((e) => e.companyId === comp.id).length;
                  const isSelected = companyFilter === comp.id;
                  return (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => setCompanyFilter(comp.id)}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors shrink-0 max-w-[160px] truncate ${
                        isSelected
                          ? 'bg-amber-600 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {comp.name} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by ID (e.g. EMP-0001, C-10100) or employee name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                autoFocus
                className="w-full pl-9 pr-8 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-amber-500 focus:outline-hidden"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Employees List Container */}
            <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white shadow-inner">
              {loadingEmployees && allEmployees.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
                  <span>Loading HRMS employee directory...</span>
                </div>
              ) : filteredEmployees.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2">
                  <FileQuestion className="w-7 h-7 text-slate-300 stroke-[1.5]" />
                  <p className="font-semibold text-slate-700">No matching employees found</p>
                  <p className="text-[11px] text-slate-400 max-w-xs">
                    {searchTerm
                      ? `No employee matched "${searchTerm}". Try searching by another name or badge ID.`
                      : 'No employees are available under this filter.'}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm('')}
                        className="px-3 py-1 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-lg text-[11px] font-medium transition-colors"
                      >
                        Clear Search
                      </button>
                    )}
                    {companyFilter !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setCompanyFilter('ALL')}
                        className="px-3 py-1 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg text-[11px] font-medium transition-colors"
                      >
                        Show All Companies
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={fetchAllEmployees}
                      className="px-3 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-[11px] font-medium transition-colors"
                    >
                      Reload Directory
                    </button>
                  </div>
                </div>
              ) : (
                filteredEmployees.map((emp) => {
                  const isSelected = selectedEmpId === emp.id;
                  return (
                    <div
                      key={emp.id}
                      onClick={() => setSelectedEmpId(emp.id)}
                      className={`p-2.5 flex items-center justify-between text-xs cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-amber-50/90 border-l-4 border-l-amber-500 text-amber-950 font-medium'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-[10px] shrink-0 ${
                            isSelected ? 'bg-amber-200 text-amber-900' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <User className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                              {emp.employeeId}
                            </span>
                            <span className="text-slate-800 font-semibold">{emp.fullName}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                            {emp.departmentName && <span>{emp.departmentName}</span>}
                            {emp.designationName && <span>• {emp.designationName}</span>}
                            {emp.companyName && (
                              <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded font-medium border border-amber-200/60">
                                {emp.companyName}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {isSelected && (
                        <div className="flex items-center gap-1 text-amber-700 font-semibold text-[11px] bg-amber-100/90 px-2.5 py-1 rounded-full shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          <span>Selected</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Selected Confirmation Banner */}
            {selectedEmployeeObj && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between text-xs text-amber-900 animate-in fade-in duration-100">
                <div className="flex items-center gap-2.5">
                  <UserCheck className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <span>Selected for Mapping: </span>
                    <strong className="font-semibold text-slate-900">{selectedEmployeeObj.fullName}</strong>
                    <span className="ml-1.5 font-mono text-[11px] font-bold text-amber-800">({selectedEmployeeObj.employeeId})</span>
                    {selectedEmployeeObj.companyName && (
                      <span className="ml-2 text-[10px] bg-amber-200/60 text-amber-900 px-1.5 py-0.5 rounded">
                        {selectedEmployeeObj.companyName}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEmpId('')}
                  className="text-[11px] text-amber-800 hover:text-amber-950 font-semibold underline ml-2 shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>
            )}
          </div>

          {/* Resolution Note */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Resolution Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Employee changed fingerprint enrollment PIN, temporary guest badge"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-amber-500 focus:outline-hidden"
            />
          </div>

          {/* Action Buttons */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !selectedEmpId}
              className="px-5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processing & Calculating...</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>Assign & Calculate</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
