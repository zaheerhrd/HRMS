export type AssetSubView =
  | 'dashboard'
  | 'register'
  | 'categories'
  | 'assignments'
  | 'transfers'
  | 'returns'
  | 'damage-loss'
  | 'repairs'
  | 'clearance'
  | 'history'
  | 'reports'
  | 'settings';

export type AssetType = 'SERIALIZED' | 'NON_SERIALIZED_QUANTITY';

export type DeviceType =
  | 'LAPTOP'
  | 'DESKTOP'
  | 'MONITOR'
  | 'PRINTER'
  | 'MOBILE'
  | 'SIM'
  | 'VEHICLE'
  | 'FUEL_CARD'
  | 'UNIFORM'
  | 'PPE'
  | 'TOOL'
  | 'FURNITURE'
  | 'MACHINERY'
  | 'OFFICE_EQUIPMENT'
  | 'OTHER';

export type AssetStatus =
  | 'AVAILABLE'
  | 'ASSIGNED'
  | 'IN_REPAIR'
  | 'DAMAGED'
  | 'LOST'
  | 'UNDER_INVESTIGATION'
  | 'RETURNED'
  | 'IN_STORAGE'
  | 'RESERVED'
  | 'DISPOSED'
  | 'SCRAPPED'
  | 'RETIRED';

export type AssetCondition =
  | 'NEW'
  | 'EXCELLENT'
  | 'GOOD'
  | 'FAIR'
  | 'POOR'
  | 'DAMAGED'
  | 'NON_FUNCTIONAL';

