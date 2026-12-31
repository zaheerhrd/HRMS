import React, { useState, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Users,
  Video,
  Filter,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingSession } from '../../types/training.ts';

export const TrainingCalendarView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date(2026, 9, 1)); // Oct 2026
  const [selectedDate, setSelectedDate] = useState<string>('2026-10-15');
  const [isLoading, setIsLoading] = useState(true);

  const loadSessions = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const res = await authFetch(`/api/training/sessions${compParam}`);
      if (res.ok) {
        setSessions(await res.json());
      }
    } catch (err) {
      console.error('Failed to load sessions for calendar:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, [currentCompany]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDayIndex = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  // Map dates to sessions
  const getSessionsForDate = (dateStr: string) => {
    return sessions.filter((s) => {
      return dateStr >= s.startDate && dateStr <= s.endDate;
    });
  };

  const selectedDaySessions = selectedDate ? getSessionsForDate(selectedDate) : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-indigo-600" />
            Training Calendar & Cohort Schedules
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Visual month planner of ongoing and scheduled classroom and virtual batches.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold text-slate-800 min-w-[120px] text-center">
            {monthNames[month]} {year}
          </span>
          <button
            onClick={nextMonth}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Calendar Grid */}
        <div className="lg:col-span-8 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs">
          {/* Days of Week */}
          <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs text-slate-400 mb-2">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          {/* Days Cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {/* Empty cells before month start */}
            {Array.from({ length: firstDayIndex }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[85px] p-1 bg-slate-50/50 rounded-xl" />
            ))}

            {/* Days in Month */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const daySessions = getSessionsForDate(dateStr);
              const isSelected = selectedDate === dateStr;

              return (
                <div
                  key={`day-${dayNum}`}
                  onClick={() => setSelectedDate(dateStr)}
                  className={`min-h-[85px] p-2 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/30 ring-2 ring-indigo-500/20 shadow-xs'
                      : daySessions.length > 0
                      ? 'border-indigo-200 bg-indigo-50/10 hover:border-indigo-400'
                      : 'border-slate-100 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-bold ${
                        isSelected
                          ? 'text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded-full'
                          : 'text-slate-700'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {daySessions.length > 0 && (
                      <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                    )}
                  </div>

                  <div className="space-y-1 mt-1">
                    {daySessions.slice(0, 2).map((s) => (
                      <div
                        key={s.id}
                        className={`px-1.5 py-0.5 rounded text-[10px] truncate font-medium ${
                          s.deliveryMode === 'VIRTUAL'
                            ? 'bg-blue-100/80 text-blue-800'
                            : 'bg-emerald-100/80 text-emerald-800'
                        }`}
                      >
                        {s.batchNumber}
                      </div>
                    ))}
                    {daySessions.length > 2 && (
                      <span className="text-[9px] font-bold text-slate-400">
                        +{daySessions.length - 2} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Date Detail Panel */}
        <div className="lg:col-span-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
          <div>
            <div className="text-xs font-semibold uppercase text-indigo-600 tracking-wider">
              Selected Date
            </div>
            <h3 className="text-base font-bold text-slate-900 mt-0.5">
              {new Date(selectedDate + 'T00:00:00').toLocaleDateString(undefined, {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </h3>
          </div>

          {selectedDaySessions.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <CalendarIcon className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              <p className="text-xs">No training sessions scheduled on this date.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedDaySessions.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-200 text-slate-800">
                      {s.batchNumber}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                      {s.deliveryMode}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900">{s.sessionTitle}</h4>

                  <div className="space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {s.dailyStartTime} - {s.dailyEndTime} ({s.totalDurationHours} hrs total)
                      </span>
                    </div>

                    {s.deliveryMode === 'VIRTUAL' ? (
                      <div className="flex items-center gap-1.5 text-blue-700">
                        <Video className="w-3.5 h-3.5" />
                        <span className="truncate">Virtual Meet Link</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        <span>{s.venueName || 'Main Facility'}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 text-slate-600">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {s.enrolledCount} / {s.maxCapacity} seats enrolled
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
