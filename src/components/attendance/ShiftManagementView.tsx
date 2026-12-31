import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import {
  Clock,
  Plus,
  Moon,
  Coffee,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  Calendar,
  Users,
  Edit2,
  ShieldCheck,
  CalendarDays,
  Sparkles,
  HelpCircle,
  ArrowRight,
  Filter,
  Info,
  Check,
  Sun,
  Briefcase,
  Layers,
  Award,
  Shield,
  SlidersHorizontal,
  UserCheck,
  Timer,
  CheckSquare,
  Square,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export const ShiftManagementView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  // Navigation tab
  const [activeTab, setActiveTab] = useState<'SHIFTS' | 'EMPLOYEE_RULES' | 'INSPECTOR'>('SHIFTS');

  // Shifts state
  const [shiftsList, setShiftsList] = useState<any[]>([]);
  const [loadingShifts, setLoadingShifts] = useState(true);
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [shiftModalMode, setShiftModalMode] = useState<'create' | 'edit'>('create');
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [shiftSearchTerm, setShiftSearchTerm] = useState('');
  const [impactInfo, setImpactInfo] = useState<any | null>(null);

  // Shift Form states
  const [shiftCode, setShiftCode] = useState('');
  const [shiftName, setShiftName] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [graceMinutes, setGraceMinutes] = useState(15);
  const [breakMinutes, setBreakMinutes] = useState(60);
  const [workingMinutes, setWorkingMinutes] = useState(480);
  const [isOvernight, setIsOvernight] = useState(false);
  const [weeklyOffDays, setWeeklyOffDays] = useState<string[]>(['Sunday']);
  const [isVariableWeeklyOff, setIsVariableWeeklyOff] = useState(false);
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().split('T')[0]);
  const [effectiveTo, setEffectiveTo] = useState('');
  const [submittingShift, setSubmittingShift] = useState(false);
  const [shiftErrorMsg, setShiftErrorMsg] = useState<string | null>(null);
  const [warnAcknowledged, setWarnAcknowledged] = useState(false);

  // Extended shift modal tabs & settings
  const [modalTab, setModalTab] = useState<'SCHEDULE' | 'OFF_DAYS' | 'DUTY_RULES' | 'PUNCTUALITY' | 'ASSIGN'>('SCHEDULE');
  const [saturdayPattern, setSaturdayPattern] = useState<'ALL' | '2ND_4TH' | '1ST_3RD_5TH' | 'ALTERNATE' | 'NONE'>('NONE');
  const [halfDayEnabled, setHalfDayEnabled] = useState(false);
  const [halfDayWeekday, setHalfDayWeekday] = useState('Saturday');
  const [halfDayWorkingHours, setHalfDayWorkingHours] = useState(4.0);
  const [halfDayStartTime, setHalfDayStartTime] = useState('09:00');
  const [halfDayEndTime, setHalfDayEndTime] = useState('13:00');

  // Off-Day & Holiday Duty states
  const [offDayDutyBenefit, setOffDayDutyBenefit] = useState<'DOUBLE_OT' | 'ONE_HALF_OT' | 'C_OFF' | 'OT_AND_C_OFF'>('DOUBLE_OT');
  const [minHoursForOffDayBenefit, setMinHoursForOffDayBenefit] = useState(4.0);
  const [holidayDutyBenefit, setHolidayDutyBenefit] = useState<'DOUBLE_OT' | 'C_OFF' | 'ONE_HALF_OT'>('DOUBLE_OT');
  const [sandwichRuleEnabled, setSandwichRuleEnabled] = useState(false);

  // Punctuality & Attendance Calculation thresholds
  const [graceExitMinutes, setGraceExitMinutes] = useState(15);
  const [halfDayMinWorkingMinutes, setHalfDayMinWorkingMinutes] = useState(240);
  const [fullDayMinWorkingMinutes, setFullDayMinWorkingMinutes] = useState(360);
  const [lateDeductionRule, setLateDeductionRule] = useState('None');
  const [overtimeMinMinutes, setOvertimeMinMinutes] = useState(60);
  const [overtimeRateMultiplier, setOvertimeRateMultiplier] = useState(1.5);
  const [punchPairingMode, setPunchPairingMode] = useState<'FIRST_IN_LAST_OUT' | 'ALL_IN_OUT_SESSIONS'>('FIRST_IN_LAST_OUT');

  // Direct Employee Assignment in Modal
  const [assignedEmployeeIds, setAssignedEmployeeIds] = useState<string[]>([]);
  const [empAssignSearch, setEmpAssignSearch] = useState('');
  const [empAssignDeptFilter, setEmpAssignDeptFilter] = useState('ALL');

  // Employee Rules state
  const [rulesList, setRulesList] = useState<any[]>([]);
  const [loadingRules, setLoadingRules] = useState(false);
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [ruleModalMode, setRuleModalMode] = useState<'create' | 'edit'>('create');
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleSearchTerm, setRuleSearchTerm] = useState('');
  const [ruleDayFilter, setRuleDayFilter] = useState('ALL');

  // Employee Rule Form states
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [ruleEmployeeId, setRuleEmployeeId] = useState('');
  const [ruleWeeklyOffDays, setRuleWeeklyOffDays] = useState<string[]>(['Sunday']);
  const [ruleIsRotating, setRuleIsRotating] = useState(false);
  const [ruleEffectiveFrom, setRuleEffectiveFrom] = useState(new Date().toISOString().split('T')[0]);
  const [ruleEffectiveTo, setRuleEffectiveTo] = useState('');
  const [ruleRemarks, setRuleRemarks] = useState('');
  const [ruleResolveConflict, setRuleResolveConflict] = useState(false);
  const [submittingRule, setSubmittingRule] = useState(false);
  const [ruleErrorMsg, setRuleErrorMsg] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);

  // Inspector / Traceability state
  const [inspectorEmployeeId, setInspectorEmployeeId] = useState('');
  const [inspectorDate, setInspectorDate] = useState(new Date().toISOString().split('T')[0]);
  const [inspectorResult, setInspectorResult] = useState<any | null>(null);
  const [inspecting, setInspecting] = useState(false);

  // 1. Fetch shifts
  const fetchShifts = async () => {
    try {
      setLoadingShifts(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/shifts${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setShiftsList(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching shifts:', err);
    } finally {
      setLoadingShifts(false);
    }
  };

  // 2. Fetch employee rules
  const fetchRules = async () => {
    try {
      setLoadingRules(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/employee-weekly-off-rules${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setRulesList(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching employee weekly off rules:', err);
    } finally {
      setLoadingRules(false);
    }
  };

  // 3. Fetch employee list for selector
  const fetchEmployees = async () => {
    try {
      const compParam = selectedCompany
        ? `?companyId=${selectedCompany.id}&activeOnly=true`
        : '?activeOnly=true';
      const res = await authFetch(`/api/employees${compParam}`);
      if (res.ok) {
        const data = await res.json();
        const emps = (Array.isArray(data) ? data : data.employees || []).filter(
          (e: any) => !isEmployeeProfileLocked(e)
        );
        setEmployeesList(emps);
        setRuleEmployeeId((prev) =>
          prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
        );
        setInspectorEmployeeId((prev) =>
          prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
        );
      }
    } catch (err) {
      console.error('Error fetching employees:', err);
    }
  };

  useEffect(() => {
    fetchShifts();
    fetchRules();
    fetchEmployees();
  }, [selectedCompany]);

  // Handle open Shift Create modal
  const handleOpenCreateShift = () => {
    setShiftModalMode('create');
    setEditingShiftId(null);
    setModalTab('SCHEDULE');
    setShiftCode('');
    setShiftName('');
    setStartTime('09:00');
    setEndTime('18:00');
    setGraceMinutes(15);
    setBreakMinutes(60);
    setWorkingMinutes(480);
    setIsOvernight(false);
    setWeeklyOffDays(['Sunday']);
    setIsVariableWeeklyOff(false);
    setSaturdayPattern('NONE');
    setHalfDayEnabled(false);
    setHalfDayWeekday('Saturday');
    setHalfDayWorkingHours(4.0);
    setHalfDayStartTime('09:00');
    setHalfDayEndTime('13:00');
    setOffDayDutyBenefit('DOUBLE_OT');
    setMinHoursForOffDayBenefit(4.0);
    setHolidayDutyBenefit('DOUBLE_OT');
    setSandwichRuleEnabled(false);
    setGraceExitMinutes(15);
    setHalfDayMinWorkingMinutes(240);
    setFullDayMinWorkingMinutes(480);
    setLateDeductionRule('None');
    setOvertimeMinMinutes(60);
    setOvertimeRateMultiplier(1.5);
    setPunchPairingMode('FIRST_IN_LAST_OUT');
    setAssignedEmployeeIds([]);
    setEmpAssignSearch('');
    setEmpAssignDeptFilter('ALL');
    setEffectiveFrom(new Date().toISOString().split('T')[0]);
    setEffectiveTo('');
    setImpactInfo(null);
    setShiftErrorMsg(null);
    setWarnAcknowledged(false);
    setIsShiftModalOpen(true);
  };

  // Handle open Shift Edit modal
  const handleOpenEditShift = async (s: any) => {
    setShiftModalMode('edit');
    setEditingShiftId(s.id);
    setModalTab('SCHEDULE');
    setShiftCode(s.shiftCode);
    setShiftName(s.shiftName);
    setStartTime(s.startTime);
    setEndTime(s.endTime);
    setGraceMinutes(s.graceMinutes ?? 15);
    setBreakMinutes(s.breakMinutes ?? 60);
    setWorkingMinutes(s.workingMinutes ?? 480);
    setIsOvernight(Boolean(s.isOvernight));
    setWeeklyOffDays(Array.isArray(s.weeklyOffDaysList) ? s.weeklyOffDaysList : ['Sunday']);
    setIsVariableWeeklyOff(Boolean(s.isVariableWeeklyOff));

    // Parse overtimeRule & lateRule if present
    let otConfig: any = {};
    try {
      otConfig = typeof s.overtimeRule === 'string' ? JSON.parse(s.overtimeRule) : (s.overtimeRule || {});
    } catch {}
    let lateConfig: any = {};
    try {
      lateConfig = typeof s.lateRule === 'string' ? JSON.parse(s.lateRule) : (s.lateRule || {});
    } catch {}

    setSaturdayPattern(otConfig.saturday_pattern || 'NONE');
    setHalfDayEnabled(Boolean(otConfig.half_day?.enabled));
    setHalfDayWeekday(otConfig.half_day?.day || 'Saturday');
    setHalfDayWorkingHours(otConfig.half_day?.hours || 4.0);
    setHalfDayStartTime(otConfig.half_day?.start_time || '09:00');
    setHalfDayEndTime(otConfig.half_day?.end_time || '13:00');
    setOffDayDutyBenefit(otConfig.off_day_benefit || 'DOUBLE_OT');
    setMinHoursForOffDayBenefit(otConfig.min_hours_for_off_day_benefit || 4.0);
    setHolidayDutyBenefit(otConfig.holiday_benefit || 'DOUBLE_OT');
    setSandwichRuleEnabled(Boolean(otConfig.sandwich_rule_enabled));

    setGraceExitMinutes(lateConfig.grace_exit_minutes ?? 15);
    setHalfDayMinWorkingMinutes(otConfig.half_day_min_minutes ?? 240);
    setFullDayMinWorkingMinutes(
      otConfig.full_day_min_minutes && otConfig.full_day_min_minutes !== 480
        ? otConfig.full_day_min_minutes
        : 360
    );
    setLateDeductionRule(lateConfig.deduction_type || 'None');
    setOvertimeMinMinutes(otConfig.min_minutes ?? 60);
    setOvertimeRateMultiplier(otConfig.rate_multiplier ?? 1.5);
    setPunchPairingMode(otConfig.punch_pairing_mode === 'ALL_IN_OUT_SESSIONS' ? 'ALL_IN_OUT_SESSIONS' : 'FIRST_IN_LAST_OUT');
    setEmpAssignSearch('');
    setEmpAssignDeptFilter('ALL');

    setEffectiveFrom(s.effectiveFrom ? s.effectiveFrom.split('T')[0] : new Date().toISOString().split('T')[0]);
    setEffectiveTo(s.effectiveTo ? s.effectiveTo.split('T')[0] : '');
    setShiftErrorMsg(null);
    setWarnAcknowledged(false);

    // Fetch shift impact & assigned employees
    try {
      const res = await authFetch(`/api/shifts/${s.id}/impact`);
      if (res.ok) {
        const info = await res.json();
        setImpactInfo(info);
        if (Array.isArray(info.assignedEmployees)) {
          setAssignedEmployeeIds(info.assignedEmployees.map((e: any) => e.id));
        }
      }
    } catch {
      setImpactInfo(null);
    }

    setIsShiftModalOpen(true);
  };

  // Toggle day in weekly off list
  const toggleWeeklyOffDay = (day: string) => {
    if (isVariableWeeklyOff) return;
    setWeeklyOffDays(prev => {
      if (prev.includes(day)) {
        // Keep at least one if user tries to unselect all
        if (prev.length === 1) return prev;
        return prev.filter(d => d !== day);
      } else {
        return [...prev, day];
      }
    });
  };

  // Toggle day in rule weekly off list
  const toggleRuleWeeklyOffDay = (day: string) => {
    if (ruleIsRotating) return;
    setRuleWeeklyOffDays(prev => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev;
        return prev.filter(d => d !== day);
      } else {
        return [...prev, day];
      }
    });
  };

  // Save Shift
  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !shiftCode.trim() || !shiftName.trim()) {
      setShiftErrorMsg('Please provide shift code and shift name');
      return;
    }

    if (!isVariableWeeklyOff && weeklyOffDays.length === 0) {
      setShiftErrorMsg('Please select at least one weekly off day (Monday - Sunday).');
      return;
    }

    try {
      setSubmittingShift(true);
      setShiftErrorMsg(null);

      const overtimeRuleJson = JSON.stringify({
        min_minutes: Number(overtimeMinMinutes || 60),
        rate_multiplier: Number(overtimeRateMultiplier || 1.5),
        off_day_benefit: offDayDutyBenefit,
        off_day_rate_multiplier: offDayDutyBenefit === 'DOUBLE_OT' || offDayDutyBenefit === 'OT_AND_C_OFF' ? 2.0 : 1.5,
        holiday_benefit: holidayDutyBenefit,
        holiday_rate_multiplier: holidayDutyBenefit === 'DOUBLE_OT' ? 2.0 : 1.5,
        min_hours_for_off_day_benefit: Number(minHoursForOffDayBenefit || 4),
        allow_c_off: offDayDutyBenefit === 'C_OFF' || offDayDutyBenefit === 'OT_AND_C_OFF',
        sandwich_rule_enabled: Boolean(sandwichRuleEnabled),
        saturday_pattern: saturdayPattern,
        half_day: {
          enabled: Boolean(halfDayEnabled),
          day: halfDayWeekday,
          hours: Number(halfDayWorkingHours || 4),
          start_time: halfDayStartTime,
          end_time: halfDayEndTime,
        },
        half_day_min_minutes: Number(halfDayMinWorkingMinutes || 240),
        full_day_min_minutes: Number(fullDayMinWorkingMinutes || 360),
        punch_pairing_mode: punchPairingMode,
      });

      const lateRuleJson = JSON.stringify({
        threshold_minutes: Number(graceMinutes || 15),
        deduction_type: lateDeductionRule,
        grace_exit_minutes: Number(graceExitMinutes || 15),
      });

      const payload = {
        companyId: selectedCompany.id,
        shiftCode: shiftCode.trim().toUpperCase(),
        shiftName: shiftName.trim(),
        startTime,
        endTime,
        graceMinutes: Number(graceMinutes),
        breakMinutes: Number(breakMinutes),
        workingMinutes: Number(workingMinutes),
        isOvernight,
        weeklyOffDays: isVariableWeeklyOff ? [] : weeklyOffDays,
        isVariableWeeklyOff,
        overtimeRule: overtimeRuleJson,
        lateRule: lateRuleJson,
        assignedEmployeeIds,
        effectiveFrom,
        effectiveTo: effectiveTo || null,
        warnAcknowledged: true,
      };

      const url = shiftModalMode === 'create' ? '/api/shifts' : `/api/shifts/${editingShiftId}`;
      const method = shiftModalMode === 'create' ? 'POST' : 'PUT';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsShiftModalOpen(false);
        await fetchShifts();
      } else {
        const err = await res.json();
        setShiftErrorMsg(err.error || err.message || 'Failed to save shift');
      }
    } catch {
      setShiftErrorMsg('An unexpected error occurred while saving the shift.');
    } finally {
      setSubmittingShift(false);
    }
  };

  // Open Create Employee Rule Modal
  const handleOpenCreateRule = () => {
    setRuleModalMode('create');
    setEditingRuleId(null);
    setRuleWeeklyOffDays(['Sunday']);
    setRuleIsRotating(false);
    setRuleEffectiveFrom(new Date().toISOString().split('T')[0]);
    setRuleEffectiveTo('');
    setRuleRemarks('');
    setRuleResolveConflict(false);
    setRuleErrorMsg(null);
    setConflictNotice(null);
    setIsRuleModalOpen(true);
  };

  // Open Edit Employee Rule Modal
  const handleOpenEditRule = (r: any) => {
    setRuleModalMode('edit');
    setEditingRuleId(r.id);
    setRuleEmployeeId(r.employeeId);
    setRuleWeeklyOffDays(Array.isArray(r.weeklyOffDaysList) ? r.weeklyOffDaysList : ['Sunday']);
    setRuleIsRotating(Boolean(r.isRotating));
    setRuleEffectiveFrom(r.effectiveFrom ? r.effectiveFrom.split('T')[0] : new Date().toISOString().split('T')[0]);
    setRuleEffectiveTo(r.effectiveTo ? r.effectiveTo.split('T')[0] : '');
    setRuleRemarks(r.remarks || '');
    setRuleResolveConflict(false);
    setRuleErrorMsg(null);
    setConflictNotice(null);
    setIsRuleModalOpen(true);
  };

  // Save Employee Rule
  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !ruleEmployeeId || !ruleEffectiveFrom) {
      setRuleErrorMsg('Please select employee and effective start date.');
      return;
    }

    if (!ruleIsRotating && ruleWeeklyOffDays.length === 0) {
      setRuleErrorMsg('Please select at least one weekly off day or check Rotating Off.');
      return;
    }

    try {
      setSubmittingRule(true);
      setRuleErrorMsg(null);
      setConflictNotice(null);

      const payload = {
        companyId: selectedCompany.id,
        employeeId: ruleEmployeeId,
        weeklyOffDays: ruleIsRotating ? [] : ruleWeeklyOffDays,
        isRotating: ruleIsRotating,
        effectiveFrom: ruleEffectiveFrom,
        effectiveTo: ruleEffectiveTo || null,
        remarks: ruleRemarks.trim() || undefined,
        resolveConflict: ruleResolveConflict,
      };

      const url = ruleModalMode === 'create'
        ? '/api/employee-weekly-off-rules'
        : `/api/employee-weekly-off-rules/${editingRuleId}`;
      const method = ruleModalMode === 'create' ? 'POST' : 'PUT';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsRuleModalOpen(false);
        await fetchRules();
      } else if (res.status === 409) {
        const data = await res.json();
        setConflictNotice(data.error);
        setRuleErrorMsg('Conflicting active schedule found. Check "Resolve Conflict" to auto-supersede the previous rule.');
      } else {
        const err = await res.json();
        setRuleErrorMsg(err.error || err.message || 'Failed to save employee rule');
      }
    } catch {
      setRuleErrorMsg('An unexpected error occurred while saving employee weekly off rule.');
    } finally {
      setSubmittingRule(false);
    }
  };

  // Inspect Traceability
  const handleRunInspector = async () => {
    if (!inspectorEmployeeId || !inspectorDate) return;
    try {
      setInspecting(true);
      const res = await authFetch(
        `/api/employee-weekly-off-rules/resolve?employeeId=${inspectorEmployeeId}&date=${inspectorDate}`
      );
      if (res.ok) {
        setInspectorResult(await res.json());
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to inspect schedule');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setInspecting(false);
    }
  };

  const filteredShifts = shiftsList.filter(
    s =>
      s.shiftCode?.toLowerCase().includes(shiftSearchTerm.toLowerCase()) ||
      s.shiftName?.toLowerCase().includes(shiftSearchTerm.toLowerCase())
  );

  const filteredRules = rulesList.filter(r => {
    const matchesSearch =
      r.employeeName?.toLowerCase().includes(ruleSearchTerm.toLowerCase()) ||
      r.employeeCode?.toLowerCase().includes(ruleSearchTerm.toLowerCase()) ||
      r.departmentName?.toLowerCase().includes(ruleSearchTerm.toLowerCase());
    if (!matchesSearch) return false;
    if (ruleDayFilter === 'ALL') return true;
    if (ruleDayFilter === 'ROTATING') return r.isRotating;
    return r.weeklyOffDaysList?.includes(ruleDayFilter);
  });

  return (
    <div className="space-y-5">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-800">Shift Management & Weekly Off Rules</h2>
            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
              4-Tier Precedence Engine
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure shift weekly off days, individual employee overrides, rotating schedules, and traceable attendance resolution.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'SHIFTS' && (
            <button
              onClick={handleOpenCreateShift}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Shift</span>
            </button>
          )}

          {activeTab === 'EMPLOYEE_RULES' && (
            <button
              onClick={handleOpenCreateRule}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Employee Rule</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('SHIFTS')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'SHIFTS'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Shifts Master ({shiftsList.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('EMPLOYEE_RULES')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'EMPLOYEE_RULES'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Employee Specific Rules ({rulesList.length})</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('INSPECTOR');
            if (!inspectorResult) handleRunInspector();
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'INSPECTOR'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Precedence Inspector & Trace</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: SHIFTS MASTER */}
      {/* ========================================================================= */}
      {activeTab === 'SHIFTS' && (
        <div className="space-y-4">
          {/* Search bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search shifts by code or name..."
                value={shiftSearchTerm}
                onChange={(e) => setShiftSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
              />
            </div>

            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-indigo-500" />
              <span>Shift weekly off serves as Tier 3 fallback for assigned employees.</span>
            </div>
          </div>

          {/* Shifts Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {loadingShifts ? (
              <div className="col-span-full bg-white p-12 text-center rounded-xl border border-slate-200 text-slate-400 flex flex-col items-center gap-2">
                <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                <span>Loading shift configurations...</span>
              </div>
            ) : filteredShifts.length === 0 ? (
              <div className="col-span-full bg-white p-12 text-center rounded-xl border border-slate-200 text-slate-400">
                <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <span>No shift schedules found. Click "Create Shift" to add one.</span>
              </div>
            ) : (
              filteredShifts.map((s) => {
                const offDays = s.weeklyOffDaysList || ['Sunday'];
                let otCfg: any = {};
                try {
                  otCfg = typeof s.overtimeRule === 'string' ? JSON.parse(s.overtimeRule) : (s.overtimeRule || {});
                } catch {}

                return (
                  <div
                    key={s.id}
                    className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3 hover:border-indigo-300 transition-all"
                  >
                    <div>
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs bg-slate-100 text-slate-800 px-2 py-0.5 rounded">
                            {s.shiftCode}
                          </span>
                          {s.isOvernight && (
                            <span className="flex items-center gap-1 text-[10px] font-bold text-purple-700 bg-purple-50 border border-purple-200 px-1.5 py-0.5 rounded">
                              <Moon className="w-2.5 h-2.5" />
                              <span>Overnight</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {formatStatusLabel(s.status || 'ACTIVE')}
                          </span>
                          <button
                            onClick={() => handleOpenEditShift(s)}
                            className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            title="Edit Shift"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <h3 className="font-bold text-slate-900 text-sm mt-1">{s.shiftName}</h3>
                    </div>

                    {/* Weekly Off Days Pill Section */}
                    <div className="p-2.5 bg-indigo-50/50 border border-indigo-100 rounded-lg space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-indigo-900 flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-indigo-600" />
                          <span>Weekly Off Rest Days:</span>
                        </span>
                        {s.isVariableWeeklyOff ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            Variable / Rotating
                          </span>
                        ) : (
                          <span className="text-[10px] text-indigo-700 font-bold">
                            {offDays.length} {offDays.length === 1 ? 'Day' : 'Days'}/wk
                            {otCfg.saturday_pattern === '2ND_4TH' || otCfg.saturday_pattern === '1ST_3RD_5TH' ? ' + Alt Sat' : ''}
                          </span>
                        )}
                      </div>

                      {s.isVariableWeeklyOff ? (
                        <p className="text-[10px] text-amber-800 italic">
                          Rest days managed via employee-specific rule or approved shift roster.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {offDays.map((d: string) => (
                            <span
                              key={d}
                              className="px-2 py-0.5 bg-white border border-indigo-200 text-indigo-700 font-bold text-[10px] rounded shadow-2xs"
                            >
                              {d}
                            </span>
                          ))}
                          {otCfg.saturday_pattern && otCfg.saturday_pattern !== 'NONE' && (
                            <span className="px-1.5 py-0.5 bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[10px] rounded">
                              {otCfg.saturday_pattern === '2ND_4TH' ? '2nd & 4th Sat' : otCfg.saturday_pattern === '1ST_3RD_5TH' ? '1st, 3rd & 5th Sat' : 'All Sat'}
                            </span>
                          )}
                          {otCfg.half_day?.enabled && (
                            <span className="px-1.5 py-0.5 bg-purple-50 border border-purple-200 text-purple-700 font-bold text-[10px] rounded">
                              Half-Day: {otCfg.half_day.day} ({otCfg.half_day.hours}h)
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Off-Day Duty Policy & Rules Pills */}
                    <div className="flex flex-wrap gap-1 text-[10px]">
                      <span className="px-2 py-0.5 rounded font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        Off-Day Duty: {otCfg.off_day_benefit === 'C_OFF' ? '1 Day C-Off' : otCfg.off_day_benefit === 'OT_AND_C_OFF' ? '2.0x OT + C-Off' : '2.0x Double OT'}
                      </span>
                      {otCfg.sandwich_rule_enabled && (
                        <span className="px-2 py-0.5 rounded font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          Sandwich Rule
                        </span>
                      )}
                    </div>

                    {/* Timing & Work Net Display */}
                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 space-y-1 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Working Hours:</span>
                        <span className="font-mono font-bold text-slate-800">
                          {s.startTime} → {s.endTime}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-slate-500">Duration / Break:</span>
                        <span className="text-slate-700 font-medium">
                          {Math.round((s.workingMinutes || 480) / 60)}h net ({s.breakMinutes || 0}m break)
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-slate-500">Grace Arrival:</span>
                        <span className="font-bold text-amber-700">+{s.graceMinutes || 0}m</span>
                      </div>
                    </div>

                    {/* Footer / Assigned Employees count */}
                    <div className="pt-2 border-t border-slate-100 flex justify-between items-center text-[10px] text-slate-500">
                      <span className="flex items-center gap-1 font-semibold text-slate-600">
                        <Users className="w-3 h-3 text-slate-400" />
                        <span>{s.assignedEmployeeCount ?? 0} active employees assigned</span>
                      </span>
                      <button
                        onClick={() => handleOpenEditShift(s)}
                        className="text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
                      >
                        Configure & Assign →
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: EMPLOYEE-SPECIFIC RULES & EXCEPTIONS */}
      {/* ========================================================================= */}
      {activeTab === 'EMPLOYEE_RULES' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by employee or code..."
                  value={ruleSearchTerm}
                  onChange={(e) => setRuleSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
                />
              </div>

              {/* Day Filter */}
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={ruleDayFilter}
                  onChange={(e) => setRuleDayFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="ALL">All Off Days</option>
                  <option value="Sunday">Sunday Off</option>
                  <option value="Tuesday">Tuesday Off</option>
                  <option value="Friday">Friday Off</option>
                  <option value="Saturday">Saturday Off</option>
                  <option value="ROTATING">Rotating Off Only</option>
                </select>
              </div>
            </div>

            <button
              onClick={handleOpenCreateRule}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Employee Rule</span>
            </button>
          </div>

          {/* Rules Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-3">Department</th>
                    <th className="py-3 px-3">Assigned Shift</th>
                    <th className="py-3 px-3">Configured Weekly Off</th>
                    <th className="py-3 px-3">Effective Window</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Remarks</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {loadingRules ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                          <span>Loading employee weekly off rules...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredRules.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <CalendarDays className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <span>No employee-specific weekly off rules found. Employees follow their assigned shift default.</span>
                      </td>
                    </tr>
                  ) : (
                    filteredRules.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{r.employeeName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{r.employeeCode}</div>
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-600">
                          {r.departmentName || '—'}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-semibold text-slate-800">
                            {r.shiftName || 'General Shift'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {r.isRotating ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              Rotating Off (Roster-based)
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {(r.weeklyOffDaysList || []).map((d: string) => (
                                <span
                                  key={d}
                                  className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200"
                                >
                                  {d}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-[11px] font-mono">
                          <span className="font-semibold text-slate-800">{r.effectiveFrom}</span>
                          <span className="text-slate-400 mx-1">→</span>
                          <span className="text-slate-600">{r.effectiveTo || 'Active Indefinitely'}</span>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              r.status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {formatStatusLabel(r.status)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-500 text-[11px] max-w-xs truncate">
                          {r.remarks || '—'}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            onClick={() => handleOpenEditRule(r)}
                            className="px-2 py-1 text-indigo-600 hover:text-indigo-800 font-semibold hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: PRECEDENCE INSPECTOR & TRACE */}
      {/* ========================================================================= */}
      {activeTab === 'INSPECTOR' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                <span>Authoritative 4-Tier Precedence Resolver</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect which rule governs an employee's scheduled rest day for any date in time:
                1. Approved Roster → 2. Employee Specific Rule → 3. Shift Default → 4. Calendar / Flag Review.
              </p>
            </div>

            {/* Selector bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Employee:</label>
                <EmployeeSearchSelect
                  employees={employeesList}
                  value={inspectorEmployeeId}
                  onChange={(val) => setInspectorEmployeeId(val)}
                  placeholder="Search employee by ID or name..."
                  size="sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Date:</label>
                <input
                  type="date"
                  value={inspectorDate}
                  onChange={(e) => setInspectorDate(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>

              <div className="flex items-end">
                <button
                  onClick={handleRunInspector}
                  disabled={inspecting}
                  className="w-full px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {inspecting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Inspect Precedence Resolution</span>
                </button>
              </div>
            </div>

            {/* Resolution Display Card */}
            {inspectorResult && (
              <div className="mt-4 p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                      Target Schedule Result
                    </span>
                    <h4 className="text-sm font-bold text-slate-900">
                      {inspectorResult.employeeName} ({inspectorResult.employeeCode}) on {inspectorResult.date}
                    </h4>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold border ${
                        inspectorResult.isWeeklyOff
                          ? 'bg-slate-100 text-slate-800 border-slate-300'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      }`}
                    >
                      {inspectorResult.isWeeklyOff ? 'SCHEDULED WEEKLY OFF' : 'SCHEDULED WORKING DAY'}
                    </span>

                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                      Source: {inspectorResult.weeklyOffSource}
                    </span>
                  </div>
                </div>

                {/* Precedence Breakdown */}
                <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-2 text-xs">
                  <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-indigo-600" />
                    <span>Resolution Path:</span>
                  </div>
                  <p className="text-slate-700 font-mono text-[11px] bg-slate-50 p-2 rounded border border-slate-200">
                    {inspectorResult.explanation}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                    <div>
                      <span className="text-slate-400 block">Tier Level:</span>
                      <span className="font-bold text-slate-800">
                        {inspectorResult.weeklyOffSource === 'ROSTER' && 'Tier 1 (Shift Roster)'}
                        {inspectorResult.weeklyOffSource === 'EMPLOYEE_RULE' && 'Tier 2 (Employee Specific Rule)'}
                        {inspectorResult.weeklyOffSource === 'SHIFT_DEFAULT' && 'Tier 3 (Shift Default)'}
                        {inspectorResult.weeklyOffSource === 'CALENDAR' && 'Tier 4 (Company Work Calendar)'}
                        {inspectorResult.weeklyOffSource === 'NONE' && 'Tier 4 (Unscheduled / Review)'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block">Configured Off Days:</span>
                      <span className="font-bold text-slate-800">
                        {inspectorResult.configuredDays?.length > 0
                          ? inspectorResult.configuredDays.join(', ')
                          : 'None'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block">Missing Schedule Flag:</span>
                      <span
                        className={`font-bold ${
                          inspectorResult.isMissingSchedule ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {inspectorResult.isMissingSchedule ? 'YES (Flagged for HR)' : 'NO'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block">Expected Attendance Status:</span>
                      <span className="font-bold text-slate-800">
                        {inspectorResult.isWeeklyOff ? 'WEEKLY_OFF (if no punch)' : 'PRESENT / ABSENT'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: CREATE / EDIT SHIFT */}
      {/* ========================================================================= */}
      {isShiftModalOpen && (
        <Modal
          isOpen={isShiftModalOpen}
          onClose={() => setIsShiftModalOpen(false)}
          title={shiftModalMode === 'create' ? 'Create New Shift & Off-Day Rules' : `Configure Shift: ${shiftName}`}
          subtitle="Define shift timings, weekly rest days, off-day duty compensation, sandwich rules, punctuality thresholds, and employee assignments."
          maxWidth="3xl"
        >
          <form onSubmit={handleSaveShift} className="space-y-4 text-xs text-slate-700">
            {shiftErrorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>{shiftErrorMsg}</span>
              </div>
            )}

            {/* Impact warning if shift has assigned employees */}
            {shiftModalMode === 'edit' && impactInfo?.hasImpact && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1 text-amber-900">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Assigned Employees Notice</span>
                </div>
                <p className="text-[11px] text-amber-800">
                  This shift is currently assigned to <strong>{impactInfo.assignedEmployeeCount} active employee(s)</strong>.
                  Changes to weekly off days and timings will take effect from {effectiveFrom}.
                </p>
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
                {!isVariableWeeklyOff && (
                  <span className="text-[10px] bg-indigo-50 text-indigo-700 font-bold px-1.5 py-0.2 rounded-full border border-indigo-200">
                    {weeklyOffDays.length}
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
                {assignedEmployeeIds.length > 0 && (
                  <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.2 rounded-full border border-emerald-200">
                    {assignedEmployeeIds.length}
                  </span>
                )}
              </button>
            </div>

            {/* TAB 1: SCHEDULE & TIMINGS */}
            {modalTab === 'SCHEDULE' && (
              <div className="space-y-3.5 pt-1">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">
                      Shift Code <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. SH-GEN, SH-NIGHT"
                      value={shiftCode}
                      onChange={(e) => setShiftCode(e.target.value.toUpperCase())}
                      disabled={shiftModalMode === 'edit'}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 uppercase font-mono disabled:bg-slate-100"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">
                      Shift Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. General Day Shift, Plant Shift A"
                      value={shiftName}
                      onChange={(e) => setShiftName(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      required
                    />
                  </div>
                </div>

                {/* Timings */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">
                      Shift Start Time (24h) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => {
                        const newStart = e.target.value;
                        setStartTime(newStart);
                        const [sh, sm] = newStart.split(':').map(Number);
                        const [eh, em] = endTime.split(':').map(Number);
                        let total = (eh * 60 + em) - (sh * 60 + sm);
                        if (isOvernight || total < 0) total += 1440;
                        setWorkingMinutes(Math.max(60, total - breakMinutes));
                      }}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">
                      Shift End Time (24h) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => {
                        const newEnd = e.target.value;
                        setEndTime(newEnd);
                        const [sh, sm] = startTime.split(':').map(Number);
                        const [eh, em] = newEnd.split(':').map(Number);
                        let total = (eh * 60 + em) - (sh * 60 + sm);
                        if (isOvernight || total < 0) total += 1440;
                        setWorkingMinutes(Math.max(60, total - breakMinutes));
                      }}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                      required
                    />
                  </div>
                </div>

                {/* Break & Duration */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Break Time (Minutes)</label>
                    <input
                      type="number"
                      value={breakMinutes}
                      onChange={(e) => {
                        const brk = Number(e.target.value);
                        setBreakMinutes(brk);
                        const [sh, sm] = startTime.split(':').map(Number);
                        const [eh, em] = endTime.split(':').map(Number);
                        let total = (eh * 60 + em) - (sh * 60 + sm);
                        if (isOvernight || total < 0) total += 1440;
                        setWorkingMinutes(Math.max(60, total - brk));
                      }}
                      min={0}
                      max={240}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Net Scheduled Work (Minutes)</label>
                    <input
                      type="number"
                      value={workingMinutes}
                      onChange={(e) => setWorkingMinutes(Number(e.target.value))}
                      min={60}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                    />
                    <span className="text-[10px] text-slate-500 mt-0.5 block">
                      Equivalent to {(workingMinutes / 60).toFixed(1)} hours net working time per day.
                    </span>
                  </div>
                </div>

                {/* Overnight Toggle */}
                <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="font-bold text-purple-900 block flex items-center gap-1.5">
                      <Moon className="w-3.5 h-3.5 text-purple-600" />
                      <span>Night / Overnight Shift (Crosses Midnight)</span>
                    </span>
                    <span className="text-[11px] text-purple-700">
                      Enable if shift starts on day 1 (e.g. 20:00) and ends on day 2 (e.g. 05:00 next day).
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isOvernight}
                    onChange={(e) => {
                      const nextOvernight = e.target.checked;
                      setIsOvernight(nextOvernight);
                      const [sh, sm] = startTime.split(':').map(Number);
                      const [eh, em] = endTime.split(':').map(Number);
                      let total = (eh * 60 + em) - (sh * 60 + sm);
                      if (nextOvernight || total < 0) total += 1440;
                      setWorkingMinutes(Math.max(60, total - breakMinutes));
                    }}
                    className="w-4 h-4 text-purple-600 rounded cursor-pointer"
                  />
                </div>

                {/* Effective Dates */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">
                      Effective From Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={effectiveFrom}
                      onChange={(e) => setEffectiveFrom(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Effective To Date (Optional)</label>
                    <input
                      type="date"
                      value={effectiveTo}
                      onChange={(e) => setEffectiveTo(e.target.value)}
                      placeholder="Active Indefinitely"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: WEEKLY OFF DAYS & REST */}
            {modalTab === 'OFF_DAYS' && (
              <div className="space-y-4 pt-1">
                {/* Mode Selector */}
                <div className="p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl space-y-2">
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-bold text-slate-900 block text-xs">Shift Rest Day Policy</span>
                      <span className="text-[11px] text-slate-500">
                        Select how weekly rest days are marked for employees assigned to this shift.
                      </span>
                    </div>

                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs">
                      <input
                        type="checkbox"
                        checked={isVariableWeeklyOff}
                        onChange={(e) => setIsVariableWeeklyOff(e.target.checked)}
                        className="w-3.5 h-3.5 text-indigo-600 rounded cursor-pointer"
                      />
                      <span>Variable / Rotating Off (Roster-based)</span>
                    </label>
                  </div>

                  {!isVariableWeeklyOff ? (
                    <div className="space-y-3 pt-2">
                      {/* Weekday Selection Chips */}
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1.5">
                          Mark Fixed Weekly Off Days (Monday – Sunday):
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {WEEKDAYS.map((day) => {
                            const isSelected = weeklyOffDays.includes(day);
                            return (
                              <button
                                key={day}
                                type="button"
                                onClick={() => toggleWeeklyOffDay(day)}
                                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                                  isSelected
                                    ? 'bg-indigo-600 text-white shadow-2xs border border-indigo-700'
                                    : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                                }`}
                              >
                                {isSelected ? <Check className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5 text-slate-300" />}
                                <span>{day}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Presets */}
                      <div className="flex items-center gap-2 pt-2 border-t border-indigo-100/80 text-[11px] text-slate-600 flex-wrap">
                        <span className="font-semibold text-slate-700">Quick Presets:</span>
                        <button
                          type="button"
                          onClick={() => {
                            setWeeklyOffDays(['Sunday']);
                            setSaturdayPattern('NONE');
                          }}
                          className="px-2 py-0.5 rounded bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-50 font-medium cursor-pointer"
                        >
                          Sunday only (6-Day)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWeeklyOffDays(['Saturday', 'Sunday']);
                            setSaturdayPattern('ALL');
                          }}
                          className="px-2 py-0.5 rounded bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-50 font-medium cursor-pointer"
                        >
                          Saturday & Sunday (5-Day)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWeeklyOffDays(['Friday']);
                            setSaturdayPattern('NONE');
                          }}
                          className="px-2 py-0.5 rounded bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-50 font-medium cursor-pointer"
                        >
                          Friday only
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWeeklyOffDays(['Friday', 'Saturday']);
                            setSaturdayPattern('ALL');
                          }}
                          className="px-2 py-0.5 rounded bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-50 font-medium cursor-pointer"
                        >
                          Friday & Saturday
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-[11px]">
                      <strong>Variable / Continuous Rotating Shift:</strong> Employees assigned to this shift do not have fixed weekday rest days. Rest days are determined dynamically via roster or individual employee schedule rules.
                    </div>
                  )}
                </div>

                {/* Alternate Saturday / Weekend Schedule */}
                {!isVariableWeeklyOff && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="font-bold text-slate-900 block text-xs">Saturday Pattern / Alternate Offs</span>
                        <span className="text-[11px] text-slate-500">
                          Configure banking standard or plant alternate Saturday off schedules.
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[
                        { id: 'NONE', label: 'Standard Weekly Selection', desc: 'Follows normal Monday-Sunday checked days.' },
                        { id: 'ALL', label: 'All Saturdays Off', desc: '5-day working week with all Saturdays off.' },
                        { id: '2ND_4TH', label: '2nd & 4th Saturday Off', desc: 'Banking standard: 1st, 3rd & 5th Sat are working.' },
                        { id: '1ST_3RD_5TH', label: '1st, 3rd & 5th Saturday Off', desc: 'Alternate: 2nd & 4th Sat are working.' },
                      ].map((item) => (
                        <label
                          key={item.id}
                          className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                            saturdayPattern === item.id
                              ? 'bg-indigo-50/70 border-indigo-400 text-indigo-900 shadow-2xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/60'
                          }`}
                        >
                          <input
                            type="radio"
                            name="saturdayPattern"
                            value={item.id}
                            checked={saturdayPattern === item.id}
                            onChange={() => {
                              setSaturdayPattern(item.id as any);
                              if (item.id === 'ALL' && !weeklyOffDays.includes('Saturday')) {
                                setWeeklyOffDays([...weeklyOffDays, 'Saturday']);
                              }
                            }}
                            className="w-3.5 h-3.5 text-indigo-600 mt-0.5"
                          />
                          <div>
                            <span className="font-bold block text-xs">{item.label}</span>
                            <span className="text-[10px] text-slate-500">{item.desc}</span>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* Half-Day Working Marking */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-bold text-slate-900 block text-xs">Half-Day Working Day Marking</span>
                      <span className="text-[11px] text-slate-500">
                        Designate a weekday with shortened working hours (e.g. Saturday Half-Day).
                      </span>
                    </div>

                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs">
                      <input
                        type="checkbox"
                        checked={halfDayEnabled}
                        onChange={(e) => setHalfDayEnabled(e.target.checked)}
                        className="w-3.5 h-3.5 text-indigo-600 rounded cursor-pointer"
                      />
                      <span>Enable Half-Day Working</span>
                    </label>
                  </div>

                  {halfDayEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200">
                      <div>
                        <label className="block font-semibold mb-1">Half-Day Weekday</label>
                        <select
                          value={halfDayWeekday}
                          onChange={(e) => setHalfDayWeekday(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                        >
                          {WEEKDAYS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold mb-1">Working Duration (Hours)</label>
                        <input
                          type="number"
                          step="0.5"
                          min="1"
                          max="8"
                          value={halfDayWorkingHours}
                          onChange={(e) => setHalfDayWorkingHours(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold mb-1">Half-Day End Time</label>
                        <input
                          type="time"
                          value={halfDayEndTime}
                          onChange={(e) => setHalfDayEndTime(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: OFF-DAY & HOLIDAY DUTY */}
            {modalTab === 'DUTY_RULES' && (
              <div className="space-y-4 pt-1">
                {/* Off-Day Duty Policy */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Weekly Off Duty Policy (Working on Scheduled Rest Day)</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Configure compensation when an employee reports to work on their scheduled weekly off rest day.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {[
                      { id: 'DOUBLE_OT', label: '2.0x Double Overtime Pay', desc: 'Hours worked credited at double normal hourly rate.' },
                      { id: 'ONE_HALF_OT', label: '1.5x Overtime Rate', desc: 'Standard overtime rate applied to all worked rest hours.' },
                      { id: 'C_OFF', label: 'Compensatory Off (1 Day C-Off Credit)', desc: '1 Day C-Off leave credited to employee balance.' },
                      { id: 'OT_AND_C_OFF', label: '2.0x Overtime + C-Off Credit', desc: 'Full premium pay plus compensatory day off.' },
                    ].map((item) => (
                      <label
                        key={item.id}
                        className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                          offDayDutyBenefit === item.id
                            ? 'bg-amber-50/70 border-amber-300 text-amber-950 shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/60'
                        }`}
                      >
                        <input
                          type="radio"
                          name="offDayDutyBenefit"
                          value={item.id}
                          checked={offDayDutyBenefit === item.id}
                          onChange={() => setOffDayDutyBenefit(item.id as any)}
                          className="w-3.5 h-3.5 text-amber-600 mt-0.5"
                        />
                        <div>
                          <span className="font-bold block text-xs">{item.label}</span>
                          <span className="text-[10px] text-slate-500">{item.desc}</span>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-slate-200">
                    <label className="block font-semibold mb-1">
                      Minimum Hours on Off-Day to Qualify for Compensation
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      max="12"
                      value={minHoursForOffDayBenefit}
                      onChange={(e) => setMinHoursForOffDayBenefit(Number(e.target.value))}
                      className="w-48 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                    />
                    <span className="text-[10px] text-slate-500 mt-0.5 block">
                      Punches under this threshold are flagged for supervisor review before overtime/C-off processing.
                    </span>
                  </div>
                </div>

                {/* Gazetted Public Holiday Policy */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Gazetted Public Holiday Duty Policy</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Rule applied when employee is scheduled or punches in on declared public holidays.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    {[
                      { id: 'DOUBLE_OT', label: '2.0x Holiday Pay', desc: 'Statutory 200% overtime pay.' },
                      { id: 'C_OFF', label: 'Compensatory Off Credit', desc: '1 Day C-Off leave allocated.' },
                      { id: 'ONE_HALF_OT', label: '1.5x Overtime Pay', desc: 'Standard 150% overtime pay.' },
                    ].map((item) => (
                      <label
                        key={item.id}
                        className={`p-2.5 rounded-xl border flex items-start gap-2 cursor-pointer transition-all ${
                          holidayDutyBenefit === item.id
                            ? 'bg-indigo-50/70 border-indigo-300 text-indigo-950 shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/60'
                        }`}
                      >
                        <input
                          type="radio"
                          name="holidayDutyBenefit"
                          value={item.id}
                          checked={holidayDutyBenefit === item.id}
                          onChange={() => setHolidayDutyBenefit(item.id as any)}
                          className="w-3.5 h-3.5 text-indigo-600 mt-0.5"
                        />
                        <div>
                          <span className="font-bold block text-xs">{item.label}</span>
                          <span className="text-[10px] text-slate-500">{item.desc}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Sandwich Rule Configuration */}
                <div className="p-3.5 bg-rose-50/50 border border-rose-200 rounded-xl space-y-2">
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-bold text-rose-900 block text-xs flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-rose-600" />
                        <span>Sandwich Leave / Absence Rule</span>
                      </span>
                      <span className="text-[11px] text-rose-700">
                        Penalize unapproved absenteeism spanning before and after weekly off / holidays.
                      </span>
                    </div>

                    <label className="flex items-center gap-1.5 text-xs font-semibold text-rose-900 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-rose-200 shadow-2xs">
                      <input
                        type="checkbox"
                        checked={sandwichRuleEnabled}
                        onChange={(e) => setSandwichRuleEnabled(e.target.checked)}
                        className="w-3.5 h-3.5 text-rose-600 rounded cursor-pointer"
                      />
                      <span>Enforce Sandwich Rule</span>
                    </label>
                  </div>

                  <p className="text-[11px] text-rose-800 bg-white/80 p-2 rounded-lg border border-rose-200">
                    <strong>Rule Principle:</strong> If an employee is absent on the scheduled working days immediately before (e.g. Friday) and after (e.g. Monday) a weekly off day or gazetted holiday, the intervening rest day (Saturday & Sunday) is treated as unpaid absent (LWP).
                  </p>
                </div>
              </div>
            )}

            {/* TAB 4: PUNCTUALITY & ATTENDANCE THRESHOLDS */}
            {modalTab === 'PUNCTUALITY' && (
              <div className="space-y-4 pt-1">
                {/* Grace Periods */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs">Punctuality Grace Allowances</h4>
                    <p className="text-[11px] text-slate-500">
                      Minutes of flexibility before punch is considered late arrival or early exit.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Grace Arrival (Minutes)</label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={graceMinutes}
                        onChange={(e) => setGraceMinutes(Number(e.target.value))}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                      />
                      <span className="text-[10px] text-slate-500 mt-0.5 block">
                        Punch in within {startTime} + {graceMinutes}m is marked On-Time.
                      </span>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">Early Exit Allowance (Minutes)</label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={graceExitMinutes}
                        onChange={(e) => setGraceExitMinutes(Number(e.target.value))}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                      />
                      <span className="text-[10px] text-slate-500 mt-0.5 block">
                        Exit up to {graceExitMinutes}m before {endTime} without penalty.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Half-Day / Full-Day Working Thresholds */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs">Attendance Classification Thresholds</h4>
                    <p className="text-[11px] text-slate-500">
                      Minimum working minutes required to earn half-day and full-day attendance credit.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Minimum Minutes for Half-Day</label>
                      <input
                        type="number"
                        min={60}
                        max={720}
                        value={halfDayMinWorkingMinutes}
                        onChange={(e) => setHalfDayMinWorkingMinutes(Number(e.target.value))}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                      />
                      <span className="text-[10px] text-slate-500 mt-0.5 block">
                        e.g. 240 mins = 4 hours minimum for Half-Day Present.
                      </span>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">Minimum Minutes for Full-Day</label>
                      <input
                        type="number"
                        min={120}
                        max={1440}
                        value={fullDayMinWorkingMinutes}
                        onChange={(e) => setFullDayMinWorkingMinutes(Number(e.target.value))}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                      />
                      <span className="text-[10px] text-slate-500 mt-0.5 block">
                        e.g. 360 mins = 6 hours minimum for Full-Day Present; worked time below this counts as Half-Day.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Late Deduction & Overtime Triggers */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs">Late Coming Policy & Overtime Multipliers</h4>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Late Arrival Deduction Rule</label>
                      <select
                        value={lateDeductionRule}
                        onChange={(e) => setLateDeductionRule(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                      >
                        <option value="None">None (Informational Only)</option>
                        <option value="QuarterDay">Quarter Day Leave / Salary Deduction</option>
                        <option value="HalfDay">Half Day Leave / Salary Deduction</option>
                        <option value="ThreeLatesOneAbsent">3 Late Arrivals = 1 Day Absent</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">Normal Overtime Trigger (Minutes)</label>
                      <input
                        type="number"
                        min={15}
                        max={240}
                        value={overtimeMinMinutes}
                        onChange={(e) => setOvertimeMinMinutes(Number(e.target.value))}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                      />
                      <span className="text-[10px] text-slate-500 mt-0.5 block">
                        Extra time beyond {endTime} qualifying for standard {overtimeRateMultiplier}x OT.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Punch Pairing Mode (Walkthrough Gates vs Session Pairing) */}
                <div className="p-3.5 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-2.5">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs">Biometric / Walkthrough Gate Punch Rule</h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Choose how multiple daily attendance scans (e.g. walkthrough gates) are converted into worked hours for attendance & payroll.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      {
                        id: 'FIRST_IN_LAST_OUT',
                        label: 'First-In & Last-Out (Recommended)',
                        desc: 'Uses the earliest scan as IN and latest scan as OUT, ignoring intermediate gate crossings.',
                      },
                      {
                        id: 'ALL_IN_OUT_SESSIONS',
                        label: 'Sequential IN/OUT Session Pairing',
                        desc: 'Sums only matched CHECK-IN to CHECK-OUT pairs; excludes intervals between intermediate punches.',
                      },
                    ].map((opt) => (
                      <label
                        key={opt.id}
                        className={`p-2.5 rounded-xl border flex items-start gap-2 cursor-pointer transition-all ${
                          punchPairingMode === opt.id
                            ? 'bg-white border-indigo-400 text-indigo-950 shadow-2xs'
                            : 'bg-white/60 border-slate-200 text-slate-700 hover:bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="punchPairingMode"
                          value={opt.id}
                          checked={punchPairingMode === opt.id}
                          onChange={() => setPunchPairingMode(opt.id as 'FIRST_IN_LAST_OUT' | 'ALL_IN_OUT_SESSIONS')}
                          className="w-3.5 h-3.5 text-indigo-600 mt-0.5"
                        />
                        <div>
                          <span className="font-bold block text-xs">{opt.label}</span>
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
                    <h4 className="font-bold text-slate-900 text-xs">Assign Employees to this Shift</h4>
                    <p className="text-[11px] text-slate-500">
                      Select employees to immediately adopt this shift schedule and its weekly off days.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const filtered = employeesList
                          .filter((e) => empAssignDeptFilter === 'ALL' || e.departmentId === empAssignDeptFilter)
                          .map((e) => e.id);
                        setAssignedEmployeeIds(Array.from(new Set([...assignedEmployeeIds, ...filtered])));
                      }}
                      className="px-2.5 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded text-xs font-semibold cursor-pointer border border-indigo-200"
                    >
                      Select All Filtered
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignedEmployeeIds([])}
                      className="px-2.5 py-1 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded text-xs font-semibold cursor-pointer border border-slate-200"
                    >
                      Clear Selection
                    </button>
                  </div>
                </div>

                {/* Filter Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search employee by name or code..."
                      value={empAssignSearch}
                      onChange={(e) => setEmpAssignSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                  </div>

                  <div>
                    <select
                      value={empAssignDeptFilter}
                      onChange={(e) => setEmpAssignDeptFilter(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    >
                      <option value="ALL">All Departments</option>
                      {Array.from(
                        new Map(
                          employeesList
                            .filter((e) => e.departmentId && e.departmentName)
                            .map((e) => [e.departmentId, e.departmentName])
                        ).entries()
                      ).map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Employee List with Checkboxes */}
                <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white shadow-2xs">
                  {employeesList
                    .filter((e) => {
                      if (empAssignDeptFilter !== 'ALL' && e.departmentId !== empAssignDeptFilter) return false;
                      if (empAssignSearch.trim()) {
                        const term = empAssignSearch.toLowerCase();
                        return (
                          e.fullName?.toLowerCase().includes(term) ||
                          e.employeeId?.toLowerCase().includes(term) ||
                          e.departmentName?.toLowerCase().includes(term)
                        );
                      }
                      return true;
                    })
                    .map((emp) => {
                      const isAssigned = assignedEmployeeIds.includes(emp.id);
                      return (
                        <label
                          key={emp.id}
                          className={`flex items-center justify-between p-2.5 hover:bg-slate-50 cursor-pointer transition-colors ${
                            isAssigned ? 'bg-indigo-50/50' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={isAssigned}
                              onChange={() => {
                                if (isAssigned) {
                                  setAssignedEmployeeIds(assignedEmployeeIds.filter((id) => id !== emp.id));
                                } else {
                                  setAssignedEmployeeIds([...assignedEmployeeIds, emp.id]);
                                }
                              }}
                              className="w-3.5 h-3.5 text-indigo-600 rounded cursor-pointer"
                            />
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">{emp.fullName}</span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                {emp.employeeId} • {emp.departmentName || 'General Dept'}
                              </span>
                            </div>
                          </div>

                          <span className="text-[10px] text-slate-500 font-medium">
                            {isAssigned ? (
                              <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-bold">
                                Assigned
                              </span>
                            ) : (
                              emp.shiftName || 'Unassigned'
                            )}
                          </span>
                        </label>
                      );
                    })}
                </div>
                <div className="text-[11px] text-slate-500 text-right">
                  <strong>{assignedEmployeeIds.length}</strong> of {employeesList.length} total employees selected for this shift.
                </div>
              </div>
            )}

            {/* LIVE SUMMARY CARD (ALWAYS VISIBLE AT BOTTOM) */}
            <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-1.5">
              <div className="flex justify-between items-center text-[11px]">
                <span className="font-bold text-indigo-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Configured Shift Summary:</span>
                </span>
                <span className="font-mono font-bold text-indigo-800">
                  {shiftCode || 'SH-XXX'} ({shiftName || 'Shift'})
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[10px]">
                <span className="bg-white px-2 py-0.5 rounded border border-indigo-200 text-slate-700 font-medium">
                  🕒 {startTime} → {endTime} ({Math.round(workingMinutes / 60)}h net work)
                </span>
                <span className="bg-white px-2 py-0.5 rounded border border-indigo-200 text-indigo-700 font-bold">
                  📅 Off: {isVariableWeeklyOff ? 'Rotating Roster' : weeklyOffDays.join(', ')}
                  {saturdayPattern !== 'NONE' && !isVariableWeeklyOff && ` [Sat: ${saturdayPattern === '2ND_4TH' ? '2nd & 4th' : saturdayPattern}]`}
                </span>
                {halfDayEnabled && (
                  <span className="bg-white px-2 py-0.5 rounded border border-indigo-200 text-amber-700 font-bold">
                    ⏱️ Half-Day: {halfDayWeekday} ({halfDayWorkingHours}h)
                  </span>
                )}
                <span className="bg-white px-2 py-0.5 rounded border border-indigo-200 text-emerald-700 font-bold">
                  ✨ Off-Duty: {offDayDutyBenefit === 'DOUBLE_OT' ? '2.0x OT' : offDayDutyBenefit === 'C_OFF' ? '1 Day C-Off' : '2.0x OT + C-Off'}
                </span>
                {sandwichRuleEnabled && (
                  <span className="bg-white px-2 py-0.5 rounded border border-rose-300 text-rose-700 font-bold">
                    🛡️ Sandwich Rule: Active
                  </span>
                )}
                <span className="bg-white px-2 py-0.5 rounded border border-indigo-200 text-slate-700 font-medium">
                  👥 {assignedEmployeeIds.length} Assigned
                </span>
              </div>
            </div>

            {/* Modal Action Controls */}
            <div className="flex justify-between items-center pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1.5">
                {modalTab !== 'SCHEDULE' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (modalTab === 'ASSIGN') setModalTab('PUNCTUALITY');
                      else if (modalTab === 'PUNCTUALITY') setModalTab('DUTY_RULES');
                      else if (modalTab === 'DUTY_RULES') setModalTab('OFF_DAYS');
                      else if (modalTab === 'OFF_DAYS') setModalTab('SCHEDULE');
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>
                )}
                {modalTab !== 'ASSIGN' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (modalTab === 'SCHEDULE') setModalTab('OFF_DAYS');
                      else if (modalTab === 'OFF_DAYS') setModalTab('DUTY_RULES');
                      else if (modalTab === 'DUTY_RULES') setModalTab('PUNCTUALITY');
                      else if (modalTab === 'PUNCTUALITY') setModalTab('ASSIGN');
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <span>Next Section</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsShiftModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-semibold hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingShift}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  {submittingShift ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{submittingShift ? 'Saving...' : 'Save Shift Configuration'}</span>
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: EMPLOYEE-SPECIFIC RULE MODAL */}
      {/* ========================================================================= */}
      {isRuleModalOpen && (
        <Modal
          isOpen={isRuleModalOpen}
          onClose={() => setIsRuleModalOpen(false)}
          title={ruleModalMode === 'create' ? 'Assign Employee Weekly Off Rule' : 'Edit Employee Weekly Off Rule'}
          maxWidth="md"
        >
          <form onSubmit={handleSaveRule} className="space-y-4 text-xs text-slate-700">
            {ruleErrorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>{ruleErrorMsg}</span>
              </div>
            )}

            {conflictNotice && (
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl space-y-2">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Schedule Conflict Detected</span>
                </div>
                <p className="text-[11px] text-amber-800">{conflictNotice}</p>
                <label className="flex items-center gap-2 text-xs font-semibold text-amber-900 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={ruleResolveConflict}
                    onChange={(e) => setRuleResolveConflict(e.target.checked)}
                    className="w-4 h-4 text-amber-600 rounded cursor-pointer"
                  />
                  <span>Auto-close previous active schedule and supersede with this new rule</span>
                </label>
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">
                Employee <span className="text-rose-500">*</span>
              </label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={ruleEmployeeId}
                onChange={(val) => setRuleEmployeeId(val)}
                disabled={ruleModalMode === 'edit'}
                placeholder="Search employee by ID or name..."
                includeDepartment
                required
              />
            </div>

            {/* Weekly Off Days Selection */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex justify-between items-center">
                <div>
                  <span className="font-bold text-slate-800 block text-xs">Employee Rest Days</span>
                  <span className="text-[11px] text-slate-500">
                    Takes precedence over shift defaults (Tier 2 in hierarchy).
                  </span>
                </div>

                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ruleIsRotating}
                    onChange={(e) => setRuleIsRotating(e.target.checked)}
                    className="w-3.5 h-3.5 text-indigo-600 rounded cursor-pointer"
                  />
                  <span>Rotating Off</span>
                </label>
              </div>

              {!ruleIsRotating ? (
                <div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {WEEKDAYS.map((day) => {
                      const isSelected = ruleWeeklyOffDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleRuleWeeklyOffDay(day)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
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

                  <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-200 text-[10px] text-slate-500">
                    <span>Common exceptions:</span>
                    <button
                      type="button"
                      onClick={() => setRuleWeeklyOffDays(['Tuesday'])}
                      className="text-indigo-600 hover:underline cursor-pointer"
                    >
                      Tuesday off
                    </button>
                    <span>•</span>
                    <button
                      type="button"
                      onClick={() => setRuleWeeklyOffDays(['Friday'])}
                      className="text-indigo-600 hover:underline cursor-pointer"
                    >
                      Friday off
                    </button>
                    <span>•</span>
                    <button
                      type="button"
                      onClick={() => setRuleWeeklyOffDays(['Saturday', 'Sunday'])}
                      className="text-indigo-600 hover:underline cursor-pointer"
                    >
                      Saturday & Sunday
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-lg text-[11px] text-amber-800">
                  <p>
                    <strong>Rotating Weekly Off:</strong> Rest days will be evaluated based on the approved shift roster for each date.
                  </p>
                </div>
              )}
            </div>

            {/* Effective Dates */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">
                  Effective From <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={ruleEffectiveFrom}
                  onChange={(e) => setRuleEffectiveFrom(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Effective To (Optional)</label>
                <input
                  type="date"
                  value={ruleEffectiveTo}
                  onChange={(e) => setRuleEffectiveTo(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Remarks / Justification</label>
              <textarea
                value={ruleRemarks}
                onChange={(e) => setRuleRemarks(e.target.value)}
                rows={2}
                placeholder="e.g. Approved exception for support staff rotating Tuesday rest day."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsRuleModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingRule}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submittingRule ? 'Saving...' : 'Save Employee Rule'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