export interface AssetCategory {
  id: string;
  companyId: string;
  categoryCode: string;
  categoryName: string;
  description?: string | null;
  parentCategoryId?: string | null;
  parentCategoryName?: string | null;
  assetType: AssetType;
  requiresSerialNumber: boolean;
  requiresRegistrationNumber: boolean;
  requiresEmployeeAssignment: boolean;
  requiresReturn: boolean;
  requiresClearance: boolean;
  depreciationApplicable: boolean;
  maintenanceApplicable: boolean;
  isActive: boolean;
  totalAssetsCount?: number;
  assignedAssetsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssetSpecifications {
  // IT specs
  processor?: string;
  ram?: string;
  storage?: string;
  operatingSystem?: string;
  macAddress?: string;
  hostname?: string;
  screenSize?: string;
  antivirusInstalled?: boolean;

  // Mobile / SIM specs
  imei1?: string;
  imei2?: string;
  simNumber?: string;
  msisdn?: string; // Phone number
  iccid?: string;
  networkCarrier?: string;

  // Vehicle specs
  registrationNumber?: string;
  engineNumber?: string;
  chassisNumber?: string;
  fuelType?: 'PETROL' | 'DIESEL' | 'HYBRID' | 'ELECTRIC' | 'CNG';
  year?: number;
  color?: string;
  registrationExpiry?: string;
  insuranceExpiry?: string;
  fitnessExpiry?: string;

  // Fuel Card specs
  cardNumber?: string;
  cardProvider?: string;
  monthlyLimitPkr?: number;
  approvedLimitPkr?: number;
  cardExpiry?: string;

  // Uniform / PPE specs
  uniformType?: string;
  size?: string;
  gender?: string;
  fabricType?: string;
  safetyRating?: string;
  ppeType?: string;

  // Tool / Equipment specs
  toolCategory?: string;
  powerSource?: string;
  calibrationRequired?: boolean;
  lastCalibrationDate?: string;
  nextCalibrationDate?: string;

  // Generic custom properties
  [key: string]: any;
}

export interface Asset {
  id: string;
  companyId: string;
  assetCode: string;
  categoryId: string;
  categoryName?: string;
  categoryCode?: string;
  assetName: string;
  description?: string | null;
  manufacturer?: string | null;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  identificationNumber?: string | null;
  deviceType?: DeviceType | string | null;
  specifications?: AssetSpecifications | null;
  purchaseDate?: string | null;
  purchaseCost?: string | number | null;
  supplierVendor?: string | null;
  invoiceReference?: string | null;
  warrantyStart?: string | null;
  warrantyEnd?: string | null;
  currentLocationId?: string | null;
  currentLocationName?: string | null;
  currentDepartmentId?: string | null;
  currentDepartmentName?: string | null;
  currentCustodianEmployeeId?: string | null;
  currentCustodianName?: string | null;
  currentCustodianCode?: string | null;
  isQuantityBased: boolean;
  totalQuantity: number;
  availableQuantity: number;
  assignedQuantity: number;
  status: AssetStatus;
  condition: AssetCondition;
  ownership: 'COMPANY_OWNED' | 'LEASED' | 'RENTED';
  usefulLifeYears?: number | null;
  disposalDate?: string | null;
  disposalReason?: string | null;
  remarks?: string | null;
  supportingDocumentUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssetAssignment {
  id: string;
  companyId: string;
  assignmentNumber: string;
  assetId: string;
  assetCode?: string;
  assetName?: string;
  categoryName?: string;
  deviceType?: string;
  serialNumber?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  designationTitle?: string;
  locationId?: string | null;
  locationName?: string | null;
  departmentId?: string | null;
  positionId?: string | null;
  quantity: number;
  assignedDate: string;
  expectedReturnDate?: string | null;
  actualReturnDate?: string | null;
  conditionAtIssue: AssetCondition;
  conditionAtReturn?: AssetCondition | null;
  issuedByUserId?: string | null;
  issuedByName?: string | null;
  receivedByUserId?: string | null;
  employeeAcknowledged: boolean;
  acknowledgementDate?: string | null;
  status: 'ACTIVE' | 'RETURNED' | 'TRANSFERRED' | 'REPLACED' | 'DAMAGED' | 'LOST';
  remarks?: string | null;
  supportingDocumentUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssetTransfer {
  id: string;
  companyId: string;
  transferNumber: string;
  assetId: string;
  assetCode?: string;
  assetName?: string;
  fromEmployeeId?: string | null;
  fromEmployeeName?: string | null;
  fromEmployeeCode?: string | null;
  toEmployeeId?: string | null;
  toEmployeeName?: string | null;
  toEmployeeCode?: string | null;
  fromLocationId?: string | null;
  fromLocationName?: string | null;
  toLocationId?: string | null;
  toLocationName?: string | null;
  fromDepartmentId?: string | null;
  fromDepartmentName?: string | null;
  toDepartmentId?: string | null;
  toDepartmentName?: string | null;
  transferDate: string;
  reason: string;
  condition: AssetCondition;
  status: 'SUBMITTED' | 'APPROVED' | 'IN_TRANSIT' | 'COMPLETED' | 'REJECTED';
  approvedByUserId?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  remarks?: string | null;
  supportingDocumentUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssetReturn {
  id: string;
  companyId: string;
  returnNumber: string;
  assignmentId?: string | null;
  assetId: string;
  assetCode?: string;
  assetName?: string;
  categoryName?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  returnDate: string;
  returnReason: 'SEPARATION' | 'TRANSFER' | 'REPLACEMENT' | 'REPAIR' | 'END_OF_NEED' | 'NORMAL';
  conditionAtReturn: AssetCondition;
  accessoriesReturned?: string | null;
  missingItems?: string | null;
  damageNoted: boolean;
  damageDeductionRequired: boolean;
  receivedByUserId?: string | null;
  receivedByName?: string | null;
  employeeAcknowledged: boolean;
  status: 'PENDING_INSPECTION' | 'INSPECTED' | 'COMPLETED';
  remarks?: string | null;
  supportingDocumentUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssetDamageLossReport {
  id: string;
  companyId: string;
  incidentNumber: string;
  incidentType: 'DAMAGE' | 'LOSS';
  assetId: string;
  assetCode?: string;
  assetName?: string;
  employeeId?: string | null;
  employeeName?: string | null;
  employeeCode?: string | null;
  incidentDate: string;
  lastKnownLocation?: string | null;
  description: string;
  circumstances?: string | null;
  damageType?: string | null;
  condition?: string | null;
  estimatedCost?: string | number | null;
  actualCost?: string | number | null;
  policeReportReference?: string | null;
  employeeStatement?: string | null;
  managerRemarks?: string | null;
  hrInvestigation?: string | null;
  investigationOutcome?: 'REPAIRABLE' | 'SCRAP' | 'FOUND' | 'RECOVERED' | 'EMPLOYEE_RESPONSIBILITY' | 'COMPANY_LOSS' | 'UNDER_INVESTIGATION' | string;
  financialRecoveryApproved: boolean;
  recoveryAmount?: string | number | null;
  payrollAdjustmentId?: string | null;
  approvedByUserId?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  status: 'REPORTED' | 'UNDER_INVESTIGATION' | 'RESOLVED' | 'CLOSED';
  remarks?: string | null;
  supportingDocumentUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssetRepair {
  id: string;
  companyId: string;
  repairNumber: string;
  assetId: string;
  assetCode?: string;
  assetName?: string;
  problemDescription: string;
  reportedDate: string;
  vendorTechnician?: string | null;
  repairStartDate?: string | null;
  repairEndDate?: string | null;
  estimatedCost?: string | number | null;
  actualCost?: string | number | null;
  warrantyClaim: boolean;
  repairDescription?: string | null;
  partsReplaced?: string | null;
  conditionAfterRepair?: string | null;
  status: 'REPORTED' | 'APPROVED' | 'SENT_FOR_REPAIR' | 'UNDER_REPAIR' | 'REPAIRED' | 'RETURNED_TO_STORE' | 'NOT_REPAIRABLE' | 'CANCELLED';
  approvedByUserId?: string | null;
  approvedByName?: string | null;
  remarks?: string | null;
  invoiceDocumentUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssetClearanceRequest {
  id: string;
  companyId: string;
  clearanceNumber: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  designationTitle?: string;
  separationDate?: string | null;
  status: 'PENDING' | 'IN_PROGRESS' | 'PARTIALLY_CLEARED' | 'CLEARED' | 'EXCEPTION_APPROVED' | 'ON_HOLD';
  totalAssetsIssued: number;
  returnedAssetsCount: number;
  pendingAssetsCount: number;
  exceptionReason?: string | null;
  exceptionApprovedByUserId?: string | null;
  clearedAt?: string | null;
  clearedByUserId?: string | null;
  remarks?: string | null;
  activeItems?: {
    assignmentId: string;
    assetId: string;
    assetCode: string;
    assetName: string;
    categoryName: string;
    assignedDate: string;
    condition: string;
    isReturned: boolean;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface AssetSettings {
  id?: string;
  companyId: string;
  assetTagPrefix: string;
  warrantyExpiryAlertDays: number;
  requireEmployeeAcknowledgement: boolean;
  requireClearanceForExit: boolean;
  allowSelfServiceReporting: boolean;
  autoBlockDisposedAssets: boolean;
  updatedAt?: string;
}

export interface AssetDashboardStats {
  totalAssets: number;
  availableAssets: number;
  assignedAssets: number;
  inRepairAssets: number;
  damagedAssets: number;
  lostAssets: number;
  returnedThisMonth: number;
  pendingReturns: number;
  pendingClearanceCases: number;
  pendingDamageLossCases: number;
  totalAssetValue: number;
  byCategory: { category: string; count: number; value: number }[];
  byStatus: { status: string; count: number }[];
  byLocation: { location: string; count: number }[];
  recentAssignments: AssetAssignment[];
}
