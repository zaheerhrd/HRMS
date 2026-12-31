import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { LeaveType, LeaveYear, HalfDayType } from '../../types/leave.ts';
import { DocumentAttachmentField } from '../common/DocumentAttachmentField.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import {
  Calendar,
  Clock,
  FileText,
  AlertTriangle,
  CheckCircle,
  Info,
  User,
  Shield,
  Upload,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';

interface ApplyLeaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  preselectedEmployeeId?: string;
}

export const ApplyLeaveModal: React.FC<ApplyLeaveModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  preselectedEmployeeId,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [leaveTypesList, setLeaveTypesList] = useState<LeaveType[]>([]);
  const [activeYear, setActiveYear] = useState<LeaveYear | null>(null);

  const getTodayDate = () => new Date().toISOString().split('T')[0];

  // Form State
  const [employeeId, setEmployeeId] = useState(preselectedEmployeeId || '');
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [fromDate, setFromDate] = useState(getTodayDate);
  const [toDate, setToDate] = useState(getTodayDate);
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDayType, setHalfDayType] = useState<HalfDayType>('NONE');
  const [isHourly, setIsHourly] = useState(false);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('13:00');
  const [requestedHours, setRequestedHours] = useState('4.00');
  const [reason, setReason] = useState('');
  const [contactDuringLeave, setContactDuringLeave] = useState('');
  const [addressDuringLeave, setAddressDuringLeave] = useState('');
  const [supportingDocumentName, setSupportingDocumentName] = useState('');
  const [supportingDocumentUrl, setSupportingDocumentUrl] = useState('');

  // Calculation & Validation State
  const [calculating, setCalculating] = useState(false);
  const [calcResult, setCalcResult] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resetFormState = (nextEmployeeId?: string) => {
    const today = getTodayDate();
    setEmployeeId(nextEmployeeId ?? preselectedEmployeeId ?? '');
    setLeaveTypeId('');
    setFromDate(today);
    setToDate(today);
    setIsHalfDay(false);
    setHalfDayType('NONE');
    setIsHourly(false);
    setStartTime('09:00');
    setEndTime('13:00');
    setRequestedHours('4.00');
    setReason('');
    setContactDuringLeave('');
    setAddressDuringLeave('');
    setSupportingDocumentName('');
    setSupportingDocumentUrl('');
    setCalcResult(null);
    setCalculating(false);
    setSubmitting(false);
    setErrorMsg(null);
  };

  // Load prerequisites and reset form whenever modal opens
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    resetFormState(preselectedEmployeeId || '');

    const fetchPrerequisites = async () => {
      try {
        const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
        const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
        const [empRes, typesRes, yearsRes] = await Promise.all([
          authFetch(`/api/employees${activeEmpParam}`),
          authFetch(`/api/leave/types${compParam}`),
          authFetch(`/api/leave/years${compParam}`),
        ]);

        if (cancelled) return;

        if (empRes.ok) {
          const data = await empRes.json();
          if (cancelled) return;
          const activeEmps = (data.employees || data || []).filter(
            (e: any) => !isEmployeeProfileLocked(e)
          );
          setEmployeesList(activeEmps);
          if (preselectedEmployeeId && !activeEmps.some((e: any) => e.id === preselectedEmployeeId)) {
            setEmployeeId('');
          }
        }
        if (typesRes.ok) {
          const data = await typesRes.json();
          if (cancelled) return;
          const activeTypes = (data.leaveTypes || []).filter((t: LeaveType) => t.active);
          setLeaveTypesList(activeTypes);
          if (activeTypes.length > 0) {
            setLeaveTypeId(activeTypes[0].id);
          }
        }
        if (yearsRes.ok) {
          const data = await yearsRes.json();
          if (cancelled) return;
          const cur = (data.years || []).find((y: LeaveYear) => y.status === 'OPEN' && y.isCurrent) || data.years?.[0];
          setActiveYear(cur || null);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Error loading leave prerequisites:', err);
        }
      }
    };

    fetchPrerequisites();

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedCompany, preselectedEmployeeId]);

  // Recalculate days when dates/options change
  useEffect(() => {
    setCalcResult(null);
    setErrorMsg(null);

    if (!isOpen || !employeeId || !leaveTypeId || !fromDate || !toDate) {
      setCalculating(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const calculateDays = async () => {
      setCalculating(true);
      setErrorMsg(null);
      try {
        const res = await authFetch('/api/leave/applications/calculate-days', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            employeeId,
            leaveTypeId,
            fromDate,
            toDate,
            halfDayType: isHalfDay ? halfDayType : 'NONE',
            isHourly,
            hours: isHourly ? requestedHours : 0,
          }),
        });

        if (cancelled) return;

        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setCalcResult(data);
          }
        } else {
          const err = await res.json().catch(() => ({}));
          if (!cancelled) {
            setErrorMsg(err.error || 'Failed to calculate leave days');
            setCalcResult(null);
          }
        }
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
        console.error('Calculation error:', err);
        setErrorMsg('Error connecting to leave calculation service');
      } finally {
        if (!cancelled) {
          setCalculating(false);
        }
      }
    };

    const timer = setTimeout(calculateDays, 250);
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [employeeId, leaveTypeId, fromDate, toDate, isHalfDay, halfDayType, isHourly, requestedHours, isOpen]);

  const selectedType = leaveTypesList.find((t) => t.id === leaveTypeId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId || !leaveTypeId || !fromDate || !toDate || !reason.trim()) {
      setErrorMsg('Please fill in all mandatory fields');
      return;
    }

    if (calculating) {
      setErrorMsg('Please wait for leave calendar calculation to complete.');
      return;
    }

    if (!calcResult) {
      setErrorMsg('Leave calculation has not completed. Please verify your selected dates.');
      return;
    }

    if (calcResult?.hasOverlap) {
      setErrorMsg(
        calcResult.overlapErrorMessage ||
          'Cannot submit: Employee already has an active or pending leave on the selected date(s). Duplicate leaves on the same date are prohibited.'
      );
      return;
    }

    if (calcResult?.hasAttendanceConflict) {
      setErrorMsg(
        calcResult.attendanceConflictMessage ||
          'Cannot submit: Attendance is already marked on one or more selected dates. As per standard HR rules, leave and attendance are mutually exclusive.'
      );
      return;
    }

    if (!calcResult.isBalanceSufficient) {
      setErrorMsg('Cannot submit: Insufficient leave balance.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await authFetch('/api/leave/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId,
          leaveTypeId,
          leaveYearId: activeYear?.id,
          fromDate,
          toDate,
          isHalfDay,
          halfDayType: isHalfDay ? halfDayType : 'NONE',
          isHourly,
          startTime: isHourly ? startTime : null,
          endTime: isHourly ? endTime : null,
          requestedHours: isHourly ? requestedHours : null,
          reason,
          contactDuringLeave,
          addressDuringLeave,
          supportingDocumentUrl: supportingDocumentUrl || null,
          supportingDocumentName: supportingDocumentName || null,
        }),
      });

      if (res.ok) {
        resetFormState();
        onSuccess();
        onClose();
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorMsg(err.error || 'Failed to submit leave application');
      }
    } catch (err: any) {
      console.error('Submission error:', err);
      setErrorMsg('Error submitting application');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    resetFormState();
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Apply for Leave" maxWidth="3xl">
      <form onSubmit={handleSubmit} className="space-y-5 text-sm text-slate-700">
        {errorMsg && (
          <div className="flex items-center gap-2 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Employee & Leave Type Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Employee <span className="text-rose-500">*</span>
            </label>
            <EmployeeSearchSelect
              employees={employeesList}
              value={employeeId}
              onChange={(val) => {
                setErrorMsg(null);
                setCalcResult(null);
                setEmployeeId(val);
              }}
              placeholder="Search employee by ID or name..."
              size="sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Leave Type <span className="text-rose-500">*</span>
            </label>
            <select
              value={leaveTypeId}
              onChange={(e) => {
                setLeaveTypeId(e.target.value);
                const t = leaveTypesList.find((x) => x.id === e.target.value);
                if (t && !t.halfDayAllowed) {
                  setIsHalfDay(false);
                  setHalfDayType('NONE');
                }
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-xs bg-white"
              required
            >
              <option value="">Select Type...</option>
              {leaveTypesList.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.leaveName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Live Balance Summary Bar */}
        {calcResult && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-4 text-xs">
              <div>
                <span className="text-slate-500">Available Balance:</span>{' '}
                <span className="font-bold text-slate-900">{calcResult.availableBalance} days</span>
              </div>
              <div className="h-4 w-px bg-slate-300" />
              <div>
                <span className="text-slate-500">Working Days Deducted:</span>{' '}
                <span className="font-bold text-blue-700">{calcResult.workingDaysDeducted} days</span>
              </div>
              <div className="h-4 w-px bg-slate-300" />
              <div>
                <span className="text-slate-500">Net Remaining:</span>{' '}
                <span
                  className={`font-bold ${
                    calcResult.availableBalance - calcResult.workingDaysDeducted < 0
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                  }`}
                >
                  {(calcResult.availableBalance - calcResult.workingDaysDeducted).toFixed(2)} days
                </span>
              </div>
            </div>

            {calcResult.isBalanceSufficient ? (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                <CheckCircle className="w-3.5 h-3.5" /> Sufficient
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                <AlertTriangle className="w-3.5 h-3.5" /> Insufficient
              </span>
            )}
          </div>
        )}

        {/* Date Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              From Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                if (e.target.value > toDate) setToDate(e.target.value);
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-xs"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              To Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={toDate}
              min={fromDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-xs"
              required
            />
          </div>
        </div>

        {/* Half Day or Hourly Checkbox */}
        {(selectedType?.halfDayAllowed || selectedType?.hourlyLeaveAllowed) && (
        <div className="flex flex-wrap items-center gap-6 p-3 bg-slate-50 rounded-lg border border-slate-200">
          {selectedType?.halfDayAllowed && (
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium">
                <input
                  type="checkbox"
                  checked={isHalfDay}
                  onChange={(e) => {
                    setIsHalfDay(e.target.checked);
                    if (e.target.checked) {
                      setHalfDayType('FIRST_HALF');
                      setIsHourly(false);
                    } else {
                      setHalfDayType('NONE');
                    }
                  }}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Half Day Leave
              </label>

              {isHalfDay && (
                <div className="flex items-center gap-2 text-xs">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name="halfDayChoice"
                      value="FIRST_HALF"
                      checked={halfDayType === 'FIRST_HALF'}
                      onChange={() => setHalfDayType('FIRST_HALF')}
                    />
                    First Half
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name="halfDayChoice"
                      value="SECOND_HALF"
                      checked={halfDayType === 'SECOND_HALF'}
                      onChange={() => setHalfDayType('SECOND_HALF')}
                    />
                    Second Half
                  </label>
                </div>
              )}
            </div>
          )}

          {selectedType?.hourlyLeaveAllowed && (
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium">
                <input
                  type="checkbox"
                  checked={isHourly}
                  onChange={(e) => {
                    setIsHourly(e.target.checked);
                    if (e.target.checked) {
                      setIsHalfDay(false);
                      setHalfDayType('NONE');
                    }
                  }}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Hourly Leave
              </label>

              {isHourly && (
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="px-2 py-1 border border-slate-300 rounded text-xs"
                  />
                  <span className="text-xs text-slate-500">to</span>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="px-2 py-1 border border-slate-300 rounded text-xs"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="8"
                    value={requestedHours}
                    onChange={(e) => setRequestedHours(e.target.value)}
                    className="w-16 px-2 py-1 border border-slate-300 rounded text-xs"
                    placeholder="Hours"
                  />
                  <span className="text-xs text-slate-500">hrs</span>
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {/* Itemized Calendar Days Breakdown */}
        {calcResult?.days?.length > 0 && (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 flex justify-between items-center">
              <span>Calendar Day Breakdown ({calcResult.days.length} Total Days)</span>
              <span className="text-blue-700 font-bold">{calcResult.workingDaysDeducted} Net Leave Days</span>
            </div>
            <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 text-xs">
              {calcResult.days.map((d: any, idx: number) => (
                <div key={idx} className="px-3 py-1.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-600">{d.leaveDate}</span>
                    {d.dayType === 'HOLIDAY' && (
                      <span className="bg-purple-100 text-purple-700 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Holiday: {d.holidayOrOffReason}
                      </span>
                    )}
                    {d.dayType === 'WEEKLY_OFF' && (
                      <span className="bg-amber-100 text-amber-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Weekly Off
                      </span>
                    )}
                    {d.dayType === 'SANDWICH_HOLIDAY' && (
                      <span className="bg-rose-100 text-rose-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        {d.holidayOrOffReason || 'Holiday (Sandwich Rule)'} (1.0d)
                      </span>
                    )}
                    {d.dayType === 'SANDWICH_WEEKLY_OFF' && (
                      <span className="bg-rose-100 text-rose-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        {d.holidayOrOffReason || 'Weekly Off (Sandwich Rule)'} (1.0d)
                      </span>
                    )}
                    {d.dayType === 'HALF_DAY_FIRST' && (
                      <span className="bg-blue-100 text-blue-700 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        First Half (0.5d)
                      </span>
                    )}
                    {d.dayType === 'HALF_DAY_SECOND' && (
                      <span className="bg-blue-100 text-blue-700 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Second Half (0.5d)
                      </span>
                    )}
                    {d.dayType === 'FULL_DAY' && (
                      <span className="bg-emerald-100 text-emerald-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Working Day (1.0d)
                      </span>
                    )}
                  </div>
                  <span className={`font-semibold ${d.isCounted ? 'text-slate-800' : 'text-slate-400 line-through'}`}>
                    {d.leaveUnits} day
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Overlap Alert */}
        {calcResult?.hasOverlap && (
          <div className="p-3.5 bg-rose-50 border-2 border-rose-300 rounded-xl text-rose-900 text-xs space-y-2 shadow-xs">
            <div className="flex items-center gap-2 font-bold text-rose-700 text-sm">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>Duplicate Leave Violation: Date Already Booked</span>
            </div>
            <p className="text-rose-800 leading-relaxed">
              An employee cannot have multiple leave applications for the same date. The requested leave conflicts with existing active/pending applications:
            </p>
            <div className="space-y-1 bg-white/80 p-2.5 rounded-lg border border-rose-200">
              {calcResult.overlapDetails.map((ov: any, i: number) => (
                <div key={i} className="flex items-start gap-2 text-rose-900 font-medium">
                  <span className="text-rose-600 font-bold">•</span>
                  <div>
                    <span className="font-bold">{ov.date}</span>: Already applied under{' '}
                    <strong className="font-mono text-rose-700">{ov.applicationNumber}</strong> ({ov.leaveType}) —{' '}
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      {formatStatusLabel(ov.status)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-rose-600 font-semibold">
              Please change the dates, select another day, or withdraw the previous application before reapplying.
            </p>
          </div>
        )}

        {/* Attendance Conflict Alert */}
        {calcResult?.hasAttendanceConflict && (
          <div className="p-3.5 bg-amber-50 border-2 border-amber-300 rounded-xl text-amber-900 text-xs space-y-2 shadow-xs">
            <div className="flex items-center gap-2 font-bold text-amber-800 text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <span>Attendance Conflict: Attendance Already Marked</span>
            </div>
            <p className="text-amber-800 leading-relaxed">
              As per standard HR policy, attendance and leave are mutually exclusive. Attendance is already recorded on one or more selected dates:
            </p>
            <div className="space-y-1 bg-white/80 p-2.5 rounded-lg border border-amber-200">
              {calcResult.attendanceConflictDates?.map((conf: string, i: number) => (
                <div key={i} className="flex items-start gap-2 text-amber-900 font-medium">
                  <span className="text-amber-600 font-bold">•</span>
                  <span className="font-semibold">{conf}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-amber-700 font-semibold">
              Please clear or regularize the marked attendance first before applying for leave on these dates.
            </p>
          </div>
        )}

        {/* Reason */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Reason for Leave <span className="text-rose-500">*</span>
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-xs"
            placeholder="Please provide clear justification for absence..."
            required
          />
        </div>

        {/* Emergency Contact & Address */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Contact Phone</label>
            <input
              type="text"
              value={contactDuringLeave}
              onChange={(e) => setContactDuringLeave(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-xs"
              placeholder="+92 300 1234567"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Station / Address During Leave</label>
            <input
              type="text"
              value={addressDuringLeave}
              onChange={(e) => setAddressDuringLeave(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-xs"
              placeholder="City, Destination or Address"
            />
          </div>
        </div>

        {/* Supporting Document / Medical Certificate Attachment */}
        <div>
          <DocumentAttachmentField
            label={`Supporting Document / Medical Certificate ${selectedType?.medicalDocumentRequired ? '*' : '(Optional)'}`}
            helperText={
              selectedType?.medicalDocumentRequired
                ? 'A valid medical certificate is mandatory for this leave type (PDF, JPG, PNG, DOCX, XLSX)'
                : 'Upload doctor certificate, duty slip, travel ticket, or supporting proof if applicable'
            }
            moduleName="leaves"
            required={selectedType?.medicalDocumentRequired}
            value={
              supportingDocumentUrl
                ? { name: supportingDocumentName || 'Supporting_Document', url: supportingDocumentUrl }
                : null
            }
            onChange={(doc) => {
              if (doc) {
                setSupportingDocumentUrl(doc.url);
                setSupportingDocumentName(doc.name);
              } else {
                setSupportingDocumentUrl('');
                setSupportingDocumentName('');
              }
            }}
          />
        </div>

        {/* Buttons */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              submitting ||
              calculating ||
              !calcResult ||
              !calcResult.isBalanceSufficient ||
              Boolean(calcResult?.hasOverlap)
            }
            className={`px-5 py-2 rounded-lg text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5 ${
              calcResult?.hasOverlap
                ? 'bg-rose-600 text-white opacity-80 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white cursor-pointer disabled:cursor-not-allowed'
            }`}
          >
            {submitting ? (
              'Submitting Application...'
            ) : calculating ? (
              'Verifying Dates & Balances...'
            ) : calcResult?.hasOverlap ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5" /> Date Overlap Conflict
              </>
            ) : (
              'Submit Application'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};
