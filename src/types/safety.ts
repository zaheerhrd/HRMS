export type SafetySubView =
  | 'dashboard'
  | 'medical-records'
  | 'medical-fitness'
  | 'incidents'
  | 'investigations'
  | 'capa'
  | 'first-aid'
  | 'claims'
  | 'providers'
  | 'safety-training'
  | 'ppe'
  | 'welfare-facilities'
  | 'welfare-requests'
  | 'inspections'
  | 'hazards'
  | 'reports'
  | 'settings';

export type MedicalFitnessResult =
  | 'FIT'
  | 'FIT_WITH_RESTRICTIONS'
  | 'TEMPORARILY_UNFIT'
  | 'UNFIT'
  | 'EXPIRED'
  | 'PENDING_REVIEW';

export type ExaminationType =
  | 'PRE_EMPLOYMENT'
  | 'ANNUAL_ROUTINE'
  | 'POST_INCIDENT'
  | 'RETURN_TO_WORK'
  | 'HAZARDOUS_EXPOSURE'
  | 'EXIT_EXAM'
  | 'SPECIAL_FITNESS';

export type IncidentSeverity =
  | 'NEAR_MISS'
  | 'FIRST_AID_ONLY'
  | 'MINOR_INJURY'
  | 'MAJOR_LOST_TIME'
  | 'HOSPITALIZATION'
  | 'FATALITY';

export type IncidentCategory =
  | 'MACHINERY_PINCH'
  | 'THERMAL_BURN'
  | 'CUT_LACERATION'
  | 'SLIP_TRIP_FALL'
  | 'CHEMICAL_EXPOSURE'
  | 'ERGONOMIC_STRAIN'
  | 'ELECTRICAL'
  | 'FIRE_EXPLOSION'
  | 'VEHICLE_FORKLIFT'
  | 'OTHER';

export type IncidentStatus =
  | 'REPORTED'
  | 'UNDER_INVESTIGATION'
  | 'CAPA_ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED';

export type InvestigationMethodology =
  | 'FIVE_WHYS'
  | 'FISHBONE_ISHIKAWA'
  | 'ROOT_CAUSE_ANALYSIS'
  | 'FAULT_TREE'
  | 'BOWTIE';

export type CapaCategory =
  | 'ENGINEERING_CONTROL'
  | 'ADMINISTRATIVE_CONTROL'
  | 'PPE_UPGRADE'
  | 'TRAINING_REFRESHER'
  | 'MACHINE_GUARDING'
  | 'PROCEDURE_UPDATE'
  | 'MAINTENANCE';

export type CapaPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type CapaStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'VERIFIED' | 'CANCELLED';

export type FirstAidStationType =
  | 'BOX_WALL_MOUNTED'
  | 'PORTABLE_KIT'
  | 'AMBULANCE_BAG'
  | 'DISPENSARY_CABINET';

export type FirstAidBoxStatus =
  | 'OPERATIONAL'
  | 'LOW_STOCK'
  | 'EXPIRED_ITEMS'
  | 'UNDER_INSPECTION'
  | 'MAINTENANCE_REQUIRED';

export type MedicalClaimCategory =
  | 'OPD_CONSULTATION'
  | 'IPD_HOSPITALIZATION'
  | 'DIAGNOSTIC_LAB'
  | 'PRESCRIPTION_MEDS'
  | 'DENTAL'
  | 'OPTICAL'
  | 'MATERNITY'
  | 'EMERGENCY_PESSI';

export type MedicalClaimStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'REJECTED'
  | 'PAID_VIA_PAYROLL';

export type MedicalProviderType =
  | 'HOSPITAL'
  | 'DIAGNOSTIC_LAB'
  | 'SPECIALIST_CLINIC'
  | 'PHARMACY'
  | 'EMERGENCY_CENTRE';

export type PpeCategory =
  | 'HEAD_PROTECTION'
  | 'EYE_FACE'
  | 'HEARING'
  | 'RESPIRATORY'
  | 'HAND_PROTECTION'
  | 'FOOT_SAFETY'
  | 'BODY_HEAT_RESISTANT'
  | 'HIGH_VISIBILITY';

export type WelfareFacilityCategory =
  | 'RO_DRINKING_WATER'
  | 'CANTEEN_CAFETERIA'
  | 'PRAYER_AREA'
  | 'REST_ROOM'
  | 'SANITATION_TOILETS'
  | 'CHANGING_ROOM'
  | 'DAYCARE'
  | 'DISPENSARY';

