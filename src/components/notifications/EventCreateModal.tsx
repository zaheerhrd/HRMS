import React, { useState, useEffect } from 'react';
import {
  X,
  CalendarCheck,
  Calendar,
  Clock,
  MapPin,
  Video,
  Users,
  Shield,
  Layers,
  Building,
  CheckCircle2,
  AlertCircle,
  FileText,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type {
  EventCategory,
  EventType,
  EventTargetType,
  CreateEventInput,
  EventItem,
} from '../../types/event.ts';

interface EventCreateModalProps {
  onClose: () => void;
  onSubmitSuccess: () => void;
  departments: any[];
  editingEvent?: EventItem | null;
}

export const EventCreateModal: React.FC<EventCreateModalProps> = ({
  onClose,
  onSubmitSuccess,
  departments,
  editingEvent,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();

  // Form Fields
  const [title, setTitle] = useState(editingEvent?.title || '');
  const [category, setCategory] = useState<EventCategory>(editingEvent?.category || 'COMPANY_MEETING');
  const [description, setDescription] = useState(editingEvent?.description || '');
  const [objectives, setObjectives] = useState(editingEvent?.objectives || '');
  const [eventDate, setEventDate] = useState(editingEvent?.eventDate || new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState(editingEvent?.startTime || '09:00');
  const [endTime, setEndTime] = useState(editingEvent?.endTime || '12:00');
  const [eventType, setEventType] = useState<EventType>(editingEvent?.eventType || 'PHYSICAL');
  const [venue, setVenue] = useState(editingEvent?.venue || '');
  const [meetingPlatform, setMeetingPlatform] = useState(editingEvent?.meetingPlatform || '');
  const [meetingLink, setMeetingLink] = useState(editingEvent?.meetingLink || '');
  const [organizerDepartmentId, setOrganizerDepartmentId] = useState(editingEvent?.organizerDepartmentId || '');
  const [contactPersonName, setContactPersonName] = useState(editingEvent?.contactPersonName || '');
  const [contactDetails, setContactDetails] = useState(editingEvent?.contactDetails || '');

  // Targeting Fields
  const [targetType, setTargetType] = useState<EventTargetType>(editingEvent?.targetType || 'ALL');
  const [selectedTargetDepartments, setSelectedTargetDepartments] = useState<string[]>(
    editingEvent?.targetDepartments || []
  );

  // Registration & Capacity
  const [isRegistrationRequired, setIsRegistrationRequired] = useState(editingEvent?.isRegistrationRequired ?? false);
  const [registrationDeadline, setRegistrationDeadline] = useState(
    editingEvent?.registrationDeadline ? editingEvent.registrationDeadline.slice(0, 16) : ''
  );
  const [maxCapacity, setMaxCapacity] = useState<string>(
    editingEvent?.maxCapacity ? String(editingEvent.maxCapacity) : ''
  );
  const [allowGuestParticipation, setAllowGuestParticipation] = useState(
    editingEvent?.allowGuestParticipation ?? false
  );
  const [maxGuestsPerEmployee, setMaxGuestsPerEmployee] = useState<number>(
    editingEvent?.maxGuestsPerEmployee || 1
  );

  // Feedback
  const [feedbackEnabled, setFeedbackEnabled] = useState(editingEvent?.feedbackEnabled ?? true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (submitStatus: 'DRAFT' | 'PUBLISHED') => {
    if (!title.trim()) {
      setErrorMessage('Event title is required.');
      return;
    }
    if (!description.trim()) {
      setErrorMessage('Event description is required.');
      return;
    }
    if (!eventDate) {
      setErrorMessage('Event date is required.');
      return;
    }
    if (!contactPersonName.trim()) {
      setErrorMessage('Contact person name is required.');
      return;
    }
    if (!contactDetails.trim()) {
      setErrorMessage('Contact details are required.');
      return;
    }
    if (eventType === 'ONLINE' && !meetingLink.trim()) {
      setErrorMessage('Meeting link is required for online events.');
      return;
    }
    if ((eventType === 'PHYSICAL' || eventType === 'HYBRID') && !venue.trim()) {
      setErrorMessage('Venue / location is required for physical or hybrid events.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const payload: CreateEventInput = {
        companyId: selectedCompanyId || null,
        title: title.trim(),
        category,
        description: description.trim(),
        objectives: objectives.trim() || null,
        eventDate,
        startTime,
        endTime,
        eventType,
        venue: venue.trim() || null,
        meetingPlatform: meetingPlatform.trim() || null,
        meetingLink: meetingLink.trim() || null,
        organizerDepartmentId: organizerDepartmentId || null,
        contactPersonName: contactPersonName.trim(),
        contactDetails: contactDetails.trim(),
        targetType,
        targetDepartments: targetType === 'CUSTOM' && selectedTargetDepartments.length > 0 ? selectedTargetDepartments : null,
        isRegistrationRequired,
        registrationDeadline: isRegistrationRequired && registrationDeadline ? new Date(registrationDeadline).toISOString() : null,
        maxCapacity: maxCapacity ? Number(maxCapacity) : null,
        allowGuestParticipation,
        maxGuestsPerEmployee: allowGuestParticipation ? maxGuestsPerEmployee : 0,
        status: submitStatus,
        feedbackEnabled,
      };

      let res: Response;
      if (editingEvent) {
        res = await authFetch(`/api/events/${editingEvent.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        res = await authFetch('/api/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to save event.');
      }

      onSubmitSuccess();
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save event');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl overflow-hidden border border-slate-200 animate-fade-in max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-200 bg-teal-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500 text-white flex items-center justify-center shadow-xs">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">
                {editingEvent ? 'Edit / Reschedule Event' : 'Create Company Event'}
              </h3>
              <p className="text-xs text-teal-200 mt-0.5">
                Organize meetings, trainings, celebrations, workshops, and manage invitations & registrations.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {errorMessage && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Section 1: Basic Event Details */}
          <div className="space-y-3">
            <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px] block border-b border-slate-100 pb-1">
              1. Event Overview
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Event Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Annual Town Hall 2026 / Kaizen Workshop"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Category <span className="text-rose-500">*</span>
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EventCategory)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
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
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Event Description <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Comprehensive event details, agenda, and expectations..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Objectives & Purpose</label>
                <textarea
                  rows={3}
                  placeholder="Key goals, learning outcomes, or business objectives..."
                  value={objectives}
                  onChange={(e) => setObjectives(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Date, Time & Venue */}
          <div className="space-y-3 pt-2">
            <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px] block border-b border-slate-100 pb-1">
              2. Date, Time & Location
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Event Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Start Time <span className="text-rose-500">*</span>
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  End Time <span className="text-rose-500">*</span>
                </label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Event Type <span className="text-rose-500">*</span>
                </label>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as EventType)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="PHYSICAL">Physical / On-site</option>
                  <option value="ONLINE">Online / Virtual</option>
                  <option value="HYBRID">Hybrid (Both)</option>
                </select>
              </div>
            </div>

            {(eventType === 'PHYSICAL' || eventType === 'HYBRID') && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Physical Venue / Location <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Auditorium Hall, Plant 2, Sundar Industrial Estate"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            )}

            {(eventType === 'ONLINE' || eventType === 'HYBRID') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Meeting Platform</label>
                  <input
                    type="text"
                    placeholder="e.g. Google Meet, Zoom, MS Teams"
                    value={meetingPlatform}
                    onChange={(e) => setMeetingPlatform(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Meeting Joining Link <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. https://meet.google.com/xyz-abcd-efg"
                    value={meetingLink}
                    onChange={(e) => setMeetingLink(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Organizer & Contacts */}
          <div className="space-y-3 pt-2">
            <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px] block border-b border-slate-100 pb-1">
              3. Organizer & Contacts
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Responsible Department</label>
                <select
                  value={organizerDepartmentId}
                  onChange={(e) => setOrganizerDepartmentId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- Select Department --</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.departmentName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Contact Person Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Muhammad Waqas"
                  value={contactPersonName}
                  onChange={(e) => setContactPersonName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Contact Details <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. events@zi-packaging.com / ext. 204"
                  value={contactDetails}
                  onChange={(e) => setContactDetails(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Target Audience */}
          <div className="space-y-3 pt-2">
            <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px] block border-b border-slate-100 pb-1">
              4. Target Audience
            </span>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Audience Scope</label>
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as EventTargetType)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">All Company Employees</option>
                <option value="CUSTOM">Specific Departments</option>
                <option value="MANAGEMENT">Management / HODs Only</option>
              </select>
            </div>

            {targetType === 'CUSTOM' && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Invited Departments</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl max-h-40 overflow-y-auto">
                  {departments.map((d) => {
                    const isSelected = selectedTargetDepartments.includes(d.id);
                    return (
                      <label key={d.id} className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedTargetDepartments([...selectedTargetDepartments, d.id]);
                            } else {
                              setSelectedTargetDepartments(selectedTargetDepartments.filter((id) => id !== d.id));
                            }
                          }}
                          className="w-4 h-4 text-teal-600 rounded border-slate-300"
                        />
                        <span className="truncate">{d.departmentName}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Section 5: Registration & Capacity Limits */}
          <div className="space-y-3 pt-2">
            <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px] block border-b border-slate-100 pb-1">
              5. Registration, Capacity & Feedback
            </span>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={isRegistrationRequired}
                  onChange={(e) => setIsRegistrationRequired(e.target.checked)}
                  className="w-4 h-4 text-teal-600 rounded border-slate-300"
                />
                <span>Mandatory Employee Registration (Requires Registration & Ticket Pass)</span>
              </label>

              {isRegistrationRequired && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Registration Deadline</label>
                    <input
                      type="datetime-local"
                      value={registrationDeadline}
                      onChange={(e) => setRegistrationDeadline(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Max Capacity (Seats)</label>
                    <input
                      type="number"
                      min="1"
                      placeholder="Unlimited if left empty"
                      value={maxCapacity}
                      onChange={(e) => setMaxCapacity(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Allow Guest Participation</label>
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        type="checkbox"
                        checked={allowGuestParticipation}
                        onChange={(e) => setAllowGuestParticipation(e.target.checked)}
                        className="w-4 h-4 text-teal-600 rounded border-slate-300"
                      />
                      <span className="text-[11px] text-slate-600">Guests allowed</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 bg-teal-50/50 border border-teal-200 rounded-xl flex items-center justify-between">
              <div>
                <span className="font-bold text-teal-900 block">Post-Event Feedback Collection</span>
                <span className="text-[11px] text-teal-700">
                  Allow attendees to rate organization, content, and venue facilities on a 1-5 scale after event completion.
                </span>
              </div>
              <input
                type="checkbox"
                checked={feedbackEnabled}
                onChange={(e) => setFeedbackEnabled(e.target.checked)}
                className="w-4 h-4 text-teal-600 rounded border-slate-300"
              />
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit('DRAFT')}
              className="px-4 py-2 font-bold text-slate-700 bg-slate-200 hover:bg-slate-300 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
            >
              Save as Draft
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit('PUBLISHED')}
              className="px-4 py-2 font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Publishing...' : editingEvent ? 'Save Changes' : 'Publish & Dispatch Invitations'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
