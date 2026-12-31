import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveType } from '../../types/leave.ts';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Filter,
  User,
  Building2,
  Clock,
  Sparkles,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const LeaveCalendarView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [currentDate, setCurrentDate] = useState(new Date());
  const [calendarData, setCalendarData] = useState<{ leaves: any[]; holidays: any[] }>({ leaves: [], holidays: [] });
  const [leaveTypesList, setLeaveTypesList] = useState<LeaveType[]>([]);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'GRID' | 'LIST'>('GRID');

  // Month boundary calculations
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1);
  const lastDayOfMonth = new Date(year, month + 1, 0);

  const startDateStr = new Date(year, month, 1).toISOString().split('T')[0];
  const endDateStr = new Date(year, month + 1, 0).toISOString().split('T')[0];

  const fetchCalendar = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `companyId=${selectedCompany.id}&` : '';
      const deptParam = selectedDept ? `departmentId=${selectedDept}&` : '';
      const typeParam = selectedType ? `leaveTypeId=${selectedType}&` : '';

      const [calRes, typesRes, deptRes] = await Promise.all([
        authFetch(`/api/leave/calendar?${compParam}${deptParam}${typeParam}startDate=${startDateStr}&endDate=${endDateStr}`),
        authFetch(`/api/leave/types?${compParam}`),
        authFetch(`/api/departments?${compParam}`),
      ]);

      if (calRes.ok) {
        const data = await calRes.json();
        setCalendarData(data);
      }
      if (typesRes.ok) {
        const data = await typesRes.json();
        setLeaveTypesList(data.leaveTypes || []);
      }
      if (deptRes.ok) {
        const data = await deptRes.json();
        setDepartmentsList(data.departments || data || []);
      }
    } catch (err) {
      console.error('Error fetching leave calendar:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendar();
  }, [selectedCompany, currentDate, selectedDept, selectedType]);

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

  // Build grid days
  const startingDayOfWeek = firstDayOfMonth.getDay(); // 0 is Sunday
  const totalDays = lastDayOfMonth.getDate();

  const daysArray = [];
  // Empty padding for previous month
  for (let i = 0; i < startingDayOfWeek; i++) {
    daysArray.push(null);
  }
  // Days of current month
  for (let day = 1; day <= totalDays; day++) {
    const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayLeaves = calendarData.leaves.filter((l) => l.date === dStr);
    const dayHolidays = calendarData.holidays.filter((h) => h.date === dStr);
    const isWeekend = new Date(year, month, day).getDay() === 0; // Sunday

    daysArray.push({
      dayNumber: day,
      dateStr: dStr,
      leaves: dayLeaves,
      holidays: dayHolidays,
      isWeekend,
    });
  }

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Leave & Absence Calendar</h2>
          <p className="text-xs text-slate-500">
            Visual department schedules, employee leaves, gazetted public holidays, and weekly off days.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white font-medium focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Departments</option>
            {departmentsList.map((d) => (
              <option key={d.id} value={d.id}>
                {d.departmentName}
              </option>
            ))}
          </select>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white font-medium focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Leave Types</option>
            {leaveTypesList.map((t) => (
              <option key={t.id} value={t.id}>
                {t.leaveName} ({t.leaveCode})
              </option>
            ))}
          </select>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs">
            <button
              onClick={() => setViewMode('GRID')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                viewMode === 'GRID' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Grid
            </button>
            <button
              onClick={() => setViewMode('LIST')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                viewMode === 'LIST' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Agenda
            </button>
          </div>
        </div>
      </div>

      {/* Month Navigation Card */}
      <div className="bg-white px-5 py-3 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
        <button
          onClick={prevMonth}
          className="p-2 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" /> Previous
        </button>

        <div className="text-center">
          <h3 className="text-base font-bold text-slate-900">
            {monthNames[month]} {year}
          </h3>
          <span className="text-[11px] text-slate-400">
            {calendarData.leaves.length} approved/pending leaves • {calendarData.holidays.length} holidays
          </span>
        </div>

        <button
          onClick={nextMonth}
          className="p-2 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
        >
          Next <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Grid View */}
      {viewMode === 'GRID' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="grid grid-cols-7 bg-slate-50 text-slate-500 font-semibold text-center py-2.5 text-xs border-b border-slate-200">
            <span className="text-rose-600">Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-100 min-h-[500px]">
            {daysArray.map((cell, idx) => {
              if (!cell) {
                return <div key={idx} className="bg-slate-50/50 min-h-[90px]" />;
              }

              const isToday = cell.dateStr === new Date().toISOString().split('T')[0];

              return (
                <div
                  key={idx}
                  className={`p-2 min-h-[90px] transition-colors ${
                    isToday
                      ? 'bg-blue-50/40 ring-1 ring-blue-400/50'
                      : cell.isWeekend
                      ? 'bg-slate-50/30'
                      : 'bg-white hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full ${
                        isToday
                          ? 'bg-blue-600 text-white shadow-xs'
                          : cell.isWeekend
                          ? 'text-rose-600'
                          : 'text-slate-800'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {cell.holidays.length > 0 && (
                      <span className="text-[9px] bg-purple-100 text-purple-800 font-bold px-1.5 py-0.5 rounded truncate max-w-[80px]" title={cell.holidays[0].holidayName}>
                        Holiday
                      </span>
                    )}
                  </div>

                  {/* Holidays Banner */}
                  {cell.holidays.map((h: any, i: number) => (
                    <div
                      key={i}
                      className="text-[10px] bg-purple-50 text-purple-700 font-semibold px-1.5 py-0.5 rounded mb-1 border border-purple-200 truncate"
                      title={h.holidayName}
                    >
                      🎉 {h.holidayName}
                    </div>
                  ))}

                  {/* Leaves Chips */}
                  <div className="space-y-1">
                    {cell.leaves.map((l: any, i: number) => (
                      <div
                        key={i}
                        className="text-[10px] font-semibold text-white px-1.5 py-0.5 rounded truncate shadow-xs flex items-center justify-between"
                        style={{ backgroundColor: l.colorCode || '#2563EB' }}
                        title={`${l.employeeName} (${l.leaveTypeName}) - ${l.leaveUnits}d`}
                      >
                        <span className="truncate">{l.employeeName}</span>
                        <span className="text-[9px] opacity-80 shrink-0">{l.leaveTypeCode}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Agenda List View */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden text-xs">
          {calendarData.leaves.length === 0 && calendarData.holidays.length === 0 ? (
            <div className="p-12 text-center text-slate-400">No scheduled leaves or holidays for this month.</div>
          ) : (
            [...calendarData.leaves]
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((item, idx) => (
                <div key={idx} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-12 text-center">
                      <span className="text-base font-bold text-slate-800 font-mono block">
                        {item.date.split('-')[2]}
                      </span>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">
                        {monthNames[parseInt(item.date.split('-')[1]) - 1].substring(0, 3)}
                      </span>
                    </div>

                    <div className="h-8 w-px bg-slate-200" />

                    <div>
                      <div className="font-bold text-slate-900 text-sm">{item.employeeName}</div>
                      <div className="text-slate-500 text-xs">
                        {item.leaveTypeName} • {item.departmentName}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className="px-2.5 py-0.5 rounded text-[11px] font-semibold text-white"
                      style={{ backgroundColor: item.colorCode || '#2563EB' }}
                    >
                      {item.leaveUnits} day ({formatStatusLabel(item.dayType)})
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${
                        item.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {formatStatusLabel(item.status)}
                    </span>
                  </div>
                </div>
              ))
          )}
        </div>
      )}
    </div>
  );
};
