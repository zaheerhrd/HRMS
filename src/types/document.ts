export type DocumentCategoryCode =
  | 'IDENTITY'
  | 'EMPLOYMENT'
  | 'SALARY_COMP'
  | 'MOVEMENT'
  | 'DISCIPLINARY'
  | 'EDUCATIONAL'
  | 'TRAINING_CERT'
  | 'HEALTH_MEDICAL'
  | 'SEPARATION'
  | 'EMPLOYEE_UPLOADED';

export type DocumentStatus =
  | 'DRAFT'
  | 'PENDING_VERIFICATION'
  | 'VERIFIED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'SUPERSEDED'
  | 'ARCHIVED';

export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export type ConfidentialityLevel =
  | 'NORMAL'
  | 'CONFIDENTIAL'
  | 'HIGHLY_CONFIDENTIAL'
  | 'RESTRICTED';

export type AccessType =
  | 'VIEW'
  | 'DOWNLOAD'
  | 'PREVIEW'
  | 'VERIFY'
  | 'PRINT'
  | 'UPDATE'
  | 'DELETE';

export type DocumentSubView =
  | 'dashboard'
  | 'register'
  | 'categories'
  | 'cnic'
  | 'contracts'
  | 'letters'
  | 'verification'
  | 'expiry'
  | 'search'
  | 'reports'
  | 'settings';

export interface DocumentCategory {
  id: string;
  companyId?: string | null;
  categoryCode: DocumentCategoryCode | string;
  categoryName: string;
  description?: string | null;
  groupName: string;
  isMandatory: boolean;
  requiresExpiry: boolean;
  defaultAlertDays: number;
  confidentialityDefault: ConfidentialityLevel;
  allowedMimeTypes?: string | null;
  maxFileSizeMb: number;
  requiresVerification: boolean;
  allowEmployeeUpload: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  displayOrder: number;
  documentCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeDocument {
  id: string;
  companyId?: string | null;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  designationName?: string;
  documentReference?: string | null;
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  documentType: string;
  documentTitle: string;
  documentNumber?: string | null;
  maskedDocumentNumber?: string | null;
  description?: string | null;
  issuingAuthority?: string | null;
  issueDate?: string | null;
  effectiveDate?: string | null;
  expiryDate?: string | null;
  hasExpiry: boolean;
  fileUrl?: string | null;
  hasStoredFile?: boolean;
  fileName?: string | null;
  fileSizeBytes?: number | null;
  fileMimeType?: string | null;
  verificationStatus: VerificationStatus;
  verifiedBy?: string | null;
  verifiedByName?: string | null;
  verifiedDate?: string | null;
  verificationRemarks?: string | null;
  rejectionReason?: string | null;
  confidentialityLevel: ConfidentialityLevel;
  currentVersionNumber: number;
  relatedModule?: string | null;
  relatedRecordId?: string | null;
  relatedRecordReference?: string | null;
  isArchived: boolean;
  isOriginalVerified: boolean;
  uploadedByUserId?: string | null;
  uploadedByName?: string | null;
  uploadedByRole: 'HR_STAFF' | 'EMPLOYEE_ESS' | 'ADMIN' | string;
  retentionDate?: string | null;
  remarks?: string | null;
  status: DocumentStatus | string;
  metadataJson?: Record<string, any> | null;
  versionCount?: number;
  versions?: DocumentVersion[];
  daysToExpiry?: number | null;
  expiryState?: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NO_EXPIRY';
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersion {
  id: string;
  documentId: string;
  versionNumber: number;
  fileUrl: string | null;
  hasStoredFile?: boolean;
  fileName?: string | null;
  fileSizeBytes?: number | null;
  fileMimeType?: string | null;
  changeReason?: string | null;
  uploadedByUserId?: string | null;
  uploadedByName?: string | null;
  createdAt: string;
}

export interface DocumentExpiryAlert {
  id: string;
  documentId: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  documentTitle?: string;
  documentType?: string;
  alertDaysThreshold: number;
  alertDate: string;
  expiryDate: string;
  alertStatus: 'PENDING' | 'NOTIFIED' | 'ESCALATED' | 'RESOLVED' | 'DISMISSED';
  notifiedAt?: string | null;
  notifiedToUserIds?: string | null;
  actionTaken?: string | null;
  createdAt: string;
}

export interface DocumentAccessLog {
  id: string;
  documentId: string;
  documentTitle?: string;
  employeeId?: string | null;
  employeeName?: string | null;
  userId?: string | null;
  userName?: string | null;
  accessType: AccessType;
  ipAddress?: string | null;
  userAgent?: string | null;
  confidentialityLevel?: string | null;
  justificationReason?: string | null;
  accessedAt: string;
}

export interface DocumentRetentionPolicy {
  id: string;
  companyId?: string | null;
  policyName: string;
  categoryCode: string;
  retentionYears: number;
  retentionTrigger: 'CREATION_DATE' | 'SEPARATION_DATE' | 'EXPIRY_DATE';
  actionOnExpiry: 'ARCHIVE' | 'PURGE_REVIEW' | 'ANONYMIZE';
  description?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDashboardStats {
  totalDocuments: number;
  uploadedThisMonth: number;
  pendingVerification: number;
  verifiedDocuments: number;
  expiringIn30Days: number;
  expiringIn60Days: number;
  expiringIn90Days: number;
  expiredDocuments: number;
  missingMandatoryCnicCount: number;
  missingContractsCount: number;
  confidentialCount: number;
  categoriesSummary: {
    categoryCode: string;
    categoryName: string;
    count: number;
  }[];
  recentUploads: EmployeeDocument[];
  urgentAlerts: DocumentExpiryAlert[];
}
