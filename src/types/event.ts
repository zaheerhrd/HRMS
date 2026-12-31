export type EventCategory =
  | 'COMPANY_MEETING'
  | 'MANAGEMENT_MEETING'
  | 'TRAINING_WORKSHOP'
  | 'SEMINAR_CONFERENCE'
  | 'EMPLOYEE_ENGAGEMENT'
  | 'COMPANY_CELEBRATION'
  | 'SPORTS_RECREATION'
  | 'HEALTH_SAFETY'
  | 'RECOGNITION_AWARDS'
  | 'WELFARE_ACTIVITY'
  | 'OTHER';

export type EventType = 'PHYSICAL' | 'ONLINE' | 'HYBRID';

export type EventStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'CANCELLED';

export type EventTargetType = 'ALL' | 'CUSTOM' | 'MANAGEMENT';

export type EventRsvpStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'MAYBE';

export type EventRegistrationStatus = 'CONFIRMED' | 'WAITLISTED' | 'CANCELLED';

export type EventAttendanceStatus = 'PRESENT' | 'ABSENT' | 'EXCUSED';

export type EventCheckInMethod = 'MANUAL' | 'QR_CODE' | 'BULK_UPLOAD';

export interface EventAttachment {
  name: string;
  url: string;
  fileType?: string;
  fileSize?: number;
}

export interface EventInvitationItem {
  id: string;
  eventId: string;
  employeeId: string;
  employeeName?: string | null;
  employeeCode?: string | null;
  departmentName?: string | null;
  invitationStatus: 'INVITED' | 'NOTIFIED';
  rsvpStatus: EventRsvpStatus;
  rsvpAt?: string | null;
  rsvpNotes?: string | null;
  notifiedAt?: string | null;
  reminderSentAt?: string | null;
  createdAt: string;
}

export interface EventRegistrationItem {
  id: string;
  eventId: string;
  employeeId: string;
  employeeName?: string | null;
  employeeCode?: string | null;
  departmentName?: string | null;
  registrationStatus: EventRegistrationStatus;
  ticketCode: string;
  guestCount: number;
  specialRequirements?: string | null;
  registeredAt: string;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
}

export interface EventAttendanceItem {
  id: string;
  eventId: string;
  employeeId: string;
  employeeName?: string | null;
  employeeCode?: string | null;
  departmentName?: string | null;
  attendanceStatus: EventAttendanceStatus;
  checkInMethod: EventCheckInMethod;
  checkInTime?: string | null;
  markedByUserId?: string | null;
  markedByName?: string | null;
  notes?: string | null;
}

export interface EventFeedbackItem {
  id: string;
  eventId: string;
  employeeId?: string | null;
  employeeName?: string | null;
  isAnonymous: boolean;
  overallRating: number;
  organizationRating: number;
  venueRating: number;
  contentRating: number;
  suggestions?: string | null;
  comments?: string | null;
  createdAt: string;
}

export interface EventItem {
  id: string;
  companyId?: string | null;
  companyName?: string | null;
  title: string;
  category: EventCategory;
  description: string;
  objectives?: string | null;
  eventDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  eventType: EventType;
  venue?: string | null;
  meetingPlatform?: string | null;
  meetingLink?: string | null;
  organizerDepartmentId?: string | null;
  organizerDepartmentName?: string | null;
  contactPersonName: string;
  contactDetails: string;
  targetType: EventTargetType;
  targetCompanies?: string[] | null;
  targetLocations?: string[] | null;
  targetDepartments?: string[] | null;
  targetSections?: string[] | null;
  targetDesignations?: string[] | null;
  targetEmployeeIds?: string[] | null;
  isRegistrationRequired: boolean;
  registrationDeadline?: string | null;
  maxCapacity?: number | null;
  allowGuestParticipation: boolean;
  maxGuestsPerEmployee: number;
  attachments?: EventAttachment[] | null;
  bannerUrl?: string | null;
  status: EventStatus;
  cancellationReason?: string | null;
  feedbackEnabled: boolean;
  totalInvitedCount: number;
  totalAcceptedCount: number;
  totalDeclinedCount: number;
  totalRegisteredCount: number;
  totalAttendedCount: number;
  waitingListCount?: number;
  remainingCapacity?: number | null;
  // Employee personal state (when viewed by logged-in employee)
  myInvitation?: EventInvitationItem | null;
  myRegistration?: EventRegistrationItem | null;
  myAttendance?: EventAttendanceItem | null;
  myFeedback?: EventFeedbackItem | null;
  publishedAt?: string | null;
  cancelledAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EventStats {
  totalEvents: number;
  draftCount: number;
  upcomingCount: number;
  activeCount: number;
  completedCount: number;
  cancelledCount: number;
  totalInvitations: number;
  totalAccepted: number;
  totalDeclined: number;
  totalPending: number;
  totalRegistrations: number;
  totalAttendance: number;
}

export interface CreateEventInput {
  companyId?: string | null;
  title: string;
  category: EventCategory;
  description: string;
  objectives?: string | null;
  eventDate: string;
  startTime: string;
  endTime: string;
  eventType: EventType;
  venue?: string | null;
  meetingPlatform?: string | null;
  meetingLink?: string | null;
  organizerDepartmentId?: string | null;
  contactPersonName: string;
  contactDetails: string;
  targetType?: EventTargetType;
  targetCompanies?: string[] | null;
  targetLocations?: string[] | null;
  targetDepartments?: string[] | null;
  targetSections?: string[] | null;
  targetDesignations?: string[] | null;
  targetEmployeeIds?: string[] | null;
  isRegistrationRequired?: boolean;
  registrationDeadline?: string | null;
  maxCapacity?: number | null;
  allowGuestParticipation?: boolean;
  maxGuestsPerEmployee?: number;
  attachments?: EventAttachment[];
  bannerUrl?: string | null;
  status?: EventStatus;
  feedbackEnabled?: boolean;
}

export interface SubmitRsvpInput {
  rsvpStatus: EventRsvpStatus;
  rsvpNotes?: string | null;
}

export interface RegisterEventInput {
  guestCount?: number;
  specialRequirements?: string | null;
}

export interface RecordAttendanceInput {
  employeeId: string;
  attendanceStatus: EventAttendanceStatus;
  checkInMethod?: EventCheckInMethod;
  notes?: string | null;
}

export interface BulkAttendanceInput {
  attendanceRecords: {
    employeeId: string;
    attendanceStatus: EventAttendanceStatus;
    notes?: string;
  }[];
}

export interface QrCheckInInput {
  ticketCode?: string;
  employeeId?: string;
}

export interface SubmitFeedbackInput {
  overallRating: number;
  organizationRating: number;
  venueRating: number;
  contentRating: number;
  suggestions?: string | null;
  comments?: string | null;
  isAnonymous?: boolean;
}
