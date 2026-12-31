import React, { useState, useEffect } from 'react';
import {
  CalendarCheck,
  Calendar,
  Clock,
  MapPin,
  Video,
  Users,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Search,
  Filter,
  RefreshCw,
  QrCode,
  Sparkles,
  ExternalLink,
  Plus,
  Eye,
  Edit,
  Trash2,
  Download,
  AlertTriangle,
  FileSpreadsheet,
  UserCheck,
  Ticket,
  Star,
  Layers,
  Building,
  Check,
  X,
  Send,
  AlertCircle,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type {
  EventItem,
  EventStats,
  EventCategory,
  EventType,
  EventStatus,
  EventInvitationItem,
  EventRegistrationItem,
  EventAttendanceItem,
  EventFeedbackItem,
  EventAttendanceStatus,
} from '../../types/event.ts';
import { EventCreateModal } from './EventCreateModal.tsx';
import { exportTableToPDF } from '../../utils/pdfExport.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EventManagementTab: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  // State
  const [events, setEvents] = useState<EventItem[]>([]);
  const [stats, setStats] = useState<EventStats>({
    totalEvents: 0,
    draftCount: 0,
    upcomingCount: 0,
    activeCount: 0,
    completedCount: 0,
    cancelledCount: 0,
    totalInvitations: 0,
    totalAccepted: 0,
    totalDeclined: 0,
    totalPending: 0,
    totalRegistrations: 0,
    totalAttendance: 0,
  });

  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [eventTypeFilter, setEventTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');

  // Master Data
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);

  // Create / Edit Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);

  // Action Modals State
  const [selectedDetailsItem, setSelectedDetailsItem] = useState<EventItem | null>(null);
  const [rosterEvent, setRosterEvent] = useState<EventItem | null>(null);
  const [rosterData, setRosterData] = useState<{
    invitations: EventInvitationItem[];
    registrations: EventRegistrationItem[];
    attendance: EventAttendanceItem[];
    feedback: EventFeedbackItem[];
  } | null>(null);
  const [loadingRoster, setLoadingRoster] = useState(false);

  // Attendance Tracker Modal
  const [attendanceEvent, setAttendanceEvent] = useState<EventItem | null>(null);
  const [attendanceSubTab, setAttendanceSubTab] = useState<'manual' | 'qr' | 'bulk'>('manual');
  const [qrTicketInput, setQrTicketInput] = useState('');
  const [qrCheckInResult, setQrCheckInResult] = useState<any | null>(null);
  const [qrCheckInError, setQrCheckInError] = useState<string | null>(null);
  const [bulkEmpCodesInput, setBulkEmpCodesInput] = useState('');

  // Cancel Event Modal
  const [cancellingEvent, setCancellingEvent] = useState<EventItem | null>(null);
  const [cancellationReason, setCancellationReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  // Feedback Analytics Modal
  const [analyticsEvent, setAnalyticsEvent] = useState<EventItem | null>(null);

  // Toast alert
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Load Departments Master
  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const res = await authFetch('/api/departments');
        if (res.ok) {
          const data = await res.json();
          setDepartmentsList(Array.isArray(data) ? data : data.departments || []);
        }
      } catch (err) {
        console.warn('Failed to load departments:', err);
      }
    };
    fetchDepartments();
  }, []);

  // Fetch Events & Stats
  const fetchEventsData = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedCompanyId) params.set('companyId', selectedCompanyId);
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (eventTypeFilter !== 'ALL') params.set('eventType', eventTypeFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (departmentFilter !== 'ALL') params.set('departmentId', departmentFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const [listRes, statsRes] = await Promise.all([
        authFetch(`/api/events?${params.toString()}`),
        authFetch(`/api/events/stats${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ''}`),
      ]);

      if (listRes.ok) {
        const data = await listRes.json();
        setEvents(data.events || []);
      }
      if (statsRes.ok) {
        const sData = await statsRes.json();
        setStats(sData.stats);
      }
    } catch (err) {
      console.warn('Failed to fetch events data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEventsData();
  }, [selectedCompanyId, categoryFilter, eventTypeFilter, statusFilter, departmentFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchEventsData();
  };

  // Open Roster & Invitations Modal
  const openRosterModal = async (event: EventItem) => {
    try {
      setRosterEvent(event);
      setLoadingRoster(true);
      const res = await authFetch(`/api/events/${event.id}/roster`);
      if (res.ok) {
        const data = await res.json();
        setRosterData(data);
      }
    } catch (err) {
      console.warn('Failed to load roster:', err);
    } finally {
      setLoadingRoster(false);
    }
  };

  // Open Attendance Modal
  const openAttendanceModal = async (event: EventItem) => {
    setAttendanceEvent(event);
    setAttendanceSubTab('manual');
    setQrTicketInput('');
    setQrCheckInResult(null);
    setQrCheckInError(null);
    setBulkEmpCodesInput('');
    await openRosterModal(event);
  };

  // Mark Attendance Single
  const handleMarkAttendance = async (
    eventId: string,
    employeeId: string,
    attendanceStatus: EventAttendanceStatus
  ) => {
    try {
      const res = await authFetch(`/api/events/${eventId}/attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employeeId, attendanceStatus }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update attendance');
      }

      showToast(`Marked ${attendanceStatus} for attendee.`);
      if (rosterEvent) openRosterModal(rosterEvent);
      fetchEventsData();
    } catch (err: any) {
      showToast(err.message || 'Failed to update attendance', 'error');
    }
  };

  // Process QR Check-in
  const handleQrCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attendanceEvent || !qrTicketInput.trim()) return;

    try {
      setQrCheckInError(null);
      setQrCheckInResult(null);

      const res = await authFetch(`/api/events/${attendanceEvent.id}/checkin-qr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketCode: qrTicketInput.trim().toUpperCase() }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Check-in failed');
      }

      const data = await res.json();
      setQrCheckInResult(data);
      setQrTicketInput('');
      showToast(`Checked in: ${data.employeeName}`);
      fetchEventsData();
    } catch (err: any) {
      setQrCheckInError(err.message || 'Check-in failed');
    }
  };

  // Publish Event
  const handlePublishEvent = async (eventId: string) => {
    if (!confirm('Publish event and dispatch invitations to targeted audience?')) return;
    try {
      const res = await authFetch(`/api/events/${eventId}/publish`, { method: 'POST' });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to publish event');
      }
      showToast('Event published and invitations dispatched.');
      fetchEventsData();
    } catch (err: any) {
      showToast(err.message || 'Failed to publish event', 'error');
    }
  };

  // Cancel Event
  const handleCancelEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingEvent) return;

    try {
      setIsCancelling(true);
      const res = await authFetch(`/api/events/${cancellingEvent.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cancellationReason: cancellationReason.trim() }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to cancel event');
      }

      showToast('Event cancelled and cancellation notices dispatched.');
      setCancellingEvent(null);
      fetchEventsData();
    } catch (err: any) {
      showToast(err.message || 'Failed to cancel event', 'error');
    } finally {
      setIsCancelling(false);
    }
  };

  // Dispatch Reminder
  const handleSendReminder = async (eventId: string) => {
    try {
      const res = await authFetch(`/api/events/${eventId}/remind`, { method: 'POST' });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to send reminders');
      }
      showToast('Reminder notification dispatched to attendees.');
    } catch (err: any) {
      showToast(err.message || 'Failed to send reminders', 'error');
    }
  };

  // Export to Excel
  const handleExportExcel = async () => {
    try {
      const params = new URLSearchParams();
      if (selectedCompanyId) params.set('companyId', selectedCompanyId);
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);

      const res = await authFetch(`/api/events/export?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to export events register');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `HRMS_Events_Register_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      showToast('Excel report downloaded.');
    } catch (err: any) {
      showToast(err.message || 'Excel export failed', 'error');
    }
  };

  // Export to PDF
  const handleExportPDF = () => {
    try {
      exportTableToPDF({
        title: 'Company Events & Invitations Master Register',
        subtitle: 'Comprehensive Event Log, Roster Summary, and Attendance Participation Ledger',
        companyName: 'Packaging Industry HRMS',
        orientation: 'landscape',
        columns: [
          { header: 'Title', dataKey: 'title', width: 45 },
          { header: 'Category', dataKey: 'category', width: 30 },
          { header: 'Type', dataKey: 'type', width: 20 },
          { header: 'Date & Time', dataKey: 'dateTime', width: 35 },
          { header: 'Venue / Link', dataKey: 'venue', width: 35 },
          { header: 'Status', dataKey: 'status', width: 22 },
          { header: 'Invited', dataKey: 'invited', width: 15, align: 'right' },
          { header: 'Accepted', dataKey: 'accepted', width: 15, align: 'right' },
          { header: 'Attended', dataKey: 'attended', width: 15, align: 'right' },
        ],
        data: events.map((ev) => ({
          title: ev.title,
          category: ev.category.replace(/_/g, ' '),
          type: ev.eventType,
          dateTime: `${ev.eventDate} (${ev.startTime}-${ev.endTime})`,
          venue: ev.venue || ev.meetingPlatform || 'Online',
          status: ev.status,
          invited: ev.totalInvitedCount,
          accepted: ev.totalAcceptedCount,
          attended: ev.totalAttendedCount,
        })),
        summaryCards: [
          { label: 'Total Events', value: stats.totalEvents },
          { label: 'Upcoming / Scheduled', value: stats.upcomingCount },
          { label: 'Total Invitations', value: stats.totalInvitations },
          { label: 'Verified Attendance', value: stats.totalAttendance },
        ],
        filename: `HRMS_Events_Report_${new Date().toISOString().slice(0, 10)}.pdf`,
      });
      showToast('PDF summary report generated.');
    } catch (err: any) {
      showToast(err.message || 'PDF export failed', 'error');
    }
  };

  const getStatusBadge = (status: EventStatus) => {
    switch (status) {
      case 'DRAFT':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">Draft</span>;
      case 'SCHEDULED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">Scheduled</span>;
      case 'PUBLISHED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-200">Published</span>;
      case 'ACTIVE':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">Active / Live</span>;
      case 'COMPLETED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">Completed</span>;
      case 'CANCELLED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Cancelled</span>;
      default:
        return null;
    }
  };

  const formatCategory = (cat: EventCategory) => {
    return cat.split('_').map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ');
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-semibold ${
            toastMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMsg.type === 'success' ? <Check className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-rose-600" />}
            <span>{toastMsg.text}</span>
          </div>
          <button type="button" onClick={() => setToastMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Total Events</span>
            <CalendarCheck className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{stats.totalEvents}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">{stats.draftCount} drafts</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Upcoming / Scheduled</span>
            <Clock className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-blue-600 mt-2">{stats.upcomingCount}</div>
          <div className="text-[11px] text-blue-500 font-medium mt-0.5">Active invitations</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Total Invitations</span>
            <Users className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-indigo-600 mt-2">{stats.totalInvitations}</div>
          <div className="text-[11px] text-indigo-500 font-medium mt-0.5">Dispatched to employees</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Accepted RSVPs</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 mt-2">{stats.totalAccepted}</div>
          <div className="text-[11px] text-emerald-600 font-medium mt-0.5">{stats.totalDeclined} declined</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Confirmed Seats</span>
            <Ticket className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-600 mt-2">{stats.totalRegistrations}</div>
          <div className="text-[11px] text-amber-500 font-medium mt-0.5">Ticket passes issued</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Actual Attendance</span>
            <Sparkles className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-bold text-teal-700 mt-2">{stats.totalAttendance}</div>
          <div className="text-[11px] text-teal-600 font-medium mt-0.5">Verified check-ins</div>
        </div>
      </div>

      {/* Filter and Action Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by title, venue, or contact..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Categories</option>
            <option value="COMPANY_MEETING">Company Meeting</option>
            <option value="MANAGEMENT_MEETING">Management Meeting</option>
            <option value="TRAINING_WORKSHOP">Training / Workshop</option>
            <option value="SEMINAR_CONFERENCE">Seminar / Conference</option>
            <option value="EMPLOYEE_ENGAGEMENT">Employee Engagement</option>
            <option value="COMPANY_CELEBRATION">Company Celebration</option>
            <option value="SPORTS_RECREATION">Sports / Recreation</option>
            <option value="HEALTH_SAFETY">Health & Safety</option>
            <option value="RECOGNITION_AWARDS">Recognition / Awards</option>
            <option value="WELFARE_ACTIVITY">Welfare Activity</option>
            <option value="OTHER">Other</option>
          </select>

          <select
            value={eventTypeFilter}
            onChange={(e) => setEventTypeFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Types</option>
            <option value="PHYSICAL">Physical</option>
            <option value="ONLINE">Online</option>
            <option value="HYBRID">Hybrid</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="PUBLISHED">Published</option>
            <option value="ACTIVE">Active</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white max-w-[160px]"
          >
            <option value="ALL">All Departments</option>
            {departmentsList.map((d) => (
              <option key={d.id} value={d.id}>
                {d.departmentName}
              </option>
            ))}
          </select>
        </form>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingEvent(null);
              setShowCreateModal(true);
            }}
            className="px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Event</span>
          </button>

          <button
            type="button"
            onClick={fetchEventsData}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-rose-600" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Events Register Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-3.5 py-3">Event Title & Category</th>
                <th className="px-3.5 py-3">Date & Time</th>
                <th className="px-3.5 py-3">Type & Venue</th>
                <th className="px-3.5 py-3">Organizer Dept</th>
                <th className="px-3.5 py-3 text-center">Status</th>
                <th className="px-3.5 py-3 text-center">RSVP (Acc/Tot)</th>
                <th className="px-3.5 py-3 text-center">Registrations</th>
                <th className="px-3.5 py-3 text-center">Attended</th>
                <th className="px-3.5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-teal-600" />
                    <span>Loading events register...</span>
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                    No events found matching your filter criteria.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-3.5 py-3">
                      <div className="font-bold text-slate-900 max-w-[240px] truncate">{ev.title}</div>
                      <div className="text-[11px] text-slate-500">{formatCategory(ev.category)}</div>
                    </td>

                    <td className="px-3.5 py-3 whitespace-nowrap font-mono text-[11px] text-slate-600">
                      <div>{ev.eventDate}</div>
                      <div className="text-[10px] text-slate-400">
                        {ev.startTime} - {ev.endTime}
                      </div>
                    </td>

                    <td className="px-3.5 py-3">
                      <div className="font-semibold text-slate-800 text-[11px]">{formatStatusLabel(ev.eventType)}</div>
                      <div className="text-[10px] text-slate-500 truncate max-w-[160px]">
                        {ev.venue || ev.meetingPlatform || 'Online'}
                      </div>
                    </td>

                    <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">
                      {ev.organizerDepartmentName || <span className="text-slate-400 italic">HR Team</span>}
                    </td>

                    <td className="px-3.5 py-3 text-center whitespace-nowrap">{getStatusBadge(ev.status)}</td>

                    <td className="px-3.5 py-3 text-center whitespace-nowrap">
                      <span className="font-bold text-emerald-700">{ev.totalAcceptedCount}</span>
                      <span className="text-slate-400"> / {ev.totalInvitedCount}</span>
                    </td>

                    <td className="px-3.5 py-3 text-center whitespace-nowrap">
                      {ev.isRegistrationRequired ? (
                        <div>
                          <span className="font-bold text-amber-700">{ev.totalRegisteredCount}</span>
                          <span className="text-slate-400">
                            {ev.maxCapacity ? ` / ${ev.maxCapacity}` : ' (Open)'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic text-[11px]">N/A</span>
                      )}
                    </td>

                    <td className="px-3.5 py-3 text-center whitespace-nowrap font-bold text-teal-800">
                      {ev.totalAttendedCount}
                    </td>

                    <td className="px-3.5 py-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        {/* Publish if Draft */}
                        {ev.status === 'DRAFT' && (
                          <button
                            type="button"
                            onClick={() => handlePublishEvent(ev.id)}
                            title="Publish & Invite Employees"
                            className="p-1.5 text-teal-600 hover:bg-teal-50 rounded-lg cursor-pointer"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                        )}

                        {/* Roster & RSVPs */}
                        <button
                          type="button"
                          onClick={() => openRosterModal(ev)}
                          title="View Attendee Roster & RSVPs"
                          className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4" />
                        </button>

                        {/* Attendance Tracker */}
                        <button
                          type="button"
                          onClick={() => openAttendanceModal(ev)}
                          title="Record Attendance (Manual & QR Check-in)"
                          className="p-1.5 text-slate-600 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>

                        {/* Feedback Analytics */}
                        {ev.feedbackEnabled && (
                          <button
                            type="button"
                            onClick={() => {
                              setAnalyticsEvent(ev);
                              openRosterModal(ev);
                            }}
                            title="View Feedback & Rating Analytics"
                            className="p-1.5 text-slate-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Star className="w-4 h-4" />
                          </button>
                        )}

                        {/* Edit / Reschedule */}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEvent(ev);
                            setShowCreateModal(true);
                          }}
                          title="Edit or Reschedule Event"
                          className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        {/* Remind */}
                        {ev.status === 'PUBLISHED' && (
                          <button
                            type="button"
                            onClick={() => handleSendReminder(ev.id)}
                            title="Dispatch Reminder to Attendees"
                            className="p-1.5 text-slate-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Clock className="w-4 h-4" />
                          </button>
                        )}

                        {/* Cancel Event */}
                        {ev.status !== 'CANCELLED' && ev.status !== 'COMPLETED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancellingEvent(ev);
                              setCancellationReason('');
                            }}
                            title="Cancel Event"
                            className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: CREATE / EDIT EVENT */}
      {showCreateModal && (
        <EventCreateModal
          departments={departmentsList}
          editingEvent={editingEvent}
          onClose={() => {
            setShowCreateModal(false);
            setEditingEvent(null);
          }}
          onSubmitSuccess={() => {
            fetchEventsData();
          }}
        />
      )}

      {/* MODAL 2: ROSTER & INVITATIONS REGISTER */}
      {rosterEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col animate-fade-in">
            <div className="p-5 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] text-teal-400 uppercase tracking-widest font-bold">
                  Event Roster & Participation Ledger
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">{rosterEvent.title}</h3>
                <p className="text-xs text-slate-400">
                  {rosterEvent.eventDate} ({rosterEvent.startTime}-{rosterEvent.endTime}) • {rosterEvent.venue || 'Online'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRosterEvent(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
              {/* Summary Badges */}
              <div className="grid grid-cols-4 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200 text-center">
                <div>
                  <span className="text-slate-400 block font-semibold">Total Invited</span>
                  <span className="text-xl font-bold text-slate-800">{rosterEvent.totalInvitedCount}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-semibold">Accepted RSVPs</span>
                  <span className="text-xl font-bold text-emerald-600">{rosterEvent.totalAcceptedCount}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-semibold">Confirmed Passes</span>
                  <span className="text-xl font-bold text-amber-600">{rosterEvent.totalRegisteredCount}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-semibold">Verified Present</span>
                  <span className="text-xl font-bold text-teal-600">{rosterEvent.totalAttendedCount}</span>
                </div>
              </div>

              {/* Roster Table */}
              {loadingRoster ? (
                <div className="p-8 text-center text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-teal-600" />
                  <span>Loading attendee roster...</span>
                </div>
              ) : rosterData?.invitations.length === 0 ? (
                <div className="p-8 text-center text-slate-400">No invitees found for this event.</div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2.5">Employee</th>
                        <th className="px-3 py-2.5">Department</th>
                        <th className="px-3 py-2.5 text-center">RSVP</th>
                        <th className="px-3 py-2.5">Registration Pass</th>
                        <th className="px-3 py-2.5 text-center">Attendance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rosterData?.invitations.map((inv) => {
                        const reg = rosterData.registrations.find((r) => r.employeeId === inv.employeeId);
                        const att = rosterData.attendance.find((a) => a.employeeId === inv.employeeId);

                        return (
                          <tr key={inv.id} className="hover:bg-slate-50/80">
                            <td className="px-3 py-2.5 font-semibold text-slate-900">
                              <div>{inv.employeeName}</div>
                              <div className="text-[10px] font-mono text-slate-400">{inv.employeeCode}</div>
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">{inv.departmentName || '-'}</td>
                            <td className="px-3 py-2.5 text-center">
                              {inv.rsvpStatus === 'ACCEPTED' ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">Accepted</span>
                              ) : inv.rsvpStatus === 'DECLINED' ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700">Declined</span>
                              ) : inv.rsvpStatus === 'MAYBE' ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700">Maybe</span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500">Pending</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              {reg ? (
                                <div>
                                  <span className="font-mono font-bold text-teal-800">{reg.ticketCode}</span>
                                  {reg.guestCount > 0 && <span className="text-slate-400 ml-1">(+{reg.guestCount} guests)</span>}
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">None</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-center font-bold">
                              {att?.attendanceStatus === 'PRESENT' ? (
                                <span className="text-teal-700">Present</span>
                              ) : att?.attendanceStatus === 'EXCUSED' ? (
                                <span className="text-slate-500">Excused</span>
                              ) : att?.attendanceStatus === 'ABSENT' ? (
                                <span className="text-rose-600">Absent</span>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setRosterEvent(null)}
                className="px-4 py-2 font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl"
              >
                Close Roster
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: ATTENDANCE TRACKER & QR SCANNER */}
      {attendanceEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col animate-fade-in">
            <div className="p-5 border-b border-slate-200 bg-teal-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <QrCode className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-base font-bold">Event Attendance Tracking</h3>
                  <p className="text-xs text-teal-200">{attendanceEvent.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAttendanceEvent(null)}
                className="text-slate-300 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sub-tabs: Manual vs QR Code */}
            <div className="flex border-b border-slate-200 bg-slate-50 p-2 gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => setAttendanceSubTab('manual')}
                className={`flex-1 py-2 px-3 rounded-lg transition-all ${
                  attendanceSubTab === 'manual' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Manual Attendance Register
              </button>
              <button
                type="button"
                onClick={() => setAttendanceSubTab('qr')}
                className={`flex-1 py-2 px-3 rounded-lg transition-all ${
                  attendanceSubTab === 'qr' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                QR / Ticket Code Check-in
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 text-xs space-y-4">
              {/* SUBTAB: MANUAL ATTENDANCE */}
              {attendanceSubTab === 'manual' && (
                <div className="space-y-3">
                  <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-teal-900 text-[11px]">
                    Event attendance participation records are strictly isolated from regular working-hour biometric payroll attendance.
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2.5">Attendee Name</th>
                          <th className="px-3 py-2.5">Pass Code</th>
                          <th className="px-3 py-2.5 text-center">Status</th>
                          <th className="px-3 py-2.5 text-right">Quick Mark</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rosterData?.invitations.map((inv) => {
                          const reg = rosterData.registrations.find((r) => r.employeeId === inv.employeeId);
                          const att = rosterData.attendance.find((a) => a.employeeId === inv.employeeId);
                          const isPresent = att?.attendanceStatus === 'PRESENT';

                          return (
                            <tr key={inv.id} className="hover:bg-slate-50/80">
                              <td className="px-3 py-2.5 font-semibold text-slate-900">
                                <div>{inv.employeeName}</div>
                                <div className="text-[10px] text-slate-400 font-mono">{inv.employeeCode}</div>
                              </td>
                              <td className="px-3 py-2.5 font-mono text-slate-700">{reg?.ticketCode || 'No ticket'}</td>
                              <td className="px-3 py-2.5 text-center">
                                {isPresent ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800">Present</span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500">Unchecked</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleMarkAttendance(attendanceEvent.id, inv.employeeId, 'PRESENT')}
                                    className={`px-2 py-1 rounded text-[11px] font-bold ${
                                      isPresent ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                    }`}
                                  >
                                    Present
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMarkAttendance(attendanceEvent.id, inv.employeeId, 'EXCUSED')}
                                    className="px-2 py-1 rounded text-[11px] font-bold bg-slate-100 text-slate-700 hover:bg-slate-200"
                                  >
                                    Excused
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SUBTAB: QR / TICKET PASS CHECK-IN */}
              {attendanceSubTab === 'qr' && (
                <div className="space-y-4 max-w-md mx-auto py-4">
                  <div className="p-4 bg-slate-900 text-white rounded-2xl text-center space-y-2">
                    <QrCode className="w-10 h-10 text-amber-400 mx-auto" />
                    <h4 className="text-sm font-bold">Fast Ticket Code Check-in</h4>
                    <p className="text-[11px] text-slate-300">
                      Scan QR code or type 6-digit ticket pass code (e.g. EVT-REG-XXXXXX) to verify entry.
                    </p>
                  </div>

                  {qrCheckInError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{qrCheckInError}</span>
                    </div>
                  )}

                  {qrCheckInResult && (
                    <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 space-y-1">
                      <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Admission Confirmed!</span>
                      </div>
                      <div className="text-xs">
                        Attendee: <span className="font-bold">{qrCheckInResult.employeeName}</span> ({qrCheckInResult.employeeCode})
                      </div>
                      <div className="text-[11px] text-emerald-700 font-mono">
                        Time: {new Date(qrCheckInResult.checkInTime).toLocaleTimeString()}
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleQrCheckInSubmit} className="space-y-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Enter Ticket Pass Code</label>
                      <input
                        type="text"
                        placeholder="EVT-REG-XXXXXX"
                        value={qrTicketInput}
                        onChange={(e) => setQrTicketInput(e.target.value.toUpperCase())}
                        className="w-full px-4 py-2.5 font-mono text-center text-base font-bold border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 uppercase tracking-wider"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!qrTicketInput.trim()}
                      className="w-full py-2.5 px-4 font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-all shadow-xs disabled:opacity-50"
                    >
                      Verify & Check In Attendee
                    </button>
                  </form>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setAttendanceEvent(null)}
                className="px-4 py-2 font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: CANCEL EVENT WITH REASON */}
      {cancellingEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200 animate-fade-in">
            <div className="p-5 border-b border-slate-200 bg-rose-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Cancel Event</h3>
                <p className="text-xs text-rose-200 mt-0.5">{cancellingEvent.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setCancellingEvent(null)}
                className="text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCancelEventSubmit} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-[11px]">
                Cancelling this event will change its status to Cancelled and dispatch cancellation notices to all invited and registered employees with your reason.
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Cancellation Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Record clear reason for cancellation (e.g. Inclement weather, venue renovation, emergency rescheduling)..."
                  value={cancellationReason}
                  onChange={(e) => setCancellationReason(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCancellingEvent(null)}
                  className="px-4 py-2 font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={!cancellationReason.trim() || isCancelling}
                  className="px-4 py-2 font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl disabled:opacity-50"
                >
                  {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: POST-EVENT FEEDBACK ANALYTICS */}
      {analyticsEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col animate-fade-in">
            <div className="p-5 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] text-amber-400 uppercase tracking-widest font-bold">
                  Post-Event Evaluation & Feedback
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">{analyticsEvent.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setAnalyticsEvent(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
              {rosterData?.feedback && rosterData.feedback.length > 0 ? (
                <div className="space-y-4">
                  {/* Summary Rating Cards */}
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                      <span className="text-[10px] text-amber-700 font-bold block">Overall Rating</span>
                      <span className="text-lg font-bold text-amber-900">
                        {(
                          rosterData.feedback.reduce((acc, f) => acc + f.overallRating, 0) /
                          rosterData.feedback.length
                        ).toFixed(1)}{' '}
                        / 5
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] text-slate-500 font-bold block">Organization</span>
                      <span className="text-lg font-bold text-slate-800">
                        {(
                          rosterData.feedback.reduce((acc, f) => acc + f.organizationRating, 0) /
                          rosterData.feedback.length
                        ).toFixed(1)}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] text-slate-500 font-bold block">Venue / Link</span>
                      <span className="text-lg font-bold text-slate-800">
                        {(
                          rosterData.feedback.reduce((acc, f) => acc + f.venueRating, 0) /
                          rosterData.feedback.length
                        ).toFixed(1)}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] text-slate-500 font-bold block">Content</span>
                      <span className="text-lg font-bold text-slate-800">
                        {(
                          rosterData.feedback.reduce((acc, f) => acc + f.contentRating, 0) /
                          rosterData.feedback.length
                        ).toFixed(1)}
                      </span>
                    </div>
                  </div>

                  {/* Feedback Responses List */}
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <h4 className="font-bold text-slate-800">Attendee Suggestions & Comments</h4>
                    {rosterData.feedback.map((fb) => (
                      <div key={fb.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                          <span>{fb.employeeName || 'Anonymous Submitter'}</span>
                          <span>Rating: {fb.overallRating}/5</span>
                        </div>
                        {fb.suggestions && (
                          <div className="text-slate-800 font-medium">
                            <span className="text-slate-500 font-normal">Suggestion:</span> {fb.suggestions}
                          </div>
                        )}
                        {fb.comments && <div className="text-slate-600 text-[11px] italic">"{fb.comments}"</div>}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400">No feedback submitted for this event yet.</div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setAnalyticsEvent(null)}
                className="px-4 py-2 font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
