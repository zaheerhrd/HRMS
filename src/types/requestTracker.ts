export type RequestModule =
  | 'LEAVE'
  | 'LOAN'
  | 'ATTENDANCE_REGULARIZATION'
  | 'OVERTIME'
  | 'CLAIM'
  | 'PROFILE_CHANGE'
  | 'HR_SERVICE'
  | 'TRAINING'
  | 'GRIEVANCE'
  | 'SUGGESTION'
  | 'PF_WITHDRAWAL'
  | 'RESIGNATION';

export type DisplayStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'PENDING_APPROVAL'
  | 'IN_PROCESS'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED_FOR_CORRECTION'
  | 'CANCELLED'
  | 'COMPLETED';

export interface RequestSummaryCounts {
  total: number;
  draft: number;
  submitted: number;
  pendingApproval: number;
  inProcess: number;
  approved: number;
  rejected: number;
  returnedForCorrection: number;
  cancelled: number;
  completed: number;
}

export interface TimelineEvent {
  title: string;
  date: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  comments?: string;
  statusBadge?: DisplayStatus;
}

export interface TrackedRequest {
  id: string;
  rawId: string;
  reference: string;
  module: RequestModule;
  moduleLabel: string;
  requestType: string;
  description: string;
  remarks?: string | null;
  submissionDate: string;
  lastUpdatedDate: string;
  internalStatus: string;
  displayStatus: DisplayStatus;
  pendingApprover?: string | null;
  amount?: number | null;
  supportingDocUrl?: string | null;
  canCancel: boolean;
  targetSubView?: string;
}

export interface RequestDetailResponse {
  request: TrackedRequest;
  originalFields: Record<string, any>;
  timeline: TimelineEvent[];
}

export interface RequestTrackerFilterParams {
  employeeId: string;
  companyId?: string;
  module?: RequestModule | 'ALL';
  displayStatus?: DisplayStatus | 'ALL' | 'ACTIVE' | 'PENDING' | 'COMPLETED' | 'CANCELLED';
  searchQuery?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: 'newest' | 'oldest' | 'lastUpdated';
  page?: number;
  pageSize?: number;
}
