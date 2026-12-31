import React, { useState, useEffect } from 'react';
import { WorkCalendar, Holiday, Location } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { Calendar, Plus, Trash2 } from 'lucide-react';
import { SharedStandardsBanner } from './SharedStandardsBanner.tsx';

export const CalendarMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [calendars, setCalendars] = useState<WorkCalendar[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedCalendar, setSelectedCalendar] = useState<WorkCalendar | null>(null);
  const [holidays, setHolidays] = useState<Holiday[]>([]);

  const [loading, setLoading] = useState(false);
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState(false);

  // New Calendar Form
  const [calFormData, setCalFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    locationId: '',
    calendarCode: 'CAL-2026',
    calendarName: 'Corporate Annual Calendar 2026',
    calendarYear: 2026,
    effectiveFrom: '2026-01-01',
    effectiveTo: '2026-12-31',
  });

  // New Holiday Form
  const [holidayFormData, setHolidayFormData] = useState({
    holidayName: '',
    holidayType: 'Public' as Holiday['holidayType'],
    holidayDate: '2026-05-01',
    isOptional: false,
    description: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchCalendars = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/calendars?companyId=${selectedCompanyId}`
        : '/api/calendars';
      const res = await authFetch(url);
      if (res.ok) {
        const data: WorkCalendar[] = await res.json();
        setCalendars(data);
        if (data.length > 0 && !selectedCalendar) {
          selectCalendarAndFetchHolidays(data[0]);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const selectCalendarAndFetchHolidays = async (cal: WorkCalendar) => {
    setSelectedCalendar(cal);
    try {
      const res = await authFetch(`/api/calendars/${cal.id}/holidays`);
      if (res.ok) setHolidays(await res.json());
    } catch (err) {
      console.error(err);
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

  useEffect(() => {
    fetchCalendars();
    fetchLocations();
    if (selectedCompanyId) {
      setCalFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const handleCreateCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    try {
      setSubmitting(true);
      const res = await authFetch('/api/calendars', {
        method: 'POST',
        body: JSON.stringify(calFormData),
      });

      if (res.ok) {
        const newCal = await res.json();
        await fetchCalendars();
        selectCalendarAndFetchHolidays(newCal);
        setIsCalendarModalOpen(false);
      } else {
        const err = await res.json();
        setFormError(err.error || 'Failed to create calendar');
      }
    } catch (err: any) {
      setFormError(err.message || 'Error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCalendar) return;
    setFormError('');

    try {
      setSubmitting(true);
      const res = await authFetch(`/api/calendars/${selectedCalendar.id}/holidays`, {
        method: 'POST',
        body: JSON.stringify(holidayFormData),
      });

      if (res.ok) {
        selectCalendarAndFetchHolidays(selectedCalendar);
        setIsHolidayModalOpen(false);
        setHolidayFormData({
          holidayName: '',
          holidayType: 'Public',
          holidayDate: '2026-05-01',
          isOptional: false,
          description: '',
        });
      } else {
        const err = await res.json();
        setFormError(err.error || 'Failed to add holiday');
      }
    } catch (err: any) {
      setFormError(err.message || 'Error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteHoliday = async (hId: string) => {
    if (!confirm('Are you sure you want to remove this scheduled holiday?')) return;
    try {
      const res = await authFetch(`/api/holidays/${hId}`, { method: 'DELETE' });
      if (res.ok && selectedCalendar) {
        selectCalendarAndFetchHolidays(selectedCalendar);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const calendarColumns: Column<WorkCalendar>[] = [
    {
      key: 'calendarCode',
      header: 'Code / Year',
      render: (c) => (
        <span className="font-mono text-xs font-semibold text-slate-900">
          {c.calendarCode} ({c.calendarYear})
        </span>
      ),
      width: '140px',
    },
    {
      key: 'calendarName',
      header: 'Calendar Name',
      render: (c) => (
        <div>
          <div className="font-semibold text-slate-900">{c.calendarName}</div>
          <div className="text-xs text-slate-500">{c.companyName || '🌐 All Companies (Shared Standard)'}</div>
        </div>
      ),
    },
    {
      key: 'locationName',
      header: 'Scope',
      render: (c) => <span className="text-xs text-slate-600">{c.locationName || 'All Plant Locations'}</span>,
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
          fetchCalendars();
          fetchLocations();
        }}
        entityName="Work Calendars & Holidays"
      />

      <DataTable
        title="HR Calendars & Working Day Schedules"
        subtitle="Manage working days, plant-specific holiday calendars, and weekly off rules for Attendance, Leave, and Payroll integration."
        data={calendars}
        columns={calendarColumns}
        onAddNew={() => setIsCalendarModalOpen(true)}
        addNewLabel="Create Calendar"
        onView={(cal) => selectCalendarAndFetchHolidays(cal)}
        loading={loading}
        onRefresh={fetchCalendars}
        searchPlaceholder="Search calendars..."
      />

      {/* Selected Calendar Holiday Ledger */}
      {selectedCalendar && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {selectedCalendar.calendarName} ({selectedCalendar.calendarYear})
                </h3>
                <p className="text-xs text-slate-500">
                  Configured public, company, and regional holidays for this annual schedule.
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsHolidayModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Holiday
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Holiday Date</th>
                  <th className="px-6 py-3">Occasion / Holiday Name</th>
                  <th className="px-6 py-3">Type</th>
                  <th className="px-6 py-3">Optional</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {holidays.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-400 text-sm">
                      No holidays scheduled yet for this calendar.
                    </td>
                  </tr>
                ) : (
                  holidays.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-6 py-3 font-mono font-medium text-slate-900 text-xs">
                        {h.holidayDate}
                      </td>
                      <td className="px-6 py-3">
                        <div className="font-semibold text-slate-900">{h.holidayName}</div>
                        {h.description && <div className="text-xs text-slate-400">{h.description}</div>}
                      </td>
                      <td className="px-6 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold ${
                            h.holidayType === 'Public'
                              ? 'bg-emerald-50 text-emerald-700'
                              : h.holidayType === 'Company'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {h.holidayType}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-xs text-slate-500">
                        {h.isOptional ? 'Optional / Restricted' : 'Mandatory'}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <button
                          onClick={() => handleDeleteHoliday(h.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                          title="Remove Holiday"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Calendar Modal */}
      <Modal
        isOpen={isCalendarModalOpen}
        onClose={() => setIsCalendarModalOpen(false)}
        title="Initialize Annual Work Calendar"
        subtitle="Work calendars establish working day baselines and standard weekly offs."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateCalendar} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {formError}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company Scope</label>
              <select
                value={calFormData.companyId || ''}
                onChange={(e) => setCalFormData({ ...calFormData, companyId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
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
                value={calFormData.locationId}
                onChange={(e) => setCalFormData({ ...calFormData, locationId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">All Company Facilities</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.locationName}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Calendar Code</label>
                <input
                  type="text"
                  value={calFormData.calendarCode}
                  onChange={(e) => setCalFormData({ ...calFormData, calendarCode: e.target.value.toUpperCase() })}
                  placeholder="e.g. CAL-2026"
                  className="w-full text-sm uppercase font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Calendar Year</label>
                <input
                  type="number"
                  min={2020}
                  max={2050}
                  value={calFormData.calendarYear}
                  onChange={(e) => setCalFormData({ ...calFormData, calendarYear: Number(e.target.value) })}
                  className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Calendar Name</label>
              <input
                type="text"
                value={calFormData.calendarName}
                onChange={(e) => setCalFormData({ ...calFormData, calendarName: e.target.value })}
                placeholder="e.g. Standard Plant Operating Schedule 2026"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Effective From</label>
                <input
                  type="date"
                  value={calFormData.effectiveFrom}
                  onChange={(e) => setCalFormData({ ...calFormData, effectiveFrom: e.target.value })}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Effective To</label>
                <input
                  type="date"
                  value={calFormData.effectiveTo}
                  onChange={(e) => setCalFormData({ ...calFormData, effectiveTo: e.target.value })}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsCalendarModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Calendar'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Holiday Modal */}
      <Modal
        isOpen={isHolidayModalOpen}
        onClose={() => setIsHolidayModalOpen(false)}
        title={`Add Holiday to ${selectedCalendar?.calendarName}`}
        subtitle="Holidays are configurable and can be Public, Company, Plant, or Special."
        maxWidth="md"
      >
        <form onSubmit={handleAddHoliday} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {formError}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Holiday Name</label>
              <input
                type="text"
                value={holidayFormData.holidayName}
                onChange={(e) => setHolidayFormData({ ...holidayFormData, holidayName: e.target.value })}
                placeholder="e.g. Independence Day, Annual Plant Shutdown"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Holiday Date</label>
                <input
                  type="date"
                  value={holidayFormData.holidayDate}
                  onChange={(e) => setHolidayFormData({ ...holidayFormData, holidayDate: e.target.value })}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
                <select
                  value={holidayFormData.holidayType}
                  onChange={(e) => setHolidayFormData({ ...holidayFormData, holidayType: e.target.value as any })}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="Public">Public Holiday</option>
                  <option value="Company">Company Holiday</option>
                  <option value="Plant">Plant Holiday</option>
                  <option value="Special Working Day">Special Working Day</option>
                  <option value="Special Holiday">Special Holiday</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Notes</label>
              <textarea
                rows={2}
                value={holidayFormData.description}
                onChange={(e) => setHolidayFormData({ ...holidayFormData, description: e.target.value })}
                placeholder="Gazetted notification or internal memo notes..."
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="isOptional"
                checked={holidayFormData.isOptional}
                onChange={(e) => setHolidayFormData({ ...holidayFormData, isOptional: e.target.checked })}
                className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
              />
              <label htmlFor="isOptional" className="text-xs font-medium text-slate-700 cursor-pointer">
                Optional / Restricted Holiday (Employee may choose from pool)
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsHolidayModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Add Holiday'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
