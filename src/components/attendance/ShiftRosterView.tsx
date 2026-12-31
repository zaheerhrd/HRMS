import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ShiftRosterRecord } from '../../types/attendance.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import {
  Calendar,
  Clock,
  Plus,
  Filter,
  Search,
  CheckCircle2,
  Users,
  RefreshCw,
  Building2,
  CalendarDays,
  AlertTriangle,
  FileSpreadsheet,
  Edit2,
  Trash2,
  Eye,
  Info,
  ArrowRight,
  ShieldCheck,
  Check,
  Moon,
  Sparkles,
  Download,
  Upload,
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export const ShiftRosterView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany, companies } = useCompany();

  // Primary Data
  const [rosters, setRosters] = useState<ShiftRosterRecord[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [shiftsList, setShiftsList] = useState<any[]>([]);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [locationsList, setLocationsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterShiftId, setFilterShiftId] = useState('ALL');
  const [filterDepartmentId, setFilterDepartmentId] = useState('ALL');
  const [filterLocationId, setFilterLocationId] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [dateFrom, setDateFrom] = useState<string>(
    new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0]
  );
  const [dateTo, setDateTo] = useState<string>(
    new Date(Date.now() + 180 * 86400000).toISOString().split('T')[0]
  );

  // Inspector Card State (Currently Applicable Shift for Employee on Date)
  const [inspectorEmpId, setInspectorEmpId] = useState('');
  const [inspectorDate, setInspectorDate] = useState(new Date().toISOString().split('T')[0]);
  const [inspectorResult, setInspectorResult] = useState<any | null>(null);
  const [loadingInspector, setLoadingInspector] = useState(false);

  // Modals
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ShiftRosterRecord | null>(null);

  // Assignment Form State (Create)
  const [assignMode, setAssignMode] = useState<'SINGLE' | 'MULTI'>('SINGLE');
  const [selectedSingleEmpId, setSelectedSingleEmpId] = useState('');
  const [selectedMultiEmpIds, setSelectedMultiEmpIds] = useState<string[]>([]);
  const [assignShiftId, setAssignShiftId] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(
    (() => {
      const d = new Date();
      d.setMonth(d.getMonth() + 6);
      return d.toISOString().split('T')[0];
    })()
  );
  const [isWeeklyOff, setIsWeeklyOff] = useState(false);
  const [weeklyOffType, setWeeklyOffType] = useState<'SHIFT_DEFAULT' | 'CUSTOM' | 'ALL_DAYS_OFF'>('SHIFT_DEFAULT');
  const [customWeeklyOffDays, setCustomWeeklyOffDays] = useState<string[]>(['Sunday']);
  const [status, setStatus] = useState<'APPROVED' | 'DRAFT'>('APPROVED');
  const [remarks, setRemarks] = useState('');
  const [empModalSearch, setEmpModalSearch] = useState('');
  const [empModalDeptFilter, setEmpModalDeptFilter] = useState('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictDetails, setConflictDetails] = useState<any[]>([]);

  // Edit Form State
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editShiftId, setEditShiftId] = useState('');
  const [editIsWeeklyOff, setEditIsWeeklyOff] = useState(false);
  const [editWeeklyOffType, setEditWeeklyOffType] = useState<'SHIFT_DEFAULT' | 'CUSTOM' | 'ALL_DAYS_OFF'>('SHIFT_DEFAULT');
  const [editCustomWeeklyOffDays, setEditCustomWeeklyOffDays] = useState<string[]>(['Sunday']);
  const [editStatus, setEditStatus] = useState<string>('APPROVED');
  const [editRemarks, setEditRemarks] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Upload Roster Spreadsheet State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadParsedRows, setUploadParsedRows] = useState<any[]>([]);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [uploadCompanyId, setUploadCompanyId] = useState<string>('ALL');

  const handleDownloadSampleRoster = () => {
    const today = formatDate(new Date());
    const nextMonth = (() => {
      const d = new Date();
      d.setMonth(d.getMonth() + 1);
      return formatDate(d);
    })();

    const sampleData = [
      {
        'Employee ID': employeesList[0]?.employeeId || 'EMP-0001',
        'Shift': shiftsList[0]?.shiftName || shiftsList[0]?.shiftCode || 'Plant Night Shift',
        'Start Date': today,
        'End Date': nextMonth,
        'Weekly Off': 'Sunday',
        'Remarks': 'Standard Roster Rotation',
      },
      {
        'Employee ID': employeesList[1]?.employeeId || 'EMP-0002',
        'Shift': shiftsList[1]?.shiftName || shiftsList[0]?.shiftName || 'General Corporate Shift',
        'Start Date': today,
        'End Date': nextMonth,
        'Weekly Off': 'Sunday, Saturday',
        'Remarks': 'Office Staff Schedule',
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ShiftRoster');
    XLSX.writeFile(wb, 'shift_roster_template.xlsx');
  };

  const handleRosterFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadFile(file);
    setUploadStatusMsg(null);
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const buffer = event.target?.result as ArrayBuffer;
        const isCsv = file.name.toLowerCase().endsWith('.csv');
        const workbook = await XLSX.readWorkbook(buffer, { type: 'array', isCsv });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rawJson: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false, dateNF: 'dd-mm-yyyy' });
        setUploadParsedRows(rawJson);
      } catch (err: any) {
        setUploadStatusMsg({ type: 'error', text: 'Failed to read file: ' + err.message });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleExecuteRosterUpload = async () => {
    if (!uploadFile || uploadParsedRows.length === 0 || !selectedCompany) return;
    try {
      setUploadLoading(true);
      setUploadStatusMsg(null);

      // 1. Column mappings
      const firstRow = uploadParsedRows[0] || {};
      const headers = Object.keys(firstRow);
      const colMappings = headers.map((h) => {
        const clean = h.toLowerCase().trim();
        let field = '';
        if (clean.includes('emp') || clean.includes('staff')) field = 'employee_id';
        else if (clean.includes('shift')) field = 'shift';
        else if (clean.includes('start') || clean.includes('from')) field = 'start_date';
        else if (clean.includes('end') || clean.includes('to')) field = 'end_date';
        else if (clean === 'date' || clean === 'roster_date') field = 'start_date';
        else if (clean.includes('off') || clean.includes('rest') || clean.includes('weekly')) field = 'weekly_off';
        else if (clean.includes('remark') || clean.includes('note') || clean.includes('comment')) field = 'remarks';
        return {
          uploadedColumn: h,
          hrmsField: field,
          matched: Boolean(field),
          confidence: 'EXACT',
        };
      });

      // 2. Validate
      const valRes = await authFetch('/api/bulk-import/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          importType: 'SHIFT_ROSTERS',
          importMode: 'UPSERT',
          companyId: uploadCompanyId === 'ALL' ? null : uploadCompanyId,
          columnMappings: colMappings,
          rawRows: uploadParsedRows,
          fileName: uploadFile.name,
          fileSize: uploadFile.size,
        }),
      });

      if (!valRes.ok) {
        const err = await valRes.json();
        throw new Error(err.error || 'Validation failed');
      }

      const valData = await valRes.json();
      if (valData.summary.errorRows > 0 && valData.summary.validRows === 0) {
        const firstErr = valData.rows.find((r: any) => r.errors?.length > 0)?.errors[0];
        throw new Error(firstErr?.message || 'File has errors that prevent import.');
      }

      // 3. Execute
      const execRes = await authFetch('/api/bulk-import/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          importType: 'SHIFT_ROSTERS',
          importMode: 'UPSERT',
          companyId: uploadCompanyId === 'ALL' ? null : uploadCompanyId,
          fileName: uploadFile.name,
          fileSize: uploadFile.size,
          templateVersion: valData.templateVersion,
          columnMappings: colMappings,
          validRows: valData.rows,
        }),
      });

      if (!execRes.ok) {
        const execErr = await execRes.json();
        throw new Error(execErr.error || 'Execution failed');
      }

      const execResult = await execRes.json();
      setUploadStatusMsg({
        type: 'success',
        text: `Successfully imported and synchronized ${execResult.importedRows || uploadParsedRows.length} shift roster assignment(s). Employee shifts and daily attendance records (including weekly off days) are updated!`,
      });

      // Refresh rosters and inspector
      await fetchRosters();
      if (inspectorEmpId) {
        await fetchApplicableShift();
      }
    } catch (err: any) {
      setUploadStatusMsg({ type: 'error', text: err.message || 'Import failed' });
    } finally {
      setUploadLoading(false);
    }
  };

  // Fetch reference masters
  const fetchMasters = async () => {
    if (!selectedCompany) return;
    try {
      const [empRes, shiftRes, deptRes, locRes] = await Promise.all([
        authFetch(`/api/employees?companyId=${selectedCompany.id}&activeOnly=true`),
        authFetch(`/api/shifts?companyId=${selectedCompany.id}`),
        authFetch(`/api/departments?companyId=${selectedCompany.id}`),
        authFetch(`/api/locations?companyId=${selectedCompany.id}`),
      ]);

      if (empRes.ok) {
        const data = await empRes.json();
        const emps = (Array.isArray(data) ? data : data.employees || []).filter(
          (e: any) => !isEmployeeProfileLocked(e)
        );
        setEmployeesList(emps);
        setSelectedSingleEmpId((prev) =>
          prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
        );
        setInspectorEmpId((prev) => {
          const next = prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || '';
          if (next !== prev) setInspectorResult(null);
          return next;
        });
      }
      if (shiftRes.ok) {
        const sh = await shiftRes.json();
        const arr = Array.isArray(sh) ? sh : [];
        setShiftsList(arr);
        setAssignShiftId((prev) =>
          prev && arr.some((s: any) => s.id === prev) ? prev : arr[0]?.id || ''
        );
      }
      if (deptRes.ok) {
        const d = await deptRes.json();
        setDepartmentsList(Array.isArray(d) ? d : []);
      }
      if (locRes.ok) {
        const l = await locRes.json();
        setLocationsList(Array.isArray(l) ? l : []);
      }
    } catch (err) {
      console.error('Error fetching masters:', err);
    }
  };

  const fetchRosters = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      let query = `/api/attendance/rosters?companyId=${selectedCompany.id}`;
      if (dateFrom && dateTo) query += `&dateFrom=${dateFrom}&dateTo=${dateTo}`;
      if (filterShiftId !== 'ALL') query += `&shiftId=${filterShiftId}`;
      if (filterDepartmentId !== 'ALL') query += `&departmentId=${filterDepartmentId}`;
      if (filterLocationId !== 'ALL') query += `&locationId=${filterLocationId}`;
      if (filterStatus !== 'ALL') query += `&status=${filterStatus}`;

      const res = await authFetch(query);
      if (res.ok) {
        const data = await res.json();
        setRosters(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching rosters:', err);
    } finally {
      setLoading(false);
    }
  };

  // Inspect currently applicable shift
  const fetchApplicableShift = async () => {
    if (!inspectorEmpId || !inspectorDate) return;
    try {
      setLoadingInspector(true);
      const res = await authFetch(
        `/api/attendance/rosters/current?employeeId=${inspectorEmpId}&date=${inspectorDate}`
      );
      if (res.ok) {
        const data = await res.json();
        setInspectorResult(data);
      } else {
        setInspectorResult(null);
      }
    } catch (err) {
      console.error('Error checking current roster:', err);
    } finally {
      setLoadingInspector(false);
    }
  };

  useEffect(() => {
    fetchMasters();
  }, [selectedCompany]);

  useEffect(() => {
    fetchRosters();
  }, [selectedCompany, dateFrom, dateTo, filterShiftId, filterDepartmentId, filterLocationId, filterStatus]);

  useEffect(() => {
    if (inspectorEmpId && inspectorDate) {
      fetchApplicableShift();
    }
  }, [inspectorEmpId, inspectorDate]);

  // Handle Create Shift Roster Assignment
  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setConflictDetails([]);

    if (!selectedCompany) return;
    if (startDate > endDate) {
      setFormError(`End Date (${endDate}) cannot precede Start Date (${startDate}).`);
      return;
    }

    const targetEmpIds = assignMode === 'SINGLE'
      ? (selectedSingleEmpId ? [selectedSingleEmpId] : [])
      : selectedMultiEmpIds;

    if (targetEmpIds.length === 0) {
      setFormError('Please select at least one employee for shift assignment.');
      return;
    }

    if (!isWeeklyOff && !assignShiftId) {
      setFormError('Please select a valid Shift schedule.');
      return;
    }

    let weeklyOffDaysParam: string[] | undefined = undefined;
    if (weeklyOffType === 'CUSTOM') {
      weeklyOffDaysParam = customWeeklyOffDays;
    }

    try {
      setSubmitting(true);
      const res = await authFetch('/api/attendance/rosters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          employeeIds: targetEmpIds,
          startDate,
          endDate,
          shiftId: isWeeklyOff ? null : assignShiftId,
          isWeeklyOff: isWeeklyOff || weeklyOffType === 'ALL_DAYS_OFF',
          weeklyOffDays: weeklyOffDaysParam,
          remarks: remarks.trim() || undefined,
          status,
        }),
      });

      if (res.ok) {
        setIsAssignModalOpen(false);
        setSelectedMultiEmpIds([]);
        setRemarks('');
        await fetchRosters();
        if (inspectorEmpId) fetchApplicableShift();
      } else {
        const err = await res.json();
        setFormError(err.message || err.error || 'Failed to assign shift roster');
        if (err.conflicts) {
          setConflictDetails(err.conflicts);
        }
      }
    } catch (err: any) {
      setFormError(err.message || 'An unexpected network error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  // Open Edit Modal
  const openEditModal = (r: ShiftRosterRecord) => {
    setEditingRecord(r);
    setEditStartDate(r.startDate || r.rosterDate || '');
    setEditEndDate(r.endDate || r.startDate || r.rosterDate || '');
    setEditShiftId(r.shiftId || (shiftsList[0]?.id || ''));
    setEditIsWeeklyOff(Boolean(r.isWeeklyOff));
    if (r.weeklyOffDays) {
      try {
        const parsed = JSON.parse(r.weeklyOffDays);
        if (Array.isArray(parsed)) {
          setEditCustomWeeklyOffDays(parsed);
          setEditWeeklyOffType('CUSTOM');
        } else {
          setEditWeeklyOffType('SHIFT_DEFAULT');
        }
      } catch {
        setEditWeeklyOffType('SHIFT_DEFAULT');
      }
    } else {
      setEditWeeklyOffType(r.isWeeklyOff ? 'ALL_DAYS_OFF' : 'SHIFT_DEFAULT');
    }
    setEditStatus(r.status || 'APPROVED');
    setEditRemarks(r.remarks || '');
    setEditError(null);
    setIsEditModalOpen(true);
  };

  // Handle Edit Submit
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    setEditError(null);

    if (editStartDate > editEndDate) {
      setEditError(`End Date (${editEndDate}) cannot precede Start Date (${editStartDate}).`);
      return;
    }

    let weeklyOffDaysParam: string[] | undefined = undefined;
    if (editWeeklyOffType === 'CUSTOM') {
      weeklyOffDaysParam = editCustomWeeklyOffDays;
    }

    try {
      setEditSubmitting(true);
      const res = await authFetch(`/api/attendance/rosters/${editingRecord.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate: editStartDate,
          endDate: editEndDate,
          shiftId: editIsWeeklyOff ? null : editShiftId,
          isWeeklyOff: editIsWeeklyOff || editWeeklyOffType === 'ALL_DAYS_OFF',
          weeklyOffDays: weeklyOffDaysParam,
          remarks: editRemarks.trim() || undefined,
          status: editStatus,
        }),
      });

      if (res.ok) {
        setIsEditModalOpen(false);
        setEditingRecord(null);
        await fetchRosters();
        if (inspectorEmpId) fetchApplicableShift();
      } else {
        const err = await res.json();
        setEditError(err.message || err.error || 'Failed to update shift roster');
      }
    } catch (err: any) {
      setEditError(err.message || 'An unexpected error occurred');
    } finally {
      setEditSubmitting(false);
    }
  };

  // Handle Cancel Roster
  const handleCancelRoster = async (id: string, empName?: string) => {
    if (!window.confirm(`Are you sure you want to cancel this shift roster assignment for ${empName || 'this employee'}?`)) {
      return;
    }
    try {
      const res = await authFetch(`/api/attendance/rosters/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchRosters();
        if (inspectorEmpId) fetchApplicableShift();
      }
    } catch (err) {
      console.error('Error cancelling roster:', err);
    }
  };

  // Quick Stats
  const todayStr = new Date().toISOString().split('T')[0];
  const activeNowCount = rosters.filter(
    (r) => r.startDate <= todayStr && r.endDate >= todayStr && r.status === 'APPROVED'
  ).length;
  const upcomingCount = rosters.filter(
    (r) => r.startDate > todayStr && r.status === 'APPROVED'
  ).length;

  const filteredRosters = rosters.filter((r) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      !searchTerm ||
      r.employeeName?.toLowerCase().includes(term) ||
      r.employeeCode?.toLowerCase().includes(term) ||
      r.shiftName?.toLowerCase().includes(term) ||
      r.departmentName?.toLowerCase().includes(term);
    return matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner & KPI Cards */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
                <CalendarDays className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                  Shift Roster & Schedules
                </h2>
                <p className="text-xs text-slate-500">
                  Assign employees to shifts across specified start and end date ranges with weekly off rules and conflict prevention.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setIsUploadModalOpen(true);
                setUploadStatusMsg(null);
                setUploadParsedRows([]);
                setUploadFile(null);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl border border-slate-300 shadow-2xs transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4 text-indigo-600" />
              <span>Upload Roster (Excel / CSV)</span>
            </button>
            <button
              onClick={() => {
                setFormError(null);
                setConflictDetails([]);
                setSelectedSingleEmpId((prev) =>
                  prev && employeesList.some((e) => e.id === prev)
                    ? prev
                    : employeesList[0]?.id || ''
                );
                setIsAssignModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Assign Shift Roster</span>
            </button>
          </div>
        </div>

        {/* 3 Metric Summary Boxes */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200/70 rounded-xl">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
              Total Roster Records
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-bold text-slate-900 font-mono">{rosters.length}</span>
              <span className="text-xs text-slate-500">active date spans</span>
            </div>
          </div>

          <div className="p-3.5 bg-emerald-50/60 border border-emerald-200/70 rounded-xl">
            <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider block">
              Currently Effective (Today)
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-bold text-emerald-700 font-mono">{activeNowCount}</span>
              <span className="text-xs text-emerald-600">employees covering {todayStr}</span>
            </div>
          </div>

          <div className="p-3.5 bg-indigo-50/60 border border-indigo-200/70 rounded-xl">
            <span className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider block">
              Upcoming Scheduled Shifts
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-bold text-indigo-700 font-mono">{upcomingCount}</span>
              <span className="text-xs text-indigo-600">future assignments planned</span>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Applicable Shift Inspector */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-5 text-white shadow-md">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="max-w-md">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-bold uppercase tracking-wider border border-indigo-400/20 mb-2">
              <Sparkles className="w-3 h-3" />
              Live Shift & Schedule Inspector
            </div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              Check Applicable Shift for Employee & Date
            </h3>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              Verify how the Attendance Processing Engine determines the exact working shift, timings, and weekly rest attribution on any specific date.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 bg-white/10 backdrop-blur-md p-2.5 rounded-xl border border-white/10 w-full lg:w-auto">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                Employee
              </label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={inspectorEmpId}
                onChange={(val) => setInspectorEmpId(val)}
                placeholder="Search ID or name..."
                size="sm"
                theme="dark"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                Date to Inspect
              </label>
              <input
                type="date"
                value={inspectorDate}
                onChange={(e) => setInspectorDate(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-800 text-white border border-slate-700 rounded-lg text-xs font-mono font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-400"
              />
            </div>

            <div className="self-end pt-1">
              <button
                onClick={fetchApplicableShift}
                disabled={loadingInspector}
                className="px-3 py-1.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg text-xs font-semibold transition cursor-pointer"
              >
                {loadingInspector ? 'Checking...' : 'Inspect'}
              </button>
            </div>
          </div>
        </div>

        {/* Inspector Output Results */}
        {inspectorResult && (
          <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="bg-white/5 rounded-xl p-3 border border-white/10">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                Applicable Shift
              </span>
              <div className="text-sm font-bold text-white mt-1 flex items-center gap-2">
                <span>{inspectorResult.shiftName}</span>
                {inspectorResult.isOvernight && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-500/30 text-purple-200 border border-purple-400/30">
                    Overnight
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-300 font-mono mt-0.5 block">
                {inspectorResult.startTime} → {inspectorResult.endTime}
              </span>
            </div>

            <div className="bg-white/5 rounded-xl p-3 border border-white/10">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                Source of Assignment
              </span>
              <div className="text-xs font-semibold text-emerald-300 mt-1 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{inspectorResult.sourceDescription}</span>
              </div>
              {inspectorResult.startDate && (
                <span className="text-[10px] text-slate-400 font-mono mt-1 block">
                  Span: {formatDate(inspectorResult.startDate)} to {formatDate(inspectorResult.endDate)}
                </span>
              )}
            </div>

            <div className="bg-white/5 rounded-xl p-3 border border-white/10">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                Day Classification
              </span>
              <div className="mt-1">
                {inspectorResult.isWeeklyOff ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                    REST DAY / WEEKLY OFF
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                    REGULAR WORKING SHIFT
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-300 mt-1 block leading-tight">
                {inspectorResult.weeklyOffExplanation}
              </span>
            </div>

            <div className="bg-white/5 rounded-xl p-3 border border-white/10 flex flex-col justify-between">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                Attribution & Rules
              </span>
              <div className="text-[11px] text-slate-300 leading-tight">
                Consecutive assignments maintain continuous shift integrity without payroll disruption.
              </div>
              <span className="text-[10px] text-indigo-300 font-mono">
                Employee: {inspectorResult.employeeCode}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Filter and Query Section */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search employee, shift, department..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          {/* Shift Filter */}
          <div>
            <select
              value={filterShiftId}
              onChange={(e) => setFilterShiftId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
            >
              <option value="ALL">All Shifts</option>
              {shiftsList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shiftName} ({s.startTime} → {s.endTime})
                </option>
              ))}
            </select>
          </div>

          {/* Department Filter */}
          <div>
            <select
              value={filterDepartmentId}
              onChange={(e) => setFilterDepartmentId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
            >
              <option value="ALL">All Departments</option>
              {departmentsList.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>
          </div>

          {/* Date Window */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-700">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent focus:outline-none w-28 text-[11px]"
              title="Filter Start Date"
            />
            <span className="text-slate-400">→</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent focus:outline-none w-28 text-[11px]"
              title="Filter End Date"
            />
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
            >
              <option value="ALL">Status: All (Active & Draft)</option>
              <option value="APPROVED">Approved Only</option>
              <option value="DRAFT">Draft Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* Shift Roster Records Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-3">Assigned Shift</th>
                <th className="py-3 px-3 font-semibold">Start Date</th>
                <th className="py-3 px-3 font-semibold">End Date</th>
                <th className="py-3 px-3">Weekly Off Config</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Remarks</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                      <span>Loading shift rosters...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredRosters.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <CalendarDays className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <span className="font-semibold text-slate-700 block">No shift roster assignments found</span>
                    <span className="text-xs text-slate-400 mt-0.5 block">
                      Assign shifts with Start Date and End Date using the button above or via Bulk Data Import.
                    </span>
                  </td>
                </tr>
              ) : (
                filteredRosters.map((r) => {
                  const isCurrentNow = r.startDate <= todayStr && r.endDate >= todayStr;
                  const isUpcoming = r.startDate > todayStr;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Employee */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{r.employeeName}</div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700 font-semibold">
                            {r.employeeCode}
                          </span>
                          {r.departmentName && <span>• {r.departmentName}</span>}
                        </div>
                      </td>

                      {/* Shift */}
                      <td className="py-3.5 px-3">
                        {r.isWeeklyOff ? (
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            Rest Period / Off
                          </div>
                        ) : (
                          <div>
                            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                              <span>{r.shiftName || r.shiftCode || 'Shift'}</span>
                              {r.isOvernight && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-700">
                                  Night
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                              {r.startTime || '09:00'} → {r.endTime || '18:00'}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Start Date */}
                      <td className="py-3.5 px-3 font-mono font-bold text-slate-900">
                        {formatDate(r.startDate)}
                      </td>

                      {/* End Date */}
                      <td className="py-3.5 px-3 font-mono font-bold text-slate-900">
                        {formatDate(r.endDate)}
                      </td>

                      {/* Weekly Off Config */}
                      <td className="py-3.5 px-3">
                        {r.weeklyOffDays ? (
                          <span className="text-slate-700 font-medium">
                            {(() => {
                              try {
                                const arr = JSON.parse(r.weeklyOffDays);
                                return Array.isArray(arr) ? arr.join(', ') : r.weeklyOffDays;
                              } catch {
                                return r.weeklyOffDays;
                              }
                            })()}
                          </span>
                        ) : r.isWeeklyOff ? (
                          <span className="text-slate-500 italic">Continuous Off</span>
                        ) : (
                          <span className="text-slate-400 italic">Shift Default</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              r.status === 'APPROVED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {formatStatusLabel(r.status || 'APPROVED')}
                          </span>
                          {isCurrentNow && (
                            <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50/80 px-1.5 py-0.2 rounded">
                              Active Now
                            </span>
                          )}
                          {isUpcoming && (
                            <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50/80 px-1.5 py-0.2 rounded">
                              Upcoming
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Remarks */}
                      <td className="py-3.5 px-3 text-slate-500 text-[11px] max-w-[180px] truncate">
                        {r.remarks || '—'}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setInspectorEmpId(r.employeeId);
                              setInspectorDate(r.startDate);
                            }}
                            title="Inspect in Live Viewer"
                            className="p-1 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => openEditModal(r)}
                            title="Edit Assignment"
                            className="p-1 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleCancelRoster(r.id, r.employeeName)}
                            title="Cancel Assignment"
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Create Shift Roster Assignment */}
      {isAssignModalOpen && (
        <Modal
          isOpen={isAssignModalOpen}
          onClose={() => setIsAssignModalOpen(false)}
          title="Assign Shift Roster (Start Date to End Date)"
          maxWidth="lg"
        >
          <form onSubmit={handleAssignSubmit} className="space-y-4 text-xs text-slate-700">
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl space-y-1">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{formError}</span>
                </div>
                {conflictDetails.length > 0 && (
                  <ul className="list-disc pl-5 text-[11px] space-y-0.5 pt-1 text-rose-800">
                    {conflictDetails.map((c, i) => (
                      <li key={i}>
                        <span className="font-semibold">{c.employeeName || c.employeeCode}:</span> {c.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Assignment Target: Single vs Multi Employee */}
            <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setAssignMode('SINGLE')}
                className={`flex-1 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer ${
                  assignMode === 'SINGLE'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Single Employee
              </button>
              <button
                type="button"
                onClick={() => setAssignMode('MULTI')}
                className={`flex-1 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer ${
                  assignMode === 'MULTI'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Multi-Employee Batch ({selectedMultiEmpIds.length} selected)
              </button>
            </div>

            {/* Employee Selection */}
            {assignMode === 'SINGLE' ? (
              <div>
                <label className="block font-semibold mb-1 text-slate-800">
                  Select Employee <span className="text-rose-500">*</span>
                </label>
                <EmployeeSearchSelect
                  employees={employeesList}
                  value={selectedSingleEmpId}
                  onChange={(val) => setSelectedSingleEmpId(val)}
                  placeholder="Search employee by ID or name..."
                  includeDepartment
                  required
                />
              </div>
            ) : (
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="font-semibold text-slate-800">
                    Select Target Employees ({selectedMultiEmpIds.length} of {employeesList.length})
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedMultiEmpIds.length === employeesList.length) {
                        setSelectedMultiEmpIds([]);
                      } else {
                        setSelectedMultiEmpIds(employeesList.map((e) => e.id));
                      }
                    }}
                    className="text-[11px] text-indigo-600 font-semibold hover:underline cursor-pointer"
                  >
                    {selectedMultiEmpIds.length === employeesList.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  {employeesList.map((emp) => {
                    const isChecked = selectedMultiEmpIds.includes(emp.id);
                    return (
                      <label
                        key={emp.id}
                        className={`flex items-center justify-between p-1.5 rounded-lg text-xs cursor-pointer ${
                          isChecked ? 'bg-indigo-50 border border-indigo-200' : 'hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedMultiEmpIds([...selectedMultiEmpIds, emp.id]);
                              } else {
                                setSelectedMultiEmpIds(selectedMultiEmpIds.filter((id) => id !== emp.id));
                              }
                            }}
                            className="w-3.5 h-3.5 text-indigo-600 rounded"
                          />
                          <span className="font-semibold text-slate-800">{emp.fullName}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">{emp.employeeId}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Shift Schedule Selection */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-900 block">Rest Period / Non-Working Window</span>
                  <span className="text-[11px] text-slate-500">
                    Mark entire date range as non-working rest days / weekly offs
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={isWeeklyOff}
                  onChange={(e) => setIsWeeklyOff(e.target.checked)}
                  className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
                />
              </div>

              {!isWeeklyOff && (
                <div>
                  <label className="block font-semibold mb-1 text-slate-800">
                    Assigned Shift <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={assignShiftId}
                    onChange={(e) => setAssignShiftId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                    required={!isWeeklyOff}
                  >
                    {shiftsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shiftName} ({s.startTime} → {s.endTime}) {s.isOvernight ? '🌙 Overnight' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Date Range: Start Date & End Date */}
            <div className="grid grid-cols-2 gap-3 p-3 bg-indigo-50/50 rounded-xl border border-indigo-100">
              <div>
                <label className="block font-bold text-indigo-950 mb-1">
                  Start Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono font-semibold"
                  required
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">First date assigned to shift</span>
              </div>

              <div>
                <label className="block font-bold text-indigo-950 mb-1">
                  End Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono font-semibold"
                  required
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">Last date assigned, inclusive</span>
              </div>
            </div>

            {/* Weekly Off Configuration */}
            {!isWeeklyOff && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <label className="block font-bold text-slate-800">Weekly Off Rule</label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="weeklyOffType"
                      checked={weeklyOffType === 'SHIFT_DEFAULT'}
                      onChange={() => setWeeklyOffType('SHIFT_DEFAULT')}
                      className="text-indigo-600"
                    />
                    <span>Use Shift Master Default</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="weeklyOffType"
                      checked={weeklyOffType === 'CUSTOM'}
                      onChange={() => setWeeklyOffType('CUSTOM')}
                      className="text-indigo-600"
                    />
                    <span>Custom Rest Days</span>
                  </label>
                </div>

                {weeklyOffType === 'CUSTOM' && (
                  <div className="pt-2">
                    <span className="text-[11px] text-slate-500 block mb-1.5">
                      Select rest days for this roster assignment:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAYS.map((day) => {
                        const isDayChecked = customWeeklyOffDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => {
                              if (isDayChecked) {
                                setCustomWeeklyOffDays(customWeeklyOffDays.filter((d) => d !== day));
                              } else {
                                setCustomWeeklyOffDays([...customWeeklyOffDays, day]);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                              isDayChecked
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {day.slice(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Remarks and Status */}
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Remarks / Reason</label>
                <input
                  type="text"
                  placeholder="e.g. Q3-Q4 Standard Operation Rotation"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 font-semibold"
                >
                  <option value="APPROVED">Approved</option>
                  <option value="DRAFT">Draft</option>
                </select>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Assigning...' : 'Confirm & Save Assignment'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal: Edit Existing Shift Roster Assignment */}
      {isEditModalOpen && editingRecord && (
        <Modal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          title={`Edit Shift Roster — ${editingRecord.employeeName || editingRecord.employeeCode}`}
          maxWidth="md"
        >
          <form onSubmit={handleEditSubmit} className="space-y-4 text-xs text-slate-700">
            {editError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-medium">
                {editError}
              </div>
            )}

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div className="font-bold text-slate-900">{editingRecord.employeeName}</div>
              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                {editingRecord.employeeCode} • {editingRecord.departmentName || 'General'}
              </div>
            </div>

            {/* Date Range: Start Date & End Date */}
            <div className="grid grid-cols-2 gap-3 p-3 bg-indigo-50/50 rounded-xl border border-indigo-100">
              <div>
                <label className="block font-bold text-indigo-950 mb-1">
                  Start Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={editStartDate}
                  onChange={(e) => setEditStartDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-indigo-950 mb-1">
                  End Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={editEndDate}
                  onChange={(e) => setEditEndDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono font-semibold"
                  required
                />
              </div>
            </div>

            {/* Shift */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-900 block">Rest Period / Non-Working Window</span>
                  <span className="text-[11px] text-slate-500">Designate as off days</span>
                </div>
                <input
                  type="checkbox"
                  checked={editIsWeeklyOff}
                  onChange={(e) => setEditIsWeeklyOff(e.target.checked)}
                  className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
                />
              </div>

              {!editIsWeeklyOff && (
                <div>
                  <label className="block font-semibold mb-1 text-slate-800">Assigned Shift</label>
                  <select
                    value={editShiftId}
                    onChange={(e) => setEditShiftId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                  >
                    {shiftsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shiftName} ({s.startTime} → {s.endTime})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Weekly Off Config */}
            {!editIsWeeklyOff && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <label className="block font-bold text-slate-800">Weekly Off Rule</label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="editWeeklyOffType"
                      checked={editWeeklyOffType === 'SHIFT_DEFAULT'}
                      onChange={() => setEditWeeklyOffType('SHIFT_DEFAULT')}
                      className="text-indigo-600"
                    />
                    <span>Shift Default</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="editWeeklyOffType"
                      checked={editWeeklyOffType === 'CUSTOM'}
                      onChange={() => setEditWeeklyOffType('CUSTOM')}
                      className="text-indigo-600"
                    />
                    <span>Custom Rest Days</span>
                  </label>
                </div>

                {editWeeklyOffType === 'CUSTOM' && (
                  <div className="pt-2 flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((day) => {
                      const isDayChecked = editCustomWeeklyOffDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => {
                            if (isDayChecked) {
                              setEditCustomWeeklyOffDays(editCustomWeeklyOffDays.filter((d) => d !== day));
                            } else {
                              setEditCustomWeeklyOffDays([...editCustomWeeklyOffDays, day]);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                            isDayChecked
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {day.slice(0, 3)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Remarks</label>
                <input
                  type="text"
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 font-semibold"
                >
                  <option value="APPROVED">Approved</option>
                  <option value="DRAFT">Draft</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSubmitting}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {editSubmitting ? 'Saving...' : 'Update Assignment'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Upload Roster Spreadsheet Modal */}
      {isUploadModalOpen && (
        <Modal
          isOpen={isUploadModalOpen}
          onClose={() => !uploadLoading && setIsUploadModalOpen(false)}
          title="Upload Employee Shift Roster"
          maxWidth="2xl"
        >
          <div className="space-y-4 text-xs text-slate-700">
            <div className="p-3.5 bg-indigo-50/70 border border-indigo-200/80 rounded-xl flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="font-bold text-indigo-950 block">Bulk Ingestion & Attendance Sync</span>
                <p className="text-[11px] text-indigo-800 leading-relaxed">
                  Upload an Excel (.xlsx) or CSV file containing employee shift assignments and weekly off days.
                  Existing assignments will be seamlessly updated (UPSERT) and daily attendance records (including Rest Days/Off Days) will be automatically synchronized.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSampleRoster}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-300 rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sample Template</span>
              </button>
            </div>

            {uploadStatusMsg && (
              <div
                className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                  uploadStatusMsg.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                {uploadStatusMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 font-medium leading-relaxed">{uploadStatusMsg.text}</div>
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1 text-slate-800">Target Legal Entity Scope</label>
              <select
                value={uploadCompanyId}
                onChange={(e) => setUploadCompanyId(e.target.value)}
                className="w-full text-xs font-semibold bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 shadow-2xs focus:ring-2 focus:ring-indigo-500 cursor-pointer mb-2"
              >
                <option value="ALL">🌐 Auto-Detect / All Legal Entities (from employee ID)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    🏢 {c.companyName} ({c.companyCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1.5 text-slate-800">Select File (.xlsx or .csv)</label>
              <div className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-xl p-5 text-center bg-slate-50/50 hover:bg-slate-50 transition-colors">
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleRosterFileSelect}
                  className="hidden"
                  id="roster-file-upload"
                />
                <label
                  htmlFor="roster-file-upload"
                  className="cursor-pointer flex flex-col items-center justify-center space-y-2"
                >
                  <div className="p-3 bg-white text-indigo-600 rounded-full border border-slate-200 shadow-2xs">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="font-bold text-slate-800 block text-xs">
                      {uploadFile ? uploadFile.name : 'Click to select spreadsheet'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {uploadFile ? `${(uploadFile.size / 1024).toFixed(1)} KB` : 'Supports Excel (.xlsx) and CSV'}
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Parsed Rows Preview */}
            {uploadParsedRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-slate-800">
                    Preview Parsed Rows ({uploadParsedRows.length} rows)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Mode: <strong className="text-indigo-600">UPSERT</strong> (Updates existing + creates new)
                  </span>
                </div>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-2xs">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0 font-semibold">
                      <tr>
                        <th className="p-2">#</th>
                        <th className="p-2">Employee ID</th>
                        <th className="p-2">Shift</th>
                        <th className="p-2">Start Date</th>
                        <th className="p-2">End Date</th>
                        <th className="p-2">Weekly Off</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {uploadParsedRows.slice(0, 10).map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="p-2 text-slate-400 font-mono">{idx + 1}</td>
                          <td className="p-2 font-mono font-bold text-slate-800">
                            {row['Employee ID'] || row['employee_id'] || row['Employee'] || row['emp_id'] || '—'}
                          </td>
                          <td className="p-2 text-slate-700 font-medium">
                            {row['Shift'] || row['shift'] || row['Shift Name'] || '—'}
                          </td>
                          <td className="p-2 font-mono text-slate-600">
                            {row['Start Date'] || row['start_date'] || row['Date'] || '—'}
                          </td>
                          <td className="p-2 font-mono text-slate-600">
                            {row['End Date'] || row['end_date'] || row['Start Date'] || row['start_date'] || '—'}
                          </td>
                          <td className="p-2 text-slate-600">
                            {row['Weekly Off'] || row['weekly_off'] || 'Shift Default'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {uploadParsedRows.length > 10 && (
                    <div className="p-2 bg-slate-50 text-center text-[10px] text-slate-500 border-t border-slate-100 font-medium">
                      + {uploadParsedRows.length - 10} more row(s)
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                disabled={uploadLoading}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleExecuteRosterUpload}
                disabled={uploadLoading || !uploadFile || uploadParsedRows.length === 0}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs disabled:opacity-50 flex items-center gap-2 cursor-pointer"
              >
                {uploadLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Synchronizing Shifts & Off Days...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Import & Synchronize ({uploadParsedRows.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
