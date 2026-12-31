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
  ChevronLeft,
  ChevronRight,
  Ticket,
  AlertCircle,
  Star,
  Check,
  X,
  Building,
  User,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import type {
  EventItem,
  EventCategory,
  EventType,
  EventRsvpStatus,
  RegisterEventInput,
  SubmitFeedbackInput,
} from '../../types/event.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EventsEmployeeView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [activeTab, setActiveTab] = useState<
    'all' | 'invitations' | 'attending' | 'declined' | 'registration' | 'past'
  >('all');
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Calendar State
  const [calendarDate, setCalendarDate] = useState(new Date());

  // Ticket Pass Modal State
  const [selectedTicketEvent, setSelectedTicketEvent] = useState<EventItem | null>(null);

  // Registration Modal State
  const [registeringEvent, setRegisteringEvent] = useState<EventItem | null>(null);
  const [guestCount, setGuestCount] = useState<number>(0);
  const [specialReqs, setSpecialReqs] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  // Feedback Modal State
  const [feedbackEvent, setFeedbackEvent] = useState<EventItem | null>(null);
  const [overallRating, setOverallRating] = useState(5);
  const [orgRating, setOrgRating] = useState(5);
  const [venueRating, setVenueRating] = useState(5);
  const [contentRating, setContentRating] = useState(5);
  const [feedbackSuggestions, setFeedbackSuggestions] = useState('');
  const [feedbackComments, setFeedbackComments] = useState('');
  const [isAnonymousFeedback, setIsAnonymousFeedback] = useState(true);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  // Toast alert
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const fetchMyEvents = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (activeTab !== 'all') params.set('tab', activeTab);
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await authFetch(`/api/events/my-events?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setEvents(data.events || []);
      }
    } catch (err) {
      console.warn('Failed to load my events:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyEvents();
  }, [activeTab, categoryFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchMyEvents();
  };

  // Submit RSVP
  const handleRsvp = async (eventId: string, rsvpStatus: EventRsvpStatus) => {
    try {
      const res = await authFetch(`/api/events/${eventId}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rsvpStatus }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to submit RSVP');
      }

      showToast(`RSVP submitted: ${rsvpStatus}`);
      fetchMyEvents();
    } catch (err: any) {
      showToast(err.message || 'RSVP failed', 'error');
    }
  };

  // Confirm Registration
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registeringEvent) return;

    try {
      setIsRegistering(true);
      const payload: RegisterEventInput = {
        guestCount: registeringEvent.allowGuestParticipation ? guestCount : 0,
        specialRequirements: specialReqs.trim() || null,
      };

      const res = await authFetch(`/api/events/${registeringEvent.id}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Registration failed');
      }

      const data = await res.json();
      showToast(
        data.registration.registrationStatus === 'CONFIRMED'
          ? 'Registration confirmed! Admission ticket issued.'
          : 'Event is full! You have been placed on the waiting list.'
      );
      setRegisteringEvent(null);
      fetchMyEvents();
    } catch (err: any) {
      showToast(err.message || 'Registration failed', 'error');
    } finally {
      setIsRegistering(false);
    }
  };

  // Cancel Registration
  const handleCancelRegistration = async (eventId: string) => {
    if (!confirm('Are you sure you want to cancel your confirmed registration?')) return;
    try {
      const res = await authFetch(`/api/events/${eventId}/cancel-registration`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cancellationReason: 'Cancelled by employee' }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to cancel registration');
      }

      showToast('Registration cancelled.');
      setSelectedTicketEvent(null);
      fetchMyEvents();
    } catch (err: any) {
      showToast(err.message || 'Failed to cancel registration', 'error');
    }
  };

  // Submit Feedback
  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackEvent) return;

    try {
      setIsSubmittingFeedback(true);
      const payload: SubmitFeedbackInput = {
        overallRating,
        organizationRating: orgRating,
        venueRating,
        contentRating,
        suggestions: feedbackSuggestions.trim() || null,
        comments: feedbackComments.trim() || null,
        isAnonymous: isAnonymousFeedback,
      };

      const res = await authFetch(`/api/events/${feedbackEvent.id}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to submit feedback');
      }

      showToast('Thank you! Post-event feedback recorded.');
      setFeedbackEvent(null);
      fetchMyEvents();
    } catch (err: any) {
      showToast(err.message || 'Failed to submit feedback', 'error');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  // Calendar calculations
  const calYear = calendarDate.getFullYear();
  const calMonth = calendarDate.getMonth();
  const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

  const prevMonth = () => setCalendarDate(new Date(calYear, calMonth - 1, 1));
  const nextMonth = () => setCalendarDate(new Date(calYear, calMonth + 1, 1));
  const resetToToday = () => setCalendarDate(new Date());

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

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

      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  Events & Company Invitations
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200 rounded-md">
                  Employee Self-Service
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                View your company invitations, submit RSVPs, reserve seats, and view your digital admission ticket passes.
              </p>
            </div>
          </div>
        </div>

        {/* View Switcher: List vs Calendar */}
        <div className="flex items-center gap-2">
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              List View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                viewMode === 'calendar' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Calendar View
            </button>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex border-b border-slate-200 bg-white rounded-xl p-1 shadow-2xs gap-1 overflow-x-auto text-xs font-semibold">
        {[
          { key: 'all', label: 'All Upcoming' },
          { key: 'invitations', label: 'Invitations Received' },
          { key: 'attending', label: 'Attending / Accepted' },
          { key: 'declined', label: 'Declined' },
          { key: 'registration', label: 'Registration Required' },
          { key: 'past', label: 'Past Events' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as any)}
            className={`py-2 px-3.5 rounded-lg whitespace-nowrap transition-all cursor-pointer ${
              activeTab === tab.key ? 'bg-teal-600 text-white font-bold' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search and Category Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by event title, venue, or keywords..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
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
        </form>

        <button
          type="button"
          onClick={fetchMyEvents}
          className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* VIEW MODE 1: LIST VIEW */}
      {viewMode === 'list' && (
        <div className="space-y-4">
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-teal-600" />
              <span>Loading events roster...</span>
            </div>
          ) : events.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <div className="w-12 h-12 bg-teal-50 text-teal-600 rounded-2xl flex items-center justify-center mx-auto">
                <CalendarCheck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800">No Events Found</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                There are no company events matching your current filter. You will receive an alert as soon as a new event is published for your department.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {events.map((ev) => {
                const isAttending = ev.myInvitation?.rsvpStatus === 'ACCEPTED';
                const isDeclined = ev.myInvitation?.rsvpStatus === 'DECLINED';
                const isMaybe = ev.myInvitation?.rsvpStatus === 'MAYBE';
                const isRegistered = ev.myRegistration && ev.myRegistration.registrationStatus === 'CONFIRMED';
                const isWaitlisted = ev.myRegistration && ev.myRegistration.registrationStatus === 'WAITLISTED';

                return (
                  <div
                    key={ev.id}
                    className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      {/* Top Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                            {formatCategory(ev.category)}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {formatStatusLabel(ev.eventType)}
                          </span>
                          {ev.isRegistrationRequired && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                              Pass Required
                            </span>
                          )}
                        </div>

                        {/* RSVP Badge */}
                        <div>
                          {isAttending ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Attending</span>
                            </span>
                          ) : isDeclined ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200">
                              <XCircle className="w-3 h-3 text-rose-600" />
                              <span>Declined</span>
                            </span>
                          ) : isMaybe ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                              <HelpCircle className="w-3 h-3 text-amber-600" />
                              <span>Tentative</span>
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                              RSVP Pending
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Title & Description */}
                      <div>
                        <h3 className="text-base font-bold text-slate-900 leading-snug">{ev.title}</h3>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                          {ev.description}
                        </p>
                      </div>

                      {/* Date, Time, Venue Info */}
                      <div className="space-y-1.5 p-3 bg-slate-50 rounded-xl text-xs text-slate-700">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span className="font-semibold">
                            {formatDate(ev.eventDate)}
                          </span>
                          <span className="text-slate-400">•</span>
                          <Clock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>
                            {ev.startTime} - {ev.endTime}
                          </span>
                        </div>

                        {ev.venue && (
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span className="truncate">{ev.venue}</span>
                          </div>
                        )}

                        {ev.meetingLink && (
                          <div className="flex items-center gap-2">
                            <Video className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <a
                              href={ev.meetingLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-indigo-600 hover:underline flex items-center gap-1 truncate"
                            >
                              <span>Join {ev.meetingPlatform || 'Online'}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        )}
                      </div>

                      {/* Registration Capacity Bar (if applicable) */}
                      {ev.isRegistrationRequired && (
                        <div className="p-3 bg-amber-50/60 border border-amber-200/80 rounded-xl text-xs space-y-1">
                          <div className="flex items-center justify-between font-bold text-amber-900">
                            <span>Registration Status:</span>
                            {isRegistered ? (
                              <span className="text-emerald-700 font-bold">Confirmed</span>
                            ) : isWaitlisted ? (
                              <span className="text-amber-700 font-bold">On Waiting List</span>
                            ) : ev.remainingCapacity !== null && ev.remainingCapacity <= 0 ? (
                              <span className="text-rose-600 font-bold">Fully Booked (Waitlist Active)</span>
                            ) : (
                              <span>{ev.remainingCapacity ? `${ev.remainingCapacity} seats left` : 'Open'}</span>
                            )}
                          </div>
                          {ev.registrationDeadline && (
                            <div className="text-[11px] text-amber-800">
                              Deadline: {new Date(ev.registrationDeadline).toLocaleString('en-GB')}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Buttons Row */}
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      {/* Left: RSVP Controls */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleRsvp(ev.id, 'ACCEPTED')}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isAttending
                              ? 'bg-emerald-600 text-white'
                              : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          Accept
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRsvp(ev.id, 'MAYBE')}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isMaybe
                              ? 'bg-amber-600 text-white'
                              : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                          }`}
                        >
                          Maybe
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRsvp(ev.id, 'DECLINED')}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isDeclined
                              ? 'bg-rose-600 text-white'
                              : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                          }`}
                        >
                          Decline
                        </button>
                      </div>

                      {/* Right: Registration / Ticket Pass / Feedback */}
                      <div className="flex items-center gap-1.5">
                        {/* If registered -> View Ticket */}
                        {isRegistered && (
                          <button
                            type="button"
                            onClick={() => setSelectedTicketEvent(ev)}
                            className="px-3 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <Ticket className="w-3.5 h-3.5 text-amber-400" />
                            <span>Ticket Pass</span>
                          </button>
                        )}

                        {/* If not registered & registration required */}
                        {!isRegistered && ev.isRegistrationRequired && (
                          <button
                            type="button"
                            onClick={() => {
                              setRegisteringEvent(ev);
                              setGuestCount(0);
                              setSpecialReqs('');
                            }}
                            className="px-3 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors shadow-2xs flex items-center gap-1 cursor-pointer"
                          >
                            <span>Register Seat</span>
                          </button>
                        )}

                        {/* Post-Event Feedback (if completed and feedback enabled) */}
                        {ev.feedbackEnabled && (ev.status === 'COMPLETED' || new Date(ev.eventDate) < new Date()) && (
                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackEvent(ev);
                              setOverallRating(5);
                              setOrgRating(5);
                              setVenueRating(5);
                              setContentRating(5);
                              setFeedbackSuggestions('');
                              setFeedbackComments('');
                            }}
                            className="px-3 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Rate Event</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW MODE 2: CALENDAR VIEW */}
      {viewMode === 'calendar' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          {/* Calendar Header */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div className="flex items-center gap-3">
              <h3 className="text-lg font-bold text-slate-900">
                {monthNames[calMonth]} {calYear}
              </h3>
              <button
                type="button"
                onClick={resetToToday}
                className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Today
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={prevMonth}
                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={nextMonth}
                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Day of Week Headers */}
          <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs text-slate-500 uppercase py-2">
            <div>Sun</div>
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div>Sat</div>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {/* Blank days before 1st of month */}
            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <div key={`blank-${idx}`} className="h-28 bg-slate-50/50 rounded-xl border border-slate-100" />
            ))}

            {/* Days of month */}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const dayEvents = events.filter((e) => e.eventDate === dateStr);
              const isToday =
                new Date().toISOString().slice(0, 10) === dateStr;

              return (
                <div
                  key={`day-${dayNum}`}
                  className={`h-28 p-1.5 rounded-xl border flex flex-col justify-between overflow-hidden transition-all ${
                    isToday
                      ? 'bg-teal-50/40 border-teal-300'
                      : dayEvents.length > 0
                      ? 'bg-white border-slate-200 hover:border-slate-300'
                      : 'bg-white border-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center ${
                        isToday ? 'bg-teal-600 text-white' : 'text-slate-700'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] text-teal-700 font-bold">
                        {dayEvents.length} event{dayEvents.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>

                  {/* Event Badges in Day Cell */}
                  <div className="space-y-1 overflow-y-auto max-h-16">
                    {dayEvents.map((e) => (
                      <div
                        key={e.id}
                        onClick={() => {
                          if (e.myRegistration && e.myRegistration.registrationStatus === 'CONFIRMED') {
                            setSelectedTicketEvent(e);
                          }
                        }}
                        title={`${e.title} (${e.startTime})`}
                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-teal-100 text-teal-900 truncate cursor-pointer hover:bg-teal-200"
                      >
                        {e.startTime} {e.title}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL 1: DIGITAL ADMISSION TICKET PASS */}
      {selectedTicketEvent && selectedTicketEvent.myRegistration && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-200 animate-fade-in text-center">
            {/* Ticket Header */}
            <div className="bg-slate-900 text-white p-6 relative">
              <button
                type="button"
                onClick={() => setSelectedTicketEvent(null)}
                className="absolute right-4 top-4 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="w-12 h-12 bg-amber-400 text-slate-900 rounded-2xl flex items-center justify-center mx-auto mb-2 font-bold shadow-md">
                <Ticket className="w-6 h-6" />
              </div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-amber-400">
                Official Event Admission Pass
              </span>
              <h3 className="text-base font-bold mt-1 text-white">{selectedTicketEvent.title}</h3>
            </div>

            {/* Ticket Details */}
            <div className="p-6 space-y-4 text-xs">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                  Confidential Ticket Pass Code
                </span>
                <div className="font-mono text-xl font-bold text-teal-800 tracking-wider">
                  {selectedTicketEvent.myRegistration.ticketCode}
                </div>
                <div className="text-[10px] text-slate-500">
                  Present this code or QR pass at the entrance check-in desk.
                </div>
              </div>

              <div className="space-y-1 text-slate-600 text-left">
                <div className="flex justify-between">
                  <span>Date:</span>
                  <span className="font-bold text-slate-900">{selectedTicketEvent.eventDate}</span>
                </div>
                <div className="flex justify-between">
                  <span>Time:</span>
                  <span className="font-bold text-slate-900">
                    {selectedTicketEvent.startTime} - {selectedTicketEvent.endTime}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Location:</span>
                  <span className="font-bold text-slate-900 truncate max-w-[180px]">
                    {selectedTicketEvent.venue || selectedTicketEvent.meetingPlatform || 'Online'}
                  </span>
                </div>
                {selectedTicketEvent.myRegistration.guestCount > 0 && (
                  <div className="flex justify-between">
                    <span>Admitted Guests:</span>
                    <span className="font-bold text-slate-900">
                      +{selectedTicketEvent.myRegistration.guestCount} Guest(s)
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleCancelRegistration(selectedTicketEvent.id)}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  Cancel Registration
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTicketEvent(null)}
                  className="px-4 py-2 font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
                >
                  Close Pass
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: REGISTRATION FORM */}
      {registeringEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200 animate-fade-in">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Register for Event</h3>
                <p className="text-xs text-slate-500 mt-0.5">{registeringEvent.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setRegisteringEvent(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="p-6 space-y-4 text-xs">
              {registeringEvent.allowGuestParticipation && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Number of Accompanying Guests (Max {registeringEvent.maxGuestsPerEmployee})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={registeringEvent.maxGuestsPerEmployee}
                    value={guestCount}
                    onChange={(e) => setGuestCount(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Special Requirements (Dietary, Accessibility, etc.)
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Vegetarian lunch, wheelchair access, prayer area directions..."
                  value={specialReqs}
                  onChange={(e) => setSpecialReqs(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-teal-900 text-[11px]">
                Upon confirmation, a digital ticket pass code will be issued. If seats are filled, you will be placed on the priority waitlist.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setRegisteringEvent(null)}
                  className="px-4 py-2 font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRegistering}
                  className="px-4 py-2 font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl disabled:opacity-50"
                >
                  {isRegistering ? 'Registering...' : 'Confirm Registration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: POST-EVENT FEEDBACK FORM */}
      {feedbackEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 animate-fade-in">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Event Feedback & Rating</h3>
                <p className="text-xs text-slate-500 mt-0.5">{feedbackEvent.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackEvent(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFeedbackSubmit} className="p-6 space-y-4 text-xs">
              <div className="space-y-3">
                {/* Overall Rating */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Overall Event Rating (1-5)</label>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setOverallRating(star)}
                        className={`p-1 rounded cursor-pointer ${
                          overallRating >= star ? 'text-amber-500' : 'text-slate-300'
                        }`}
                      >
                        <Star className="w-6 h-6 fill-current" />
                      </button>
                    ))}
                    <span className="font-bold text-slate-700 ml-2">{overallRating}/5</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Organization</label>
                    <select
                      value={orgRating}
                      onChange={(e) => setOrgRating(Number(e.target.value))}
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="5">5 - Excellent</option>
                      <option value="4">4 - Good</option>
                      <option value="3">3 - Average</option>
                      <option value="2">2 - Fair</option>
                      <option value="1">1 - Poor</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Venue / Platform</label>
                    <select
                      value={venueRating}
                      onChange={(e) => setVenueRating(Number(e.target.value))}
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="5">5 - Excellent</option>
                      <option value="4">4 - Good</option>
                      <option value="3">3 - Average</option>
                      <option value="2">2 - Fair</option>
                      <option value="1">1 - Poor</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Content / Speakers</label>
                    <select
                      value={contentRating}
                      onChange={(e) => setContentRating(Number(e.target.value))}
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="5">5 - Excellent</option>
                      <option value="4">4 - Good</option>
                      <option value="3">3 - Average</option>
                      <option value="2">2 - Fair</option>
                      <option value="1">1 - Poor</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Suggestions for Improvement</label>
                  <input
                    type="text"
                    placeholder="What could be improved in future events?"
                    value={feedbackSuggestions}
                    onChange={(e) => setFeedbackSuggestions(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Additional Comments</label>
                  <textarea
                    rows={2}
                    placeholder="General comments or takeaways..."
                    value={feedbackComments}
                    onChange={(e) => setFeedbackComments(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700 pt-1">
                  <input
                    type="checkbox"
                    checked={isAnonymousFeedback}
                    onChange={(e) => setIsAnonymousFeedback(e.target.checked)}
                    className="w-4 h-4 text-teal-600 rounded border-slate-300"
                  />
                  <span>Submit feedback anonymously</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setFeedbackEvent(null)}
                  className="px-4 py-2 font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingFeedback}
                  className="px-4 py-2 font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50"
                >
                  {isSubmittingFeedback ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
