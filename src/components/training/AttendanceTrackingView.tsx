import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  CheckCircle2,
  XCircle,
  Save,
  Users,
  AlertCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingSession, TrainingParticipant } from '../../types/training.ts';
import {
  buildBulkAttendancePayload,
  mapAttendanceRecordForUi,
  validateBulkAttendanceInput,
  type AttendanceRowState,
} from '../../utils/trainingAttendanceHelper.ts';

export const AttendanceTrackingView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [participants, setParticipants] = useState<TrainingParticipant[]>([]);
  const [attendanceDate, setAttendanceDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [attendanceRecords, setAttendanceRecords] = useState<Record<string, AttendanceRowState>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const loadRequestSeqRef = useRef(0);

  const getExpectedHoursForSession = (sId: string, list: TrainingSession[] = sessions): number => {
    const match = list.find((s) => s.id === sId);
    const parsed = Number.parseFloat(String(match?.totalDurationHours || '8'));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 8;
  };

  const loadBatchParticipants = async (
    sId: string,
    targetDate: string = attendanceDate,
    sessionList: TrainingSession[] = sessions
  ) => {
    if (!sId) return;
    const requestSeq = ++loadRequestSeqRef.current;
    setLoadError(null);
    setSaveError(null);
    const expectedHours = getExpectedHoursForSession(sId, sessionList);

    try {
      const [partRes, attRes] = await Promise.all([
        authFetch(`/api/training/participants?sessionId=${encodeURIComponent(sId)}`),
        authFetch(`/api/training/attendance?sessionId=${encodeURIComponent(sId)}&attendanceDate=${encodeURIComponent(targetDate)}`),
      ]);
      if (requestSeq !== loadRequestSeqRef.current) return;

      if (!partRes.ok) {
        const errBody = await partRes.json().catch(() => ({}));
        if (requestSeq !== loadRequestSeqRef.current) return;
        setLoadError(errBody.error || 'Failed to load enrolled batch participants.');
        setParticipants([]);
        setAttendanceRecords({});
        return;
      }

      const rawParticipants = await partRes.json();
      if (requestSeq !== loadRequestSeqRef.current) return;
      const participantList: TrainingParticipant[] = Array.isArray(rawParticipants) ? rawParticipants : [];
      setParticipants(participantList);

      const savedByEmployee = new Map<string, any>();
      if (attRes.ok) {
        const rawAttendance = await attRes.json();
        if (requestSeq !== loadRequestSeqRef.current) return;
        if (Array.isArray(rawAttendance)) {
          rawAttendance.forEach((rec: any) => {
            if (rec?.employeeId) {
              savedByEmployee.set(rec.employeeId, rec);
            }
          });
        }
      }

      const initial: Record<string, AttendanceRowState> = {};
      participantList.forEach((p) => {
        initial[p.employeeId] = mapAttendanceRecordForUi(
          savedByEmployee.get(p.employeeId),
          expectedHours
        );
      });
      setAttendanceRecords(initial);
    } catch (err: any) {
      if (requestSeq !== loadRequestSeqRef.current) return;
      console.error(err);
      setLoadError(err?.message || 'Unable to load batch attendance records.');
    }
  };

  const loadSessions = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const res = await authFetch(`/api/training/sessions${compParam}`);
      if (res.ok) {
        const rawList = await res.json();
        const list: TrainingSession[] = Array.isArray(rawList) ? rawList : [];
        setSessions(list);
        if (list.length > 0) {
          setSelectedSessionId(list[0].id);
          await loadBatchParticipants(list[0].id, attendanceDate, list);
        } else {
          setSelectedSessionId('');
          setParticipants([]);
          setAttendanceRecords({});
        }
      } else {
        const errBody = await res.json().catch(() => ({}));
        setLoadError(errBody.error || 'Failed to load training batches.');
      }
    } catch (err: any) {
      console.error(err);
      setLoadError(err?.message || 'Unable to load training batches.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, [currentCompany]);

  const handleSessionChange = async (sId: string) => {
    setSelectedSessionId(sId);
    setSaveSuccess(null);
    await loadBatchParticipants(sId, attendanceDate);
  };

  const handleDateChange = async (nextDate: string) => {
    setAttendanceDate(nextDate);
    setSaveSuccess(null);
    if (selectedSessionId && nextDate) {
      await loadBatchParticipants(selectedSessionId, nextDate);
    }
  };

  const handleTogglePresent = (empId: string) => {
    const defaultHours = getExpectedHoursForSession(selectedSessionId).toFixed(2);
    setAttendanceRecords((prev) => {
      const current = prev[empId] || { isPresent: true, hours: defaultHours, remarks: '' };
      const nextPresent = !current.isPresent;
      return {
        ...prev,
        [empId]: {
          ...current,
          isPresent: nextPresent,
          hours: nextPresent
            ? Number.parseFloat(current.hours) > 0
              ? current.hours
              : defaultHours
            : '0.00',
        },
      };
    });
  };

  const handleHoursChange = (empId: string, hours: string) => {
    setAttendanceRecords((prev) => ({
      ...prev,
      [empId]: {
        ...prev[empId],
        hours,
      },
    }));
  };

  const handleRemarksChange = (empId: string, remarks: string) => {
    setAttendanceRecords((prev) => ({
      ...prev,
      [empId]: {
        ...prev[empId],
        remarks,
      },
    }));
  };

  const handleSaveAttendance = async () => {
    setSaveError(null);
    setSaveSuccess(null);

    const payload = buildBulkAttendancePayload({
      sessionId: selectedSessionId,
      attendanceDate,
      recordsMap: attendanceRecords,
      expectedSessionHours: getExpectedHoursForSession(selectedSessionId),
    });

    const validationError = validateBulkAttendanceInput(payload);
    if (validationError) {
      setSaveError(validationError);
      return;
    }

    setIsSaving(true);
    try {
      const res = await authFetch('/api/training/attendance/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setSaveSuccess(body.message || 'Attendance records saved and hours updated successfully!');
        setTimeout(() => setSaveSuccess(null), 5000);
      } else {
        setSaveError(body.error || 'Failed to save attendance logs');
      }
    } catch (err: any) {
      setSaveError(err?.message || 'Network error occurred while saving attendance logs');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Clock className="w-5 h-5 text-indigo-600" />
            Training Attendance & Log Tracking
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Record session-wise participant attendance, compute delivered hours, and verify course completion thresholds.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveAttendance}
          disabled={isSaving || participants.length === 0}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Save className="w-4 h-4" />
          {isSaving ? 'Saving Attendance...' : 'Save Attendance Log'}
        </button>
      </div>

      {(loadError || saveError) && (
        <div
          role="alert"
          className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-medium flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="flex-1">{loadError || saveError}</span>
          <button
            type="button"
            aria-label="Dismiss attendance error"
            onClick={() => {
              setLoadError(null);
              setSaveError(null);
            }}
            className="text-rose-500 hover:text-rose-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {saveSuccess && (
        <div
          role="status"
          className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {/* Selectors Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="attendance-batch-select" className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
            Select Cohort Batch
          </label>
          <select
            id="attendance-batch-select"
            value={selectedSessionId}
            onChange={(e) => handleSessionChange(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-semibold"
          >
            {sessions.length === 0 ? (
              <option value="">No batches scheduled</option>
            ) : (
              sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.batchNumber} - {s.sessionTitle}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label htmlFor="attendance-date-input" className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
            Session Attendance Date
          </label>
          <input
            id="attendance-date-input"
            type="date"
            value={attendanceDate}
            onChange={(e) => handleDateChange(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          />
        </div>
      </div>

      {/* Attendance Roster Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading attendance roster...</div>
        ) : participants.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <Users className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No participants enrolled in this batch</p>
            <p className="text-xs text-slate-400 mt-1">Enroll employees before recording attendance logs.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-400 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">Employee</th>
                  <th className="px-5 py-3.5">Department</th>
                  <th className="px-5 py-3.5">Attendance Status</th>
                  <th className="px-5 py-3.5">Hours Attended</th>
                  <th className="px-5 py-3.5">Remarks / Observation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {participants.map((p) => {
                  const displayName = p.employeeName || (p as any).employeeFullName || 'Employee';
                  const state = attendanceRecords[p.employeeId] || { isPresent: true, hours: '8.00', remarks: '' };
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/50">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900">{displayName}</div>
                        <div className="text-[11px] text-slate-400">{p.employeeCode}</div>
                      </td>
                      <td className="px-5 py-3.5">{p.departmentName || '-'}</td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          aria-label={`Toggle attendance for ${displayName}`}
                          onClick={() => handleTogglePresent(p.employeeId)}
                          className={`px-3 py-1 rounded-md text-xs font-bold transition-colors flex items-center gap-1.5 ${
                            state.isPresent
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                              : 'bg-rose-50 text-rose-700 border border-rose-300'
                          }`}
                        >
                          {state.isPresent ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              PRESENT
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5" />
                              ABSENT
                            </>
                          )}
                        </button>
                      </td>
                      <td className="px-5 py-3.5">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          aria-label={`Hours attended for ${displayName}`}
                          disabled={!state.isPresent}
                          value={state.hours}
                          onChange={(e) => handleHoursChange(p.employeeId, e.target.value)}
                          className="w-20 px-2 py-1 text-xs border border-slate-200 rounded-md disabled:bg-slate-100 disabled:text-slate-400"
                        />
                      </td>
                      <td className="px-5 py-3.5">
                        <input
                          type="text"
                          aria-label={`Remarks for ${displayName}`}
                          placeholder="Optional notes..."
                          value={state.remarks}
                          onChange={(e) => handleRemarksChange(p.employeeId, e.target.value)}
                          className="w-full max-w-xs px-2 py-1 text-xs border border-slate-200 rounded-md"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
