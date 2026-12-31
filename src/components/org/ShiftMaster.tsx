import React, { useState, useEffect } from 'react';
import { Shift, Location } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import {
  Moon,
  Sun,
  Check,
  Calendar,
  AlertTriangle,
  Clock,
  Sparkles,
  Award,
  Shield,
  SlidersHorizontal,
  Users,
  Search,
  Square,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { SharedStandardsBanner } from './SharedStandardsBanner.tsx';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export const ShiftMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [shifts, setShifts] = useState<Shift[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<Shift | null>(null);
  const [modalTab, setModalTab] = useState<'SCHEDULE' | 'OFF_DAYS' | 'DUTY_RULES' | 'PUNCTUALITY' | 'ASSIGN'>('SCHEDULE');
  const [empSearch, setEmpSearch] = useState('');
  const [empDeptFilter, setEmpDeptFilter] = useState('ALL');

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    shift: Shift | null;
    targetStatus: 'ACTIVE' | 'INACTIVE';
  }>({ isOpen: false, shift: null, targetStatus: 'INACTIVE' });

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    locationId: '',
    shiftCode: '',
    shiftName: '',
    startTime: '09:00',
    endTime: '18:00',
    breakMinutes: 60,
    workingMinutes: 480,
    graceMinutes: 15,
    isOvernight: false,
    weeklyOffDays: ['Sunday'] as string[],
    isVariableWeeklyOff: false,
    saturdayPattern: 'NONE' as 'ALL' | '2ND_4TH' | '1ST_3RD_5TH' | 'ALTERNATE' | 'NONE',
    halfDayEnabled: false,
    halfDayWeekday: 'Saturday',
    halfDayWorkingHours: 4.0,
    halfDayStartTime: '09:00',
    halfDayEndTime: '13:00',
    offDayDutyBenefit: 'DOUBLE_OT' as 'DOUBLE_OT' | 'ONE_HALF_OT' | 'C_OFF' | 'OT_AND_C_OFF',
    minHoursForOffDayBenefit: 4.0,
    holidayDutyBenefit: 'DOUBLE_OT' as 'DOUBLE_OT' | 'C_OFF' | 'ONE_HALF_OT',
    sandwichRuleEnabled: false,
    graceExitMinutes: 15,
    halfDayMinWorkingMinutes: 240,
    fullDayMinWorkingMinutes: 360,
    lateDeductionRule: 'None',
    overtimeMinMinutes: 60,
    overtimeRateMultiplier: 1.5,
    punchPairingMode: 'FIRST_IN_LAST_OUT' as 'FIRST_IN_LAST_OUT' | 'ALL_IN_OUT_SESSIONS',
    assignedEmployeeIds: [] as string[],
    lateRule: '{"threshold_minutes": 15, "deduction_type": "None"}',
    earlyDepartureRule: '{"threshold_minutes": 15, "deduction_type": "None"}',
    overtimeRule: '{"min_minutes": 60, "rate_multiplier": 1.5}',
    status: 'ACTIVE' as Shift['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchShifts = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/shifts?companyId=${selectedCompanyId}`
        : '/api/shifts';
      const res = await authFetch(url);
      if (res.ok) setShifts(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchLocations = async () => {
    try {
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/locations${q}`);
      if (res.ok) setLocations(await res.json());
    } catch (err) {
      console.error(err);
    }
  };

  const fetchEmployees = async () => {
    try {
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/employees${q}`);
      if (res.ok) {
        const data = await res.json();
        setEmployees(Array.isArray(data) ? data : data.employees || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchShifts();
    fetchLocations();
    fetchEmployees();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const parseWeeklyOffs = (raw: any): string[] => {
    if (!raw) return ['Sunday'];
    if (Array.isArray(raw)) return raw;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // comma separated string
    }
    return String(raw).split(',').map((s) => s.trim()).filter(Boolean);
  };

  const resetForm = () => {
    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      locationId: '',
      shiftCode: '',
      shiftName: '',
      startTime: '09:00',
      endTime: '18:00',
      breakMinutes: 60,
      workingMinutes: 480,
      graceMinutes: 15,
      isOvernight: false,
      weeklyOffDays: ['Sunday'],
      isVariableWeeklyOff: false,
      saturdayPattern: 'NONE',
      halfDayEnabled: false,
      halfDayWeekday: 'Saturday',
      halfDayWorkingHours: 4.0,
      halfDayStartTime: '09:00',
      halfDayEndTime: '13:00',
      offDayDutyBenefit: 'DOUBLE_OT',
      minHoursForOffDayBenefit: 4.0,
      holidayDutyBenefit: 'DOUBLE_OT',
      sandwichRuleEnabled: false,
      graceExitMinutes: 15,
      halfDayMinWorkingMinutes: 240,
      fullDayMinWorkingMinutes: 360,
      lateDeductionRule: 'None',
      overtimeMinMinutes: 60,
      overtimeRateMultiplier: 1.5,
      punchPairingMode: 'FIRST_IN_LAST_OUT',
      assignedEmployeeIds: [],
      lateRule: '{"threshold_minutes": 15, "deduction_type": "None"}',
      earlyDepartureRule: '{"threshold_minutes": 15, "deduction_type": "None"}',
      overtimeRule: '{"min_minutes": 60, "rate_multiplier": 1.5}',
      status: 'ACTIVE',
      effectiveFrom: new Date().toISOString().split('T')[0],
      effectiveTo: '',
    });
    setFormError('');
  };

  const handleAddNew = () => {
    resetForm();
    setSelectedRecord(null);
    setModalTab('SCHEDULE');
    setModalMode('create');
    setIsModalOpen(true);
  };

  const handleEdit = async (s: Shift) => {
    resetForm();
    setSelectedRecord(s);
    setModalTab('SCHEDULE');

    let otCfg: any = {};
    try {
      otCfg = typeof s.overtimeRule === 'string' ? JSON.parse(s.overtimeRule) : (s.overtimeRule || {});
    } catch {}
    let lateCfg: any = {};
    try {
      lateCfg = typeof s.lateRule === 'string' ? JSON.parse(s.lateRule) : (s.lateRule || {});
    } catch {}

    setFormData({
      companyId: s.companyId || '',
      locationId: s.locationId || '',
      shiftCode: s.shiftCode,
      shiftName: s.shiftName,
      startTime: s.startTime,
      endTime: s.endTime,
      breakMinutes: s.breakMinutes,
      workingMinutes: s.workingMinutes,
      graceMinutes: s.graceMinutes,
      isOvernight: s.isOvernight,
      weeklyOffDays: parseWeeklyOffs(s.weeklyOffDays),
      isVariableWeeklyOff: Boolean(s.isVariableWeeklyOff),
      saturdayPattern: otCfg.saturday_pattern || 'NONE',
      halfDayEnabled: Boolean(otCfg.half_day?.enabled),
      halfDayWeekday: otCfg.half_day?.day || 'Saturday',
      halfDayWorkingHours: otCfg.half_day?.hours || 4.0,
      halfDayStartTime: otCfg.half_day?.start_time || '09:00',
      halfDayEndTime: otCfg.half_day?.end_time || '13:00',
      offDayDutyBenefit: otCfg.off_day_benefit || 'DOUBLE_OT',
      minHoursForOffDayBenefit: otCfg.min_hours_for_off_day_benefit || 4.0,
      holidayDutyBenefit: otCfg.holiday_benefit || 'DOUBLE_OT',
      sandwichRuleEnabled: Boolean(otCfg.sandwich_rule_enabled),
      graceExitMinutes: lateCfg.grace_exit_minutes ?? 15,
      halfDayMinWorkingMinutes: otCfg.half_day_min_minutes ?? 240,
      fullDayMinWorkingMinutes:
        otCfg.full_day_min_minutes && otCfg.full_day_min_minutes !== 480
          ? otCfg.full_day_min_minutes
          : 360,
      lateDeductionRule: lateCfg.deduction_type || 'None',
      overtimeMinMinutes: otCfg.min_minutes ?? 60,
      overtimeRateMultiplier: otCfg.rate_multiplier ?? 1.5,
      punchPairingMode: otCfg.punch_pairing_mode === 'ALL_IN_OUT_SESSIONS' ? 'ALL_IN_OUT_SESSIONS' : 'FIRST_IN_LAST_OUT',
      assignedEmployeeIds: [],
      lateRule: s.lateRule,
      earlyDepartureRule: s.earlyDepartureRule,
      overtimeRule: s.overtimeRule,
      status: s.status,
      effectiveFrom: s.effectiveFrom ? s.effectiveFrom.split('T')[0] : '',
      effectiveTo: s.effectiveTo ? s.effectiveTo.split('T')[0] : '',
    });

    try {
      const res = await authFetch(`/api/shifts/${s.id}/impact`);
      if (res.ok) {
        const info = await res.json();
        if (Array.isArray(info.assignedEmployees)) {
          setFormData((prev) => ({
            ...prev,
            assignedEmployeeIds: info.assignedEmployees.map((e: any) => e.id),
          }));
        }
      }
    } catch {
      // ignore
    }

    setModalMode('edit');
    setIsModalOpen(true);
  };

  const toggleWeeklyOffDay = (day: string) => {
    setFormData((prev) => {
      const exists = prev.weeklyOffDays.includes(day);
      const nextDays = exists
        ? prev.weeklyOffDays.filter((d) => d !== day)
        : [...prev.weeklyOffDays, day];
      return { ...prev, weeklyOffDays: nextDays };
    });
  };

  const handleView = (s: Shift) => {
    handleEdit(s);
    setModalMode('view');
  };

  const handleToggleStatus = (s: Shift) => {
    const nextStatus = s.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setConfirmState({
      isOpen: true,
      shift: s,
      targetStatus: nextStatus,
    });
  };

  const confirmToggleStatus = async () => {
    if (!confirmState.shift) return;
    try {
      const res = await authFetch(`/api/shifts/${confirmState.shift.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: confirmState.targetStatus }),
      });
      if (res.ok) {
        await fetchShifts();
        setConfirmState({ isOpen: false, shift: null, targetStatus: 'INACTIVE' });
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update status');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.shiftName.trim() || !formData.startTime || !formData.endTime) {
      setFormError('Please fill in Shift Name and Timing.');
      return;
    }

    const autoCode = selectedRecord?.shiftCode || formData.shiftCode.trim() ||
      ('SHF_' + formData.shiftName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

    try {
      setSubmitting(true);

      const overtimeRuleJson = JSON.stringify({
        min_minutes: Number(formData.overtimeMinMinutes || 60),
        rate_multiplier: Number(formData.overtimeRateMultiplier || 1.5),
        off_day_benefit: formData.offDayDutyBenefit,
        off_day_rate_multiplier: formData.offDayDutyBenefit === 'DOUBLE_OT' || formData.offDayDutyBenefit === 'OT_AND_C_OFF' ? 2.0 : 1.5,
        holiday_benefit: formData.holidayDutyBenefit,
        holiday_rate_multiplier: formData.holidayDutyBenefit === 'DOUBLE_OT' ? 2.0 : 1.5,
        min_hours_for_off_day_benefit: Number(formData.minHoursForOffDayBenefit || 4),
        allow_c_off: formData.offDayDutyBenefit === 'C_OFF' || formData.offDayDutyBenefit === 'OT_AND_C_OFF',
        sandwich_rule_enabled: Boolean(formData.sandwichRuleEnabled),
        saturday_pattern: formData.saturdayPattern,
        half_day: {
          enabled: Boolean(formData.halfDayEnabled),
          day: formData.halfDayWeekday,
          hours: Number(formData.halfDayWorkingHours || 4),
          start_time: formData.halfDayStartTime,
          end_time: formData.halfDayEndTime,
        },
        half_day_min_minutes: Number(formData.halfDayMinWorkingMinutes || 240),
        full_day_min_minutes: Number(formData.fullDayMinWorkingMinutes || 360),
        punch_pairing_mode: formData.punchPairingMode,
      });

      const lateRuleJson = JSON.stringify({
        threshold_minutes: Number(formData.graceMinutes || 15),
        deduction_type: formData.lateDeductionRule,
        grace_exit_minutes: Number(formData.graceExitMinutes || 15),
      });

      const payload = {
        ...formData,
        companyId: formData.companyId?.trim() || null,
        isCommon: !formData.companyId?.trim(),
        shiftCode: autoCode.toUpperCase(),
        overtimeRule: overtimeRuleJson,
        lateRule: lateRuleJson,
        assignedEmployeeIds: formData.assignedEmployeeIds,
      };

      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/shifts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/shifts/${selectedRecord.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (res && res.ok) {
        await fetchShifts();
        setIsModalOpen(false);
      } else if (res) {
        const err = await res.json();
        setFormError(err.error || 'Operation failed');
      }
    } catch (err: any) {
      setFormError(err.message || 'An unexpected error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: Column<Shift>[] = [
    {
      key: 'shiftName',
      header: 'Shift Name',
      render: (s) => (
        <div>
          <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
            <span>{s.shiftName}</span>
            {(!s.companyId || s.isCommon) && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Shared Standard
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500">
            {s.locationName || 'Company-Wide / Shared'} &bull; {s.companyName || 'All Companies'}
          </div>
        </div>
      ),
    },
    {
      key: 'timing',
      header: 'Shift Hours',
      render: (s) => (
        <div className="flex items-center gap-2">
          {s.isOvernight ? (
            <span className="p-1 rounded bg-indigo-50 text-indigo-700" title="Overnight Shift">
              <Moon className="w-3.5 h-3.5" />
            </span>
          ) : (
            <span className="p-1 rounded bg-amber-50 text-amber-700" title="Day Shift">
              <Sun className="w-3.5 h-3.5" />
            </span>
          )}
          <span className="font-mono text-xs font-semibold text-slate-800">
            {s.startTime} &rarr; {s.endTime}
          </span>
          {s.isOvernight && (
            <span className="text-[10px] bg-indigo-100 text-indigo-800 font-semibold px-1 rounded">
              Overnight (+1)
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'weeklyOffDays',
      header: 'Weekly Off Days & Rest Rules',
      render: (s) => {
        let otCfg: any = {};
        try {
          otCfg = typeof s.overtimeRule === 'string' ? JSON.parse(s.overtimeRule) : (s.overtimeRule || {});
        } catch {}

        if (s.isVariableWeeklyOff) {
          return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
              Variable / Rotating
            </span>
          );
        }
        const offs = parseWeeklyOffs(s.weeklyOffDays);
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap gap-1">
              {offs.map((d) => (
                <span
                  key={d}
                  className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 rounded text-[11px] font-semibold border border-indigo-100"
                >
                  {d}
                </span>
              ))}
              {otCfg.saturday_pattern && otCfg.saturday_pattern !== 'NONE' && (
                <span className="px-1.5 py-0.5 bg-amber-50 text-amber-800 rounded text-[10px] font-bold border border-amber-200">
                  {otCfg.saturday_pattern === '2ND_4TH' ? '2nd & 4th Sat' : otCfg.saturday_pattern === '1ST_3RD_5TH' ? '1st, 3rd & 5th Sat' : 'All Sat'}
                </span>
              )}
              {otCfg.half_day?.enabled && (
                <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 rounded text-[10px] font-bold border border-purple-200">
                  Half-Day: {otCfg.half_day.day} ({otCfg.half_day.hours}h)
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px]">
              <span className="text-slate-500 font-medium">
                Off-Duty: {otCfg.off_day_benefit === 'C_OFF' ? '1 Day C-Off' : otCfg.off_day_benefit === 'OT_AND_C_OFF' ? '2.0x OT + C-Off' : '2.0x OT'}
              </span>
              {otCfg.sandwich_rule_enabled && (
                <span className="px-1 rounded bg-rose-50 text-rose-700 font-bold border border-rose-200">
                  Sandwich Rule
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: 'workMetrics',
      header: 'Net Working / Grace',
      render: (s) => (
        <span className="text-xs text-slate-600 font-mono">
          {Math.floor(s.workingMinutes / 60)}h {s.workingMinutes % 60}m (Grace: {s.graceMinutes}m)
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
    },
  ];

  return (
    <div className="space-y-6">
      <SharedStandardsBanner
        onStandardsUpdated={() => {
          fetchShifts();
          fetchEmployees();
        }}
        entityName="Shifts"
      />

      <DataTable
        title="Shift Schedules & Attendance Rules"
        subtitle="Configure work shifts, overnight timings, break durations, grace periods, and late arrival/early departure rule parameters."
        data={shifts}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Shift"
        onView={handleView}
        onEdit={handleEdit}
        onToggleStatus={handleToggleStatus}
        loading={loading}
        onRefresh={fetchShifts}
        searchPlaceholder="Search shifts..."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Create New Shift & Off-Day Rules'
            : modalMode === 'edit'
            ? `Configure Shift: ${formData.shiftName || selectedRecord?.shiftName}`
            : `Shift Details: ${selectedRecord?.shiftName}`
        }
        subtitle="Define shift timings, weekly rest days, off-day duty compensation, sandwich rules, punctuality thresholds, and employee assignments."
        maxWidth="3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs text-slate-700">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Modal Subtabs Navigation */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl overflow-x-auto">
            <button
              type="button"
              onClick={() => setModalTab('SCHEDULE')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                modalTab === 'SCHEDULE'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>1. Shift & Timings</span>
            </button>

            <button
              type="button"
              onClick={() => setModalTab('OFF_DAYS')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                modalTab === 'OFF_DAYS'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>2. Weekly Off Days</span>
              {!formData.isVariableWeeklyOff && (
                <span className="text-[10px] bg-indigo-50 text-indigo-700 font-bold px-1.5 py-0.2 rounded-full border border-indigo-200">
                  {formData.weeklyOffDays.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setModalTab('DUTY_RULES')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                modalTab === 'DUTY_RULES'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>3. Off-Day & Holiday Duty</span>
            </button>

            <button
              type="button"
              onClick={() => setModalTab('PUNCTUALITY')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                modalTab === 'PUNCTUALITY'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>4. Punctuality & Rules</span>
            </button>

            <button
              type="button"
              onClick={() => setModalTab('ASSIGN')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                modalTab === 'ASSIGN'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>5. Assign Employees</span>
              {formData.assignedEmployeeIds.length > 0 && (
                <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.2 rounded-full border border-emerald-200">
                  {formData.assignedEmployeeIds.length}
                </span>
              )}
            </button>
          </div>

          {/* TAB 1: SCHEDULE & TIMINGS */}
          {modalTab === 'SCHEDULE' && (
            <div className="space-y-3.5 pt-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Company Scope
                  </label>
                  <select
                    disabled={modalMode !== 'create'}
                    value={formData.companyId}
                    onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                  >
                    <option value="">🌐 All Companies (Shared Standard)</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Location (Optional)
                  </label>
                  <select
                    disabled={modalMode === 'view'}
                    value={formData.locationId}
                    onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                  >
                    <option value="">Company-Wide (All Locations)</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.locationName}
                      </option>
                    ))}
                  </select>
                </div>



                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Shift Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    disabled={modalMode === 'view'}
                    value={formData.shiftName}
                    onChange={(e) => setFormData({ ...formData, shiftName: e.target.value })}
                    placeholder="e.g. Plant Morning Shift A"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Time (24h) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    disabled={modalMode === 'view'}
                    value={formData.startTime}
                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Time (24h) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    disabled={modalMode === 'view'}
                    value={formData.endTime}
                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                    className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Effective From Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    disabled={modalMode === 'view'}
                    value={formData.effectiveFrom}
                    onChange={(e) => setFormData({ ...formData, effectiveFrom: e.target.value })}
                    className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Effective To Date (Optional)
                  </label>
                  <input
                    type="date"
                    disabled={modalMode === 'view'}
                    value={formData.effectiveTo}
                    onChange={(e) => setFormData({ ...formData, effectiveTo: e.target.value })}
                    className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                  />
                </div>
              </div>

              {/* Overnight shift toggle card */}
              <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="font-bold text-purple-900 block text-xs">Night / Overnight Shift Spanning Midnight</span>
                  <span className="text-[11px] text-purple-700">
                    Enable if shift starts on day 1 (e.g. 21:00) and ends on day 2 (e.g. 06:00 next morning).
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={modalMode === 'view'}
                  checked={formData.isOvernight}
                  onChange={(e) => setFormData({ ...formData, isOvernight: e.target.checked })}
                  className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* TAB 2: WEEKLY OFF DAYS & WEEKEND PATTERNS */}
          {modalTab === 'OFF_DAYS' && (
            <div className="space-y-4 pt-1">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <div>
                    <span className="font-bold text-slate-800 block text-xs">Designated Weekly Off Days</span>
                    <span className="text-[11px] text-slate-500">
                      Mark regular weekly rest days for all employees on this shift.
                    </span>
                  </div>

                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      disabled={modalMode === 'view'}
                      checked={formData.isVariableWeeklyOff}
                      onChange={(e) => setFormData({ ...formData, isVariableWeeklyOff: e.target.checked })}
                      className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span>Variable / Rotating Off-Day Shift</span>
                  </label>
                </div>

                {!formData.isVariableWeeklyOff ? (
                  <div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {WEEKDAYS.map((day) => {
                        const isSelected = formData.weeklyOffDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            disabled={modalMode === 'view'}
                            onClick={() => toggleWeeklyOffDay(day)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:cursor-not-allowed ${
                              isSelected
                                ? 'bg-indigo-600 text-white shadow-2xs border border-indigo-700'
                                : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                            <span>{day}</span>
                          </button>
                        );
                      })}
                    </div>

                    {modalMode !== 'view' && (
                      <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-200 text-[10px] text-slate-500 flex-wrap">
                        <span>Quick Presets:</span>
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, weeklyOffDays: ['Sunday'] })}
                          className="text-indigo-600 hover:underline cursor-pointer"
                        >
                          Sunday Only (6-day)
                        </button>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, weeklyOffDays: ['Saturday', 'Sunday'] })}
                          className="text-indigo-600 hover:underline cursor-pointer"
                        >
                          Sat & Sun (5-day week)
                        </button>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, weeklyOffDays: ['Friday', 'Saturday'] })}
                          className="text-indigo-600 hover:underline cursor-pointer"
                        >
                          Fri & Sat (Gulf Weekend)
                        </button>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, weeklyOffDays: ['Friday'] })}
                          className="text-indigo-600 hover:underline cursor-pointer"
                        >
                          Friday Only
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-lg text-[11px] text-amber-800">
                    <p>
                      <strong>Variable / Rotating schedule enabled:</strong> Standard weekly offs are dynamic. Rest days are defined per employee via individual roster entries.
                    </p>
                  </div>
                )}
              </div>

              {/* Saturday Weekend Pattern (Alternate / 2nd & 4th) */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex justify-between items-center">
                  <div>
                    <span className="font-bold text-slate-800 block text-xs">Saturday Working / Off Pattern</span>
                    <span className="text-[11px] text-slate-500">
                      Configure recurring monthly Saturday schedules (e.g., 2nd & 4th Saturday off, alternate Saturdays).
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {[
                    { value: 'NONE', label: 'Standard Working' },
                    { value: '2ND_4TH', label: '2nd & 4th Sat Off' },
                    { value: '1ST_3RD_5TH', label: '1st, 3rd, 5th Sat Off' },
                    { value: 'ALL', label: 'Every Sat Off' },
                  ].map((pat) => (
                    <label
                      key={pat.value}
                      className={`p-2 rounded-lg border text-center cursor-pointer transition-all flex flex-col justify-center items-center ${
                        formData.saturdayPattern === pat.value
                          ? 'border-indigo-600 bg-indigo-50/70 text-indigo-900 font-bold shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <input
                        type="radio"
                        name="satPattern"
                        disabled={modalMode === 'view'}
                        checked={formData.saturdayPattern === pat.value}
                        onChange={() => setFormData({ ...formData, saturdayPattern: pat.value as any })}
                        className="sr-only"
                      />
                      <span className="text-[11px]">{pat.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Half-Day Working Configuration */}
              <div className="p-3.5 bg-purple-50/50 border border-purple-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-purple-900 block text-xs">Half-Day Working Schedule</span>
                    <span className="text-[11px] text-purple-700">
                      Specify if a particular weekday (e.g. Saturday or Friday) has reduced half-day working hours.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    disabled={modalMode === 'view'}
                    checked={formData.halfDayEnabled}
                    onChange={(e) => setFormData({ ...formData, halfDayEnabled: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500 cursor-pointer"
                  />
                </div>

                {formData.halfDayEnabled && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-purple-200/60">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Half-Day Weekday:</label>
                      <select
                        disabled={modalMode === 'view'}
                        value={formData.halfDayWeekday}
                        onChange={(e) => setFormData({ ...formData, halfDayWeekday: e.target.value })}
                        className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-purple-500"
                      >
                        {WEEKDAYS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Required Hours:</label>
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        max="8"
                        disabled={modalMode === 'view'}
                        value={formData.halfDayWorkingHours}
                        onChange={(e) => setFormData({ ...formData, halfDayWorkingHours: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-purple-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Half-Day Start:</label>
                      <input
                        type="time"
                        disabled={modalMode === 'view'}
                        value={formData.halfDayStartTime}
                        onChange={(e) => setFormData({ ...formData, halfDayStartTime: e.target.value })}
                        className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-purple-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Half-Day End:</label>
                      <input
                        type="time"
                        disabled={modalMode === 'view'}
                        value={formData.halfDayEndTime}
                        onChange={(e) => setFormData({ ...formData, halfDayEndTime: e.target.value })}
                        className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-purple-500 font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: OFF-DAY & HOLIDAY DUTY POLICIES */}
          {modalTab === 'DUTY_RULES' && (
            <div className="space-y-4 pt-1">
              {/* Off-Day Duty Working Policy */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div>
                  <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-indigo-600" />
                    <span>Weekly Off-Day Duty Compensation</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    When an employee punches and works on their scheduled weekly off day, how should their attendance and remuneration be settled?
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-semibold mb-1 text-[11px]">Duty Benefit Type:</label>
                    <select
                      disabled={modalMode === 'view'}
                      value={formData.offDayDutyBenefit}
                      onChange={(e) => setFormData({ ...formData, offDayDutyBenefit: e.target.value as any })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="DOUBLE_OT">Double Overtime (2.0x Rate Multiplier)</option>
                      <option value="C_OFF">Compensatory Off (1-Day C-Off Credit)</option>
                      <option value="OT_AND_C_OFF">Double OT + Compensatory Off Credit</option>
                      <option value="ONE_HALF_OT">Standard Overtime (1.5x Rate Multiplier)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-[11px]">Min Working Hours for Benefit:</label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      max="12"
                      disabled={modalMode === 'view'}
                      value={formData.minHoursForOffDayBenefit}
                      onChange={(e) => setFormData({ ...formData, minHoursForOffDayBenefit: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:ring-1 focus:ring-indigo-500"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Must work at least this many hours on the off-day to qualify.
                    </span>
                  </div>
                </div>
              </div>

              {/* Public / Gazetted Holiday Duty Policy */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div>
                  <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>Public / Gazetted Holiday Duty Compensation</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Compensation rules when an employee is called in on a government or declared statutory holiday.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-semibold mb-1 text-[11px]">Holiday Duty Benefit:</label>
                    <select
                      disabled={modalMode === 'view'}
                      value={formData.holidayDutyBenefit}
                      onChange={(e) => setFormData({ ...formData, holidayDutyBenefit: e.target.value as any })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="DOUBLE_OT">Double Overtime (2.0x Rate Multiplier)</option>
                      <option value="C_OFF">Compensatory Off (1-Day C-Off Credit)</option>
                      <option value="ONE_HALF_OT">Standard Overtime (1.5x Rate Multiplier)</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-lg">
                    <div>
                      <span className="font-semibold text-slate-800 block text-[11px]">Sandwich Leave Policy</span>
                      <span className="text-[10px] text-slate-500">
                        Treat weekend as unpaid absence if absent on both Friday & Monday.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      disabled={modalMode === 'view'}
                      checked={formData.sandwichRuleEnabled}
                      onChange={(e) => setFormData({ ...formData, sandwichRuleEnabled: e.target.checked })}
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: PUNCTUALITY, GRACE & BREAK RULES */}
          {modalTab === 'PUNCTUALITY' && (
            <div className="space-y-4 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Late Grace In (Minutes)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    disabled={modalMode === 'view'}
                    value={formData.graceMinutes}
                    onChange={(e) => setFormData({ ...formData, graceMinutes: Number(e.target.value) })}
                    className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Minutes allowed past start time.</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Early Exit Grace (Minutes)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    disabled={modalMode === 'view'}
                    value={formData.graceExitMinutes}
                    onChange={(e) => setFormData({ ...formData, graceExitMinutes: Number(e.target.value) })}
                    className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Minutes allowed before end time.</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Unpaid Break (Minutes)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={240}
                    disabled={modalMode === 'view'}
                    value={formData.breakMinutes}
                    onChange={(e) => setFormData({ ...formData, breakMinutes: Number(e.target.value) })}
                    className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Excluded from payable work.</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Scheduled Net Work (Minutes)
                  </label>
                  <input
                    type="number"
                    min={60}
                    max={1440}
                    disabled={modalMode === 'view'}
                    value={formData.workingMinutes}
                    onChange={(e) => setFormData({ ...formData, workingMinutes: Number(e.target.value) })}
                    className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Standard full-day shift duration.</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Late Arrival Policy
                  </label>
                  <select
                    disabled={modalMode === 'view'}
                    value={formData.lateDeductionRule}
                    onChange={(e) => setFormData({ ...formData, lateDeductionRule: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 bg-white"
                  >
                    <option value="None">None (Warning & Flagging Only)</option>
                    <option value="HalfDay">Mark Half-Day after 3 late instances</option>
                    <option value="QuarterDay">Quarter Day Salary Deduction</option>
                    <option value="FullDay">Mark Absent / Full Day Deduction</option>
                  </select>
                </div>
              </div>

              {/* Overtime Policy */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-slate-800 text-xs block">Regular Workday Overtime Parameters</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Min Overtime Minutes to Qualify:
                    </label>
                    <input
                      type="number"
                      min={15}
                      step={15}
                      disabled={modalMode === 'view'}
                      value={formData.overtimeMinMinutes}
                      onChange={(e) => setFormData({ ...formData, overtimeMinMinutes: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Overtime Rate Multiplier:
                    </label>
                    <select
                      disabled={modalMode === 'view'}
                      value={formData.overtimeRateMultiplier}
                      onChange={(e) => setFormData({ ...formData, overtimeRateMultiplier: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value={1.0}>1.0x (Regular Hourly Rate)</option>
                      <option value={1.5}>1.5x (Standard Overtime Rate)</option>
                      <option value={2.0}>2.0x (Double Hourly Rate)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Punch Pairing Mode */}
              <div className="p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-2">
                <span className="font-bold text-slate-800 text-xs block">Biometric / Walkthrough Gate Punch Rule</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    {
                      id: 'FIRST_IN_LAST_OUT',
                      label: 'First-In & Last-Out (Recommended)',
                      desc: 'Uses earliest punch as IN and latest punch as OUT, ignoring intermediate gate scans.',
                    },
                    {
                      id: 'ALL_IN_OUT_SESSIONS',
                      label: 'Sequential IN/OUT Session Pairing',
                      desc: 'Sums only matched IN → OUT punch pairs across the day.',
                    },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`p-2 rounded-lg border flex items-start gap-2 cursor-pointer ${
                        formData.punchPairingMode === opt.id
                          ? 'bg-white border-indigo-400 text-indigo-950'
                          : 'bg-white/60 border-slate-200 text-slate-700'
                      }`}
                    >
                      <input
                        type="radio"
                        name="masterPunchPairingMode"
                        disabled={modalMode === 'view'}
                        value={opt.id}
                        checked={formData.punchPairingMode === opt.id}
                        onChange={() => setFormData({ ...formData, punchPairingMode: opt.id as 'FIRST_IN_LAST_OUT' | 'ALL_IN_OUT_SESSIONS' })}
                        className="w-3.5 h-3.5 text-indigo-600 mt-0.5"
                      />
                      <div>
                        <span className="font-bold block text-[11px]">{opt.label}</span>
                        <span className="text-[10px] text-slate-500">{opt.desc}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: ASSIGN EMPLOYEES DIRECTLY */}
          {modalTab === 'ASSIGN' && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <h4 className="font-bold text-slate-800 text-xs">Assign Employees to this Shift</h4>
                  <p className="text-[11px] text-slate-500">
                    Selected employees will immediately adopt this shift's schedule, weekly off days, and duty policies.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = employees.map((e) => e.id);
                      setFormData({ ...formData, assignedEmployeeIds: allIds });
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-indigo-600 bg-indigo-50 border border-indigo-200 rounded hover:bg-indigo-100 cursor-pointer"
                  >
                    Select All ({employees.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, assignedEmployeeIds: [] })}
                    className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded hover:bg-slate-200 cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {/* Filter / Search Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search by name, ID or role..."
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <select
                  value={empDeptFilter}
                  onChange={(e) => setEmpDeptFilter(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="ALL">All Departments</option>
                  {Array.from(new Set(employees.map((e) => e.departmentName || e.department).filter(Boolean))).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              {/* Employee selection checklist */}
              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
                {employees
                  .filter((e) => {
                    const matchesSearch =
                      !empSearch ||
                      e.fullName?.toLowerCase().includes(empSearch.toLowerCase()) ||
                      e.employeeId?.toLowerCase().includes(empSearch.toLowerCase()) ||
                      (e.designationName || e.designation)?.toLowerCase().includes(empSearch.toLowerCase());
                    const matchesDept =
                      empDeptFilter === 'ALL' ||
                      (e.departmentName || e.department) === empDeptFilter;
                    return matchesSearch && matchesDept;
                  })
                  .map((emp) => {
                    const isSelected = formData.assignedEmployeeIds.includes(emp.id);
                    return (
                      <label
                        key={emp.id}
                        className={`flex items-center justify-between p-2.5 hover:bg-slate-50 cursor-pointer text-xs transition-colors ${
                          isSelected ? 'bg-indigo-50/50' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...formData.assignedEmployeeIds, emp.id]
                                : formData.assignedEmployeeIds.filter((id) => id !== emp.id);
                              setFormData({ ...formData, assignedEmployeeIds: next });
                            }}
                            className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                          />
                          <div>
                            <span className="font-semibold text-slate-800">{emp.fullName}</span>
                            <span className="text-[11px] text-slate-400 font-mono ml-2">({emp.employeeId})</span>
                            <div className="text-[10px] text-slate-500">
                              {emp.designationName || emp.designation || 'Staff'} • {emp.departmentName || emp.department || 'General'}
                            </div>
                          </div>
                        </div>

                        {isSelected && (
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                            Assigned
                          </span>
                        )}
                      </label>
                    );
                  })}
                {employees.length === 0 && (
                  <div className="p-4 text-center text-slate-400 text-xs">
                    No active employees found to assign.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Live Shift Rule Summary Card */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-slate-700">Configured Rule Summary:</span>
              <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded font-semibold font-mono text-[10px]">
                {formData.startTime} &rarr; {formData.endTime}
              </span>
              <span className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded font-semibold text-[10px]">
                Off: {formData.isVariableWeeklyOff ? 'Variable / Rotating' : formData.weeklyOffDays.join(', ') || 'None'}
              </span>
              {formData.saturdayPattern !== 'NONE' && (
                <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded font-semibold text-[10px]">
                  Sat Pattern: {formData.saturdayPattern}
                </span>
              )}
              {formData.halfDayEnabled && (
                <span className="px-2 py-0.5 bg-purple-100 text-purple-800 rounded font-semibold text-[10px]">
                  Half-Day: {formData.halfDayWeekday}
                </span>
              )}
              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-semibold text-[10px]">
                Off-Duty: {formData.offDayDutyBenefit}
              </span>
            </div>

            <div className="text-slate-500 font-medium">
              Assigned: <strong>{formData.assignedEmployeeIds.length}</strong> employees
            </div>
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-slate-200 flex justify-between items-center gap-3">
            <div className="flex items-center gap-2">
              {modalTab !== 'SCHEDULE' && (
                <button
                  type="button"
                  onClick={() => {
                    const tabs: ('SCHEDULE' | 'OFF_DAYS' | 'DUTY_RULES' | 'PUNCTUALITY' | 'ASSIGN')[] = [
                      'SCHEDULE',
                      'OFF_DAYS',
                      'DUTY_RULES',
                      'PUNCTUALITY',
                      'ASSIGN',
                    ];
                    const idx = tabs.indexOf(modalTab);
                    if (idx > 0) setModalTab(tabs[idx - 1]);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
              )}

              {modalTab !== 'ASSIGN' && (
                <button
                  type="button"
                  onClick={() => {
                    const tabs: ('SCHEDULE' | 'OFF_DAYS' | 'DUTY_RULES' | 'PUNCTUALITY' | 'ASSIGN')[] = [
                      'SCHEDULE',
                      'OFF_DAYS',
                      'DUTY_RULES',
                      'PUNCTUALITY',
                      'ASSIGN',
                    ];
                    const idx = tabs.indexOf(modalTab);
                    if (idx < tabs.length - 1) setModalTab(tabs[idx + 1]);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 flex items-center gap-1 cursor-pointer"
                >
                  <span>Next Step</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {modalMode === 'view' ? 'Close' : 'Cancel'}
              </button>
              {modalMode !== 'view' && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{submitting ? 'Saving...' : modalMode === 'create' ? 'Create Shift & Save Rules' : 'Save Shift Configuration'}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        onConfirm={confirmToggleStatus}
        title={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate Shift' : 'Activate Shift'}
        message={`Are you sure you want to mark shift "${confirmState.shift?.shiftName}" as ${confirmState.targetStatus}?`}
        confirmText={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmState.targetStatus === 'INACTIVE' ? 'warning' : 'primary'}
      />
    </div>
  );
};