export type WelfareRequestCategory =
  | 'MEDICAL_AID'
  | 'EMERGENCY_LOAN_ASSISTANCE'
  | 'CANTEEN_FEEDBACK'
  | 'WATER_QUALITY_ISSUE'
  | 'SANITATION_MAINTENANCE'
  | 'TRANSPORTATION'
  | 'PRAYER_AREA_UPGRADE'
  | 'OTHER';

export type HazardRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface EmployeeMedicalRecord {
  id: string;
  companyId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationName?: string;
  recordReference: string;
  examinationType: ExaminationType;
  examinationDate: string;
  medicalProviderId?: string | null;
  providerName?: string | null;
  examiningDoctor?: string | null;
  fitnessResult: MedicalFitnessResult;
  fitnessValidUntil?: string | null;
  workRestrictions?: string | null;
  confidentialDiagnosis?: string | null;
  bloodGroup?: string | null;
  visionCheck?: string | null;
  hearingCheck?: string | null;
  respiratoryFitTest?: string | null;
  followUpRequired?: boolean;
  followUpDueDate?: string | null;
  nextExaminationDate?: string | null;
  certificateUrl?: string | null;
  isConfidential: boolean;
  remarks?: string | null;
  recordedByUserId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MedicalProvider {
  id: string;
  companyId: string;
  providerCode: string;
  providerName: string;
  providerType: MedicalProviderType;
  address?: string | null;
  city: string;
  province: string;
  contactPhone?: string | null;
  contactEmail?: string | null;
  focalPersonName?: string | null;
  focalPersonDesignation?: string | null;
  servicesOffered?: string | null;
  panelDiscountPercent: string | number;
  agreementStartDate?: string | null;
  agreementEndDate?: string | null;
  billingArrangement: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'EXPIRED';
  isPanelProvider: boolean;
  agreementDocUrl?: string | null;
  remarks?: string | null;
  createdAt: string;
}

export interface WorkplaceIncident {
  id: string;
  companyId: string;
  locationId?: string | null;
  locationName?: string;
  departmentId?: string | null;
  departmentName?: string;
  incidentReference: string;
  incidentCategory: IncidentCategory;
  incidentSeverity: IncidentSeverity;
  incidentDate: string;
  incidentTime?: string | null;
  specificArea: string;
  title: string;
  description: string;
  immediateActionTaken?: string | null;
  affectedPersonType: 'EMPLOYEE' | 'CONTRACTOR_WORKER' | 'VISITOR';
  reportedByEmployeeId?: string | null;
  reportedByName?: string | null;
  reportedDate: string;
  witnessNames?: string | null;
  equipmentMachineryInvolved?: string | null;
  supervisorInCharge?: string | null;
  status: IncidentStatus;
  isInjuryInvolved: boolean;
  isLostTimeInjury: boolean;
  lostWorkDays: number;
  closureDate?: string | null;
  closureRemarks?: string | null;
  evidenceDocUrls?: string | null;
  createdAt: string;
  updatedAt: string;
  injuries?: WorkplaceInjury[];
  investigation?: IncidentInvestigation | null;
  capas?: SafetyCapa[];
}

export interface WorkplaceInjury {
  id: string;
  incidentId: string;
  employeeId?: string | null;
  employeeName?: string;
  employeeCode?: string;
  contractorWorkerName?: string | null;
  injuryType: string;
  bodyPartAffected?: string | null;
  injurySeverity: 'MINOR' | 'MODERATE' | 'SEVERE' | 'FATAL';
  firstAidProvidedOnSpot: boolean;
  firstAiderName?: string | null;
  referredToHospital: boolean;
  hospitalId?: string | null;
  hospitalName?: string | null;
  admittedToHospital: boolean;
  daysHospitalized: number;
  resumptionDate?: string | null;
  medicalClearanceSubmitted: boolean;
  pessiInjuryReportFiled: boolean;
  pessiReportRef?: string | null;
  injuryDescription?: string | null;
  treatmentNotes?: string | null;
  createdAt: string;
}

export interface IncidentInvestigation {
  id: string;
  incidentId: string;
  incidentReference?: string;
  incidentTitle?: string;
  investigationReference: string;
  leadInvestigatorUserId?: string | null;
  leadInvestigatorName: string;
  investigationTeamMembers?: string | null;
  startDate: string;
  targetCompletionDate?: string | null;
  actualCompletionDate?: string | null;
  investigationMethodology: InvestigationMethodology;
  immediateCauses: string;
  rootCauses: string;
  contributingFactors?: string | null;
  investigationFindings: string;
  investigationRecommendations: string;
  reportDocUrl?: string | null;
  status: 'IN_PROGRESS' | 'REPORT_SUBMITTED' | 'APPROVED' | 'CAPA_TRACKING';
  reviewedByUserId?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SafetyCapa {
  id: string;
  companyId: string;
  incidentId?: string | null;
  investigationId?: string | null;
  actionReference: string;
  actionCategory: CapaCategory;
  actionDescription: string;
  assignedToUserId?: string | null;
  assignedToName: string;
  assignedDepartment?: string | null;
  priority: CapaPriority;
  targetDate: string;
  completionDate?: string | null;
  evidenceNotes?: string | null;
  evidenceDocUrl?: string | null;
  verificationStatus: 'PENDING_COMPLETION' | 'VERIFIED_EFFECTIVE' | 'REOPENED';
  verifiedByUserId?: string | null;
  verifiedDate?: string | null;
  status: CapaStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FirstAidStation {
  id: string;
  companyId: string;
  locationId?: string | null;
  locationName?: string;
  stationCode: string;
  stationName: string;
  stationType: FirstAidStationType;
  exactLocation: string;
  focalFirstAiderEmployeeId?: string | null;
  focalFirstAiderName?: string | null;
  trainedPersonnelCount: number;
  hasEyewash: boolean;
  hasOxygenCylinder: boolean;
  hasStretcher: boolean;
  lastInspectionDate?: string | null;
  nextInspectionDueDate?: string | null;
  boxStatus: FirstAidBoxStatus;
  inspectionRemarks?: string | null;
  suppliesCount?: number;
  lowStockCount?: number;
  expiredCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface FirstAidSupply {
  id: string;
  stationId: string;
  stationName?: string;
  itemName: string;
  category: string;
  currentQuantity: number;
  minimumRequiredQuantity: number;
  unitOfMeasure: string;
  expiryDate?: string | null;
  isExpired: boolean;
  isLowStock: boolean;
  lastRestockedDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FirstAidIncidentLog {
  id: string;
  companyId: string;
  stationId?: string | null;
  stationName?: string;
  incidentId?: string | null;
  employeeId?: string | null;
  personName: string;
  personType: 'EMPLOYEE' | 'CONTRACTOR_WORKER' | 'VISITOR';
  treatmentDate: string;
  treatmentTime?: string | null;
  natureOfComplaint: string;
  firstAidAdministered: string;
  suppliesConsumed?: string | null;
  administeredBy: string;
  referredToDoctor: boolean;
  fitToResumeDuty: boolean;
  remarks?: string | null;
  createdAt: string;
}

export interface MedicalClaim {
  id: string;
  companyId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  claimReference: string;
  claimCategory: MedicalClaimCategory;
  patientRelation: 'SELF' | 'SPOUSE' | 'CHILD' | 'PARENT';
  patientName: string;
  treatmentStartDate: string;
  treatmentEndDate?: string | null;
  hospitalClinicName: string;
  doctorName?: string | null;
  illnessDiagnosis: string;
  totalClaimedAmount: number | string;
  totalApprovedAmount: number | string;
  totalRejectedAmount: number | string;
  companyPayableAmount: number | string;
  employeePayableAmount: number | string;
  status: MedicalClaimStatus;
  pessiClaimEligible: boolean;
  paymentMethod: string;
  paymentReference?: string | null;
  paymentDate?: string | null;
  reviewedByUserId?: string | null;
  reviewedDate?: string | null;
  reviewNotes?: string | null;
  receiptsDocUrls?: string | null;
  prescriptionsDocUrls?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SafetyTrainingSchedule {
  id: string;
  companyId: string;
  safetyTopicCategory: string;
  topicName: string;
  targetDepartment: string;
  mandatoryForRoles?: string | null;
  validityMonths: number;
  trainerType: 'INTERNAL_EHS' | 'EXTERNAL_CERTIFIED' | 'CIVIL_DEFENSE_RESCUE';
  trainerName?: string | null;
  scheduledDate: string;
  venue: string;
  durationHours: number | string;
  totalEnrolled: number;
  totalAttended: number;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  completionReportUrl?: string | null;
  remarks?: string | null;
  createdAt: string;
}

export interface PpeAssignment {
  id: string;
  companyId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  ppeCategory: PpeCategory;
  itemName: string;
  sizeSpecification?: string | null;
  quantityIssued: number;
  issueDate: string;
  expectedReplacementDate?: string | null;
  actualReturnDate?: string | null;
  itemCondition: 'NEW' | 'GOOD' | 'REPLACED_WORN' | 'LOST_DAMAGED';
  isSerialized: boolean;
  assetSerialNumber?: string | null;
  issuedByUserId?: string | null;
  acknowledgedByEmployee: boolean;
  acknowledgementDate?: string | null;
  replacementReason?: string | null;
  status: 'ACTIVE_ISSUED' | 'EXPIRED_REPLACEMENT_DUE' | 'RETURNED' | 'WRITTEN_OFF';
  remarks?: string | null;
  createdAt: string;
}

export interface WelfareFacility {
  id: string;
  companyId: string;
  locationId?: string | null;
  locationName?: string;
  facilityCode: string;
  facilityName: string;
  facilityCategory: WelfareFacilityCategory;
  specificLocation: string;
  capacity: number;
  focalPersonName?: string | null;
  maintenanceFrequency: string;
  lastInspectionDate?: string | null;
  nextInspectionDueDate?: string | null;
  cleanlinessRating: 'EXCELLENT' | 'GOOD' | 'NEEDS_ATTENTION' | 'POOR';
  functionalityStatus: 'OPERATIONAL' | 'UNDER_MAINTENANCE' | 'OUT_OF_ORDER';
  status: 'ACTIVE' | 'INACTIVE';
  remarks?: string | null;
  createdAt: string;
}

export interface WelfareFacilityInspection {
  id: string;
  facilityId: string;
  facilityName?: string;
  facilityCategory?: string;
  inspectionDate: string;
  inspectorUserId?: string | null;
  inspectorName: string;
  hygieneCleanlinessScore: number;
  waterTestedTds?: number | null;
  observedDeficiencies?: string | null;
  correctiveActionRecommended?: string | null;
  assignedTo?: string | null;
  rectificationTargetDate?: string | null;
  rectifiedDate?: string | null;
  inspectionOutcome: 'SATISFACTORY' | 'ACTION_REQUIRED' | 'CRITICAL_DEFICIENCY';
  status: 'COMPLETED' | 'PENDING_RECTIFICATION' | 'RECTIFIED';
  createdAt: string;
}

export interface EmployeeWelfareRequest {
  id: string;
  companyId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  requestReference: string;
  requestCategory: WelfareRequestCategory;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  isConfidential: boolean;
  subject: string;
  description: string;
  supportingDocUrl?: string | null;
  assignedDepartment: string;
  assignedToUserId?: string | null;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';
  resolutionDetails?: string | null;
  resolvedDate?: string | null;
  employeeFeedbackRating?: number | null;
  employeeFeedbackRemarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SafetyInspection {
  id: string;
  companyId: string;
  locationId?: string | null;
  locationName?: string;
  inspectionReference: string;
  inspectionTitle: string;
  inspectionType: string;
  departmentArea: string;
  inspectionDate: string;
  inspectorName: string;
  inspectorRole?: string | null;
  totalCheckpoints: number;
  passedCheckpoints: number;
  failedCheckpoints: number;
  hazardRating: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  summaryObservations: string;
  requiredActions?: string | null;
  reportDocUrl?: string | null;
  status: 'SCHEDULED' | 'COMPLETED' | 'ACTION_PENDING';
  createdAt: string;
}

export interface WorkplaceHazard {
  id: string;
  companyId: string;
  reportReference: string;
  hazardType: string;
  specificLocation: string;
  description: string;
  isNearMiss: boolean;
  nearMissPotentialConsequence?: string | null;
  riskLevel: HazardRiskLevel;
  isAnonymous: boolean;
  reportedByEmployeeId?: string | null;
  reportedByName?: string | null;
  reportedDate: string;
  immediateActionTaken?: string | null;
  correctiveActionRequired?: string | null;
  assignedToUserId?: string | null;
  targetClosureDate?: string | null;
  closureDate?: string | null;
  closureRemarks?: string | null;
  status: 'OPEN' | 'IN_PROGRESS' | 'MITIGATED' | 'CLOSED';
  photoUrl?: string | null;
  createdAt: string;
}

export interface SafetyDashboardStats {
  totalEmployeesCovered: number;
  medicallyFitCount: number;
  fitWithRestrictionsCount: number;
  unfitOrExpiredCount: number;
  fitnessCompliancePercent: number;
  totalIncidentsYTD: number;
  lostTimeInjuriesCount: number;
  daysWithoutLostTimeInjury: number;
  activeCapasCount: number;
  capaResolutionRate: number;
  firstAidStationsCount: number;
  lowStockStationsCount: number;
  pendingMedicalClaimsCount: number;
  totalMedicalClaimsAmountPaid: number;
  activePanelHospitalsCount: number;
  activePpeAssignmentsCount: number;
  welfareFacilitiesCount: number;
  openWelfareRequestsCount: number;
  openHazardsCount: number;
  nearMissesReportedCount: number;
}
