export type PollStatus = 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'CLOSED' | 'CANCELLED';

export type PollCategory =
  | 'WORKPLACE_ENVIRONMENT'
  | 'CANTEEN_FOOD'
  | 'POLICIES_BENEFITS'
  | 'SPORTS_EVENTS'
  | 'TRAINING_DEVELOPMENT'
  | 'EMPLOYEE_WELLBEING'
  | 'OPERATIONAL_IMPROVEMENT'
  | 'GENERAL';

export type PollTargetType = 'ALL' | 'MANAGEMENT' | 'CUSTOM';

export interface PollOption {
  id?: string;
  pollId?: string;
  optionText: string;
  displayOrder: number;
  voteCount?: number;
  percentage?: number;
}

export interface PollItem {
  id: string;
  companyId?: string | null;
  companyName?: string | null;
  title: string;
  description: string;
  category: PollCategory;
  status: PollStatus;
  startDate: string;
  closingDate: string;
  allowMultiple: boolean;
  isAnonymous: boolean;
  showResultsToEmployees: boolean;
  allowComments: boolean;
  targetType: PollTargetType;
  targetCompanies?: string[] | null;
  targetLocations?: string[] | null;
  targetDepartments?: string[] | null;
  targetDesignations?: string[] | null;
  targetEmployeeIds?: string[] | null;
  totalEligibleCount: number;
  totalVotesCount: number;
  turnoutPercentage?: number;
  options: PollOption[];
  hasVoted?: boolean;
  votedAt?: string | null;
  userSelectedOptionIds?: string[];
  commentsCount?: number;
  createdBy?: string | null;
  creatorName?: string | null;
  publishedBy?: string | null;
  publishedAt?: string | null;
  closedBy?: string | null;
  closedAt?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PollVoteInput {
  optionIds: string[];
  comment?: string;
}

export interface PollCommentItem {
  id: string;
  pollId: string;
  employeeName?: string | null;
  employeeCode?: string | null;
  commentText: string;
  createdAt: string;
}

export interface PollVoterRow {
  voteId: string;
  employeeId?: string;
  employeeCode?: string;
  fullName?: string;
  departmentName?: string;
  designationName?: string;
  locationName?: string;
  optionText?: string;
  votedAt: string;
}

export interface PollStats {
  totalPolls: number;
  draftCount: number;
  scheduledCount: number;
  activeCount: number;
  closedCount: number;
  cancelledCount: number;
  totalEligibleParticipants: number;
  totalVotesCast: number;
  overallParticipationRate: number;
}
