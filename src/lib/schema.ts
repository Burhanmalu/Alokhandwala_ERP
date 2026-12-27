// ALOKHANDWALA - TypeScript Data Types & Schema Definitions

export type UserRole = 'ADMIN' | 'SUPERVISOR' | 'WORKER' | 'ACCOUNTANT' | 'CLIENT';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  password?: string;
  assignedSupervisorId?: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  customerCode: string; // CUST-0001
  companyName: string;
  referenceName?: string;
  contactPerson: string;
  phone: string;
  alternatePhone?: string;
  email?: string;
  billingAddress: string;
  city?: string;
  state?: string;
  gstin?: string;
  reviewFlag?: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
  creditLimit: number;
  outstandingBalance: number;
  sitesCount: number;
  projectsCount: number;
  activeRentalsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Site {
  id: string;
  siteCode: string; // SITE-0001
  customerId: string;
  customerName?: string;
  siteName: string;
  siteAddress: string;
  latitude?: number;
  longitude?: number;
  locationType?: 'ON_SITE' | 'NOT_ON_SITE';
  locationAccuracyMeters?: number;
  houseNumber?: string;
  street?: string;
  locality?: string;
  pincode?: string;
  isLocationConfirmed?: boolean;
  landmark?: string;
  city: string;
  state: string;
  contactPerson?: string;
  contactPhone?: string;
  referralName?: string;
  assignedSupervisorId?: string;
  supervisorName?: string;
  hasClientGst?: boolean;
  clientGstNumber?: string;
  gstin?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

export interface SiteMeasurement {
  id: string;
  siteId: string;
  projectId?: string;
  width: number;
  depth?: number;
  height: number;
  length: number;
  elevationAreaSqFt?: number;
  unit: 'METERS' | 'FEET';
  measurementType: 'FAÇADE_SCAFFOLD' | 'TOWER_SCAFFOLD' | 'CUP_LOCK_SYSTEM' | 'HEAVY_DUTY_SHORING' | 'SUSPENDED_CRADLE';
  description?: string;
  measuredBy: string;
  measuredAt: string;
}

export interface FileAttachment {
  id: string;
  entityType: 'SITE_INSPECTION' | 'INSTALLATION' | 'SHIFTING' | 'DISMANTLING' | 'DAMAGED_PROOF' | 'AGREEMENT';
  entityId: string;
  fileName: string;
  fileUrl: string;
  fileSizeBytes: number;
  mimeType: string;
  stageLabel?: 'BEFORE_INSTALLATION' | 'AFTER_INSTALLATION' | 'BEFORE_SHIFTING' | 'AFTER_SHIFTING' | 'DISMANTLED' | 'DAMAGED' | 'SITE_INSPECTION';
  uploadedBy: string;
  uploaderName?: string;
  createdAt: string;
}

export type QuotationStatus = 
  | 'DRAFT'
  | 'SENT'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED';

export interface QuotationMaterialItem {
  id?: string;
  materialId?: string;
  itemCode: string;
  materialName: string;
  categoryName?: string;
  unit: string;
  quantity: number;
  monthlyRentalRate?: number;
  totalMonthlyRent?: number;
  remarks?: string;
}

export interface Quotation {
  id: string;
  quotationNumber: string; // e.g. QTN-000001
  projectId: string;
  projectCode: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  siteId: string;
  siteName: string;
  siteAddress: string;
  latitude?: number;
  longitude?: number;
  locationType?: 'ON_SITE' | 'NOT_ON_SITE';
  locationAccuracyMeters?: number;
  quotationDate: string;
  status: QuotationStatus;
  
  // Scaffolding Specifications
  dimensions?: {
    width: number;
    depth?: number;
    height: number;
    length: number;
    unit: 'METERS' | 'FEET';
    totalAreaSqFt: number;
    structureType?: string;
    description?: string;
  };
  
  // Material Requirements
  materials: QuotationMaterialItem[];
  scaffoldingType?: string;
  
  // Pricing & Commercial Breakdown
  ratePerSqFt: number;
  totalAreaSqFt: number;
  rentalDurationDays: number; // default 28 days
  durationMonths: number; // default 1
  monthlyRentalAmount: number;
  walkwayJaliIncludedQuantity: number;
  extraJaliQuantity: number;
  extraJaliRate: number; // 200
  extraJaliCharges: number;
  transportCharges: number; // delivery and return
  shiftingCharges: number;
  otherCharges: number;
  subtotal: number;
  gstPercentage: number;
  gstAmount: number;
  grandTotal: number;
  advancePercentage: number; // 75
  advanceAmount: number; // 75%
  remainingAmount: number; // 25%
  
  // Terms & Conditions
  termsAndConditions?: string[];
  notes?: string;
  
  // Site Images
  siteImages?: string[];
  
  // Client & Company GST Details
  hasClientGst?: boolean;
  clientGstNumber?: string;
  hasCompanyGst?: boolean;
  clientRequestId?: string;
  companyGstNumber?: string;
  
  // Tracking & Audit
  createdBy: string;
  createdByName: string;
  updatedBy?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
  acceptedAt?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  
  // Quotation Approval Workflow (Section 6)
  quotation_status?: QuotationStatus;
  approval_status?: 'PENDING_APPROVAL' | 'ACCEPTED' | 'REJECTED';
  approved_at?: string;
  approved_by?: string;
  approvedByName?: string;
  rejected_at?: string;
  rejected_by?: string;
  rejectedByName?: string;
  rejection_reason?: string;
  last_edited_by?: string;
  lastEditedByName?: string;
}

export type ProjectStatus = 
  | 'SITE_CREATED'
  | 'NOT_INSTALLED'
  | 'QUOTATION_DRAFT'
  | 'QUOTATION_SENT'
  | 'QUOTATION_ACCEPTED'
  | 'QUOTATION_REJECTED'
  | 'CONFIRMED_PROJECT'
  | 'SCHEDULED'
  | 'INSTALLED'
  | 'ACTIVE_RENTAL'
  | 'BUFFER_PERIOD'
  | 'EXTENSION_REQUESTED'
  | 'EXTENDED'
  | 'SHIFTING_PENDING'
  | 'SHIFTING_IN_PROGRESS'
  | 'REMOVAL_PENDING'
  | 'RETURNED_RECONCILIATION'
  | 'CLOSED'
  | 'CANCELLED';

export interface ProjectMaterialRequirement {
  id: string;
  projectId: string;
  materialId: string;
  materialName: string;
  itemCode: string;
  unit: string;
  requiredQuantity: number;
  reservedQuantity: number;
  issuedQuantity: number;
  installedQuantity: number;
  returnedUsableQuantity: number;
  returnedDamagedQuantity: number;
  missingQuantity: number;
  monthlyRentalRate: number;
}

export interface Project {
  id: string;
  projectCode: string; // e.g. AW-SCF-000001
  customerId: string;
  customerName: string;
  siteId: string;
  siteName: string;
  siteAddress: string;
  latitude?: number;
  longitude?: number;
  locationType?: 'ON_SITE' | 'NOT_ON_SITE';
  locationAccuracyMeters?: number;
  houseNumber?: string;
  street?: string;
  locality?: string;
  pincode?: string;
  isLocationConfirmed?: boolean;
  referralName?: string;
  assignedSupervisorId: string;
  supervisorName: string;
  supervisorPhone?: string;
  status: ProjectStatus;
  pricingModel: 'MONTHLY_RENTAL' | 'LUMP_SUM' | 'METRIC_RATE';
  monthlyRentalRate: number;
  agreedProjectPrice: number;
  depositAmount: number;
  transportCharges: number;
  installationLabourCharges: number;
  shiftingCharges: number;
  dismantlingLabourCharges: number;
  gstPercentage: number;
  plannedInstallationDate?: string;
  durationMonths?: number;
  actualInstallationDate?: string;
  rentalStartDate?: string;
  rentalEndDate?: string;
  originalRentalEndDate?: string;
  originalRemovalDate?: string;
  bufferEndDate?: string;
  bufferDaysApplied?: number;
  bufferActivatedAt?: string;
  actualDismantlingDate?: string;
  closureDate?: string;
  previousActiveStatus?: ProjectStatus;
  reopenedAt?: string;
  reopenedBy?: string;
  reopenedByName?: string;
  reopenReason?: string;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelledByName?: string;
  quotationId?: string;
  quotationNumber?: string;
  quotationDate?: string;
  quotationAmount?: number;
  quotationStatus?: QuotationStatus;
  quotation_status?: QuotationStatus;
  approval_status?: 'PENDING_APPROVAL' | 'ACCEPTED' | 'REJECTED';
  approved_at?: string;
  approved_by?: string;
  approvedByName?: string;
  rejected_at?: string;
  rejected_by?: string;
  rejectedByName?: string;
  rejection_reason?: string;
  last_edited_by?: string;
  lastEditedByName?: string;
  paymentTerms?: string;
  siteRemarks?: string;
  termsSnapshot?: any;
  ratePerSqFt?: number;
  totalAreaSqFt?: number;
  elevationAreaSqFt?: number;
  extraJaliQuantity?: number;
  extraJaliCharges?: number;
  twoWayTransportCharges?: number;
  advancePercentage?: number;
  advanceRequiredAmount?: number;
  advancePaidAmount?: number;
  completionDueAmount?: number;
  materials?: ProjectMaterialRequirement[];
  photos?: FileAttachment[];
  measurements?: SiteMeasurement;
  actualMeasurements?: {
    length: number;
    width: number;
    height: number;
    unit: 'METERS' | 'FEET';
    isCorrect: boolean;
    variancePercentage?: number;
    remarks?: string;
    verifiedBy?: string;
    verifiedAt?: string;
  };
  installationSupervisor?: {
    assignedSupervisorId: string;
    assignedSupervisorName: string;
    executingSupervisorId: string;
    executingSupervisorName: string;
    isSameSupervisor: boolean;
    delegationRemarks?: string;
  };
  installationWorkers?: {
    id: string;
    name: string;
    role: string;
  }[];
  assignedWorkerIds?: string[];
  customerPhone?: string;
  customerEmail?: string;
  staffIds?: string[];
  staffNames?: string[];
  installationDate?: string;
  removalDate?: string;
  rentalMode?: 'BY_MONTH' | 'BY_DATE';
  rentalDurationMonths?: number;
  rentalDurationDays?: number;
  rentalDurationDisplay?: string;
  totalAmount?: number;
  paymentReceived?: number;
  openingPaymentReceived?: number;
  paymentStatus?: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';
  balanceAmount?: number;
  isWheelScaffolding?: boolean;
  scaffoldingCount?: number;
  scaffoldingItems?: ScaffoldingFinancialItem[];
  vehicleCharges?: number;
  bufferChargesTotal?: number;
  extensionChargesTotal?: number;
  otherAdditionalCharges?: number;
  scaffoldingPayments?: ScaffoldingPaymentTransaction[];
  dismantleStatus?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  outstandingPaymentNote?: string;
  expectedPaymentDate?: string;
  actualPaymentDate?: string;
  outstandingPaymentHistory?: {
    id: string;
    note?: string;
    dateType: 'EXPECTED' | 'ACTUAL';
    paymentDate: string;
    amountPaid?: number;
    totalAgreedPrice: number;
    totalPaymentReceived: number;
    balanceAmount: number;
    recordedAt: string;
    recordedByName: string;
  }[];
  remark?: string;
  followUpDate?: string;
  followUpNotes?: string;
  clientRepresentativeName?: string;
  clientSignOff?: boolean;
  hasClientGst?: boolean;
  clientGstNumber?: string;
  hasCompanyGst?: boolean;
  clientRequestId?: string;
  companyGstNumber?: string;
  scaffoldingType?: string;
  scaffoldingPlan?: ScaffoldingMaterialPlanOption;
  siteDimensions?: {
    length: number;
    width: number;
    height: number;
    unit: 'FEET' | 'METERS';
    configurationType: ScaffoldingConfigurationType;
  };
  rentalHistory?: RentalHistoryEntry[];
  bufferHistory?: ScaffoldingBufferRecord[];
  rentalExtensionHistory?: ScaffoldingRentalExtensionRecord[];
  projectColor?: ProjectColor;
  isPaymentDefault?: boolean;
  hasMissingMaterial?: boolean;
  outgoingPayments?: OutgoingPaymentTransaction[];
  excelRefId?: string;
  manualVerificationRequired?: boolean;
  manualVerificationReason?: string;
  contactNumber?: string;
  rentalDurationLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export type ProjectColor = 'GREEN' | 'BLUE' | 'RED' | 'WHITE';

export interface RentalHistoryEntry {
  id: string;
  projectId: string;
  projectCode: string;
  actionType: 'BUFFER_PERIOD' | 'EXTEND_RENTAL' | 'MANUAL_DATE_UPDATE';
  originalRemovalDate: string;
  previousRemovalDate: string;
  newRemovalDate: string;
  addedValue: number;
  addedUnit: 'DAYS' | 'MONTHS';
  paymentStatus?: 'PAID' | 'UNPAID';
  extensionAmount?: number;
  selectedScaffoldingIds?: string[];
  selectedScaffoldingLabels?: string[];
  scaffoldingCharges?: {
    scaffoldingId: string;
    scaffoldingLabel: string;
    charge: number;
  }[];
  startDate?: string;
  endDate?: string;
  chargePerScaffolding?: number;
  totalAgreedPrice?: number;
  paymentReceived?: number;
  openingPaymentReceived?: number;
  balanceAmount?: number;
  reason?: string;
  changedAt: string;
  changedById: string;
  changedByName: string;
}

export interface ScaffoldingFinancialItem {
  id: string;
  scaffoldingNumber: number;
  label: string;
  width?: number;
  depth?: number;
  height?: number;
  unit?: 'FEET' | 'METERS';
  amount: number;
  receivedAmount: number;
  balanceAmount: number;
  originalRemovalDate?: string;
  currentRemovalDate?: string;
  bufferDays?: number;
  bufferCharges?: number;
  bufferPaidAmount?: number;
  bufferBalanceAmount?: number;
  extraRentalDays?: number;
  extraRentalMonths?: number;
  extraRentalCharges?: number;
  rentalPaidAmount?: number;
  rentalBalanceAmount?: number;
  dismantleStatus?: 'ACTIVE' | 'DISMANTLED';
  dismantledAt?: string;
  dismantleSupervisorId?: string;
  dismantleSupervisorName?: string;
  dismantleNotes?: string;
  dismantleRecordedAt?: string;
  dismantleRecordedById?: string;
  dismantleRecordedByName?: string;
  dismantleSettlementStatus?: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID';
  createdAt?: string;
  updatedAt?: string;
}

export type ScaffoldingPaymentMode = 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER';
export type ScaffoldingPaymentCategory = 'SCAFFOLDING' | 'BUFFER_PERIOD' | 'EXTEND_RENTAL';

export interface OutgoingPaymentTransaction {
  id: string;
  projectId: string;
  recipientName: string;
  recipientId?: string;
  amount: number;
  paymentDate: string;
  paymentMode: ScaffoldingPaymentMode;
  transactionReference?: string;
  purpose: string;
  attachmentUrl?: string;
  attachmentName?: string;
  givenById: string;
  givenByName: string;
  clientRequestId?: string;
  isVoided?: boolean;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScaffoldingBufferRecord {
  id: string;
  projectId: string;
  scaffoldingId: string;
  scaffoldingNumber: number;
  scaffoldingLabel: string;
  previousRemovalDate: string;
  bufferDays: number;
  newRemovalDate: string;
  paymentStatus: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID';
  previousChargeAmount?: number;
  previousPaidAmount?: number;
  previousOutstanding?: number;
  chargeAmount: number;
  paidAmount: number;
  balanceAmount: number;
  reason?: string;
  createdAt: string;
  createdById: string;
  createdByName: string;
  isReversed?: boolean;
  reversedAt?: string;
  reversedById?: string;
  reversedByName?: string;
  reversalReason?: string;
  reversedEventId?: string;
}

export interface ScaffoldingRentalExtensionRecord {
  id: string;
  projectId: string;
  scaffoldingId: string;
  scaffoldingNumber: number;
  scaffoldingLabel: string;
  previousRemovalDate: string;
  extensionType: 'DAYS' | 'MONTHS';
  extensionValue: number;
  effectiveDays: number;
  newRemovalDate: string;
  paymentStatus: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID';
  previousChargeAmount?: number;
  previousPaidAmount?: number;
  previousOutstanding?: number;
  chargeAmount: number;
  paidAmount: number;
  balanceAmount: number;
  reason?: string;
  createdAt: string;
  createdById: string;
  createdByName: string;
  isReversed?: boolean;
  reversedAt?: string;
  reversedById?: string;
  reversedByName?: string;
  reversalReason?: string;
  reversedEventId?: string;
}

export interface ScaffoldingPaymentTransaction {
  id: string;
  projectId: string;
  scaffoldingId: string;
  scaffoldingNumber: number;
  scaffoldingLabel: string;
  chargeCategory?: ScaffoldingPaymentCategory;
  parentPaymentId?: string;
  bufferRecordId?: string;
  extensionRecordId?: string;
  isCommonPayment?: boolean;
  commonPaymentTotal?: number;
  paymentDate: string;
  amount: number;
  paymentMode: ScaffoldingPaymentMode | 'LEGACY';
  transactionReference?: string;
  remarks?: string;
  isLegacy?: boolean;
  clientRequestId?: string;
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
  receivedByName?: string;
  recordedById: string;
  recordedByName: string;
  createdAt: string;
}

export type ScaffoldingConfigurationType = 
  | 'PERIMETER_FACADE'
  | 'BIRDCAGE_VOLUME'
  | 'INDEPENDENT_TIED'
  | 'MOBILE_ACCESS_TOWER';

export type ScaffoldingFacadeFaces = 
  | '4_SIDES_PERIMETER'
  | '2_LONG_SIDES'
  | '1_SINGLE_WALL'
  | 'L_SHAPE';

export type ScaffoldingDeckLevels = 
  | 'TOP_DECK_ONLY'
  | 'TWO_DECKS'
  | 'ALL_LIFTS';

export interface ScaffoldingPlanItem {
  materialId: string;
  itemCode: string;
  name: string;
  categoryName: string;
  unit: string;
  requiredQty: number;
  warehouseStock: number;
  currentlyReserved: number;
  availableStock: number;
  proposedReserveQty: number;
  remainingStockAfterReservation: number;
  shortageQty: number;
  monthlyRentalRate: number;
  monthlyRentalTotal: number;
  purchaseCost: number;
  status: 'IN_STOCK' | 'PARTIAL_STOCK' | 'OUT_OF_STOCK';
  weightKg: number;
  notes?: string;
}

export interface ScaffoldingMaterialPlanOption {
  planId: 'PLAN_AVAILABLE_STOCK' | 'PLAN_STANDARD' | 'PLAN_ALTERNATIVE_HEAVY' | 'PLAN_CUSTOM' | 'PLAN_STOCK_OPTIMIZED' | 'PLAN_PROCUREMENT_HYBRID' | string;
  planName: string;
  badge: string;
  description: string;
  configurationSummary: {
    configurationType: ScaffoldingConfigurationType;
    dimensions: {
      length: number;
      width: number;
      height: number;
      unit: 'FEET' | 'METERS';
      lengthFt: number;
      widthFt: number;
      heightFt: number;
    };
    bayLengthFt: number;
    transomWidthFt: number;
    liftHeightFt: number;
    totalBays: number;
    totalLifts: number;
    totalVerticalStandardsGrid: number;
    workingDeckLevelsCount: number;
    safetyStandard: string;
    loadRatingClass: string;
  };
  materials: ScaffoldingPlanItem[];
  totals: {
    totalPieces: number;
    totalWeightKg: number;
    totalMonthlyRental: number;
    stockReadinessPercentage: number;
    shortageItemsCount: number;
    totalShortagePieces: number;
    estimatedProcurementCost: number;
  };
  safetyNotes: string[];
  isRecommended?: boolean;
}

export interface MaterialCategory {
  id: string;
  code: string;
  name: string;
  description: string;
}

export interface Material {
  id: string;
  itemCode: string; // e.g. SCF-STD-3000
  name: string;
  categoryId: string;
  categoryName?: string;
  description: string;
  unitOfMeasurement: 'NOS' | 'SETS' | 'METERS' | 'KG';
  standardWeightKg: number;
  purchaseCost: number;
  rentalRatePerMonth: number;
  minimumStockThreshold: number;
  isActive: boolean;
  totalOwnedQty: number;
  usableWarehouseQty: number;
  reservedQty: number;
  siteAllocatedQty: number;
  inTransitQty: number;
  damagedQty: number;
  missingQty: number;
  underInspectionQty: number;
  availableToAllocate: number; // calculated: usableWarehouseQty - reservedQty
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  contactPerson: string;
  contactPhone: string;
  isPrimary: boolean;
  isActive: boolean;
}

export type InventoryMovementType = 
  | 'OPENING_STOCK'
  | 'PURCHASE_RECEIPT'
  | 'RESERVATION'
  | 'RESERVATION_RELEASE'
  | 'MATERIAL_ISSUE_DISPATCH'
  | 'SITE_RECEIPT'
  | 'SITE_TO_SITE_TRANSFER'
  | 'WAREHOUSE_RETURN'
  | 'DAMAGED_TRANSFER'
  | 'REPAIR_COMPLETION'
  | 'WRITE_OFF'
  | 'MISSING_STOCK_ADJUSTMENT'
  | 'PHYSICAL_COUNT_CORRECTION';

export interface InventoryTransaction {
  id: string;
  transactionNumber: string; // TXN-2026-000001
  movementType: InventoryMovementType;
  sourceLocation: string;
  destinationLocation: string;
  projectId?: string;
  projectCode?: string;
  referenceDocument?: string;
  actorId: string;
  actorName: string;
  remarks?: string;
  lines: {
    materialId: string;
    materialName: string;
    itemCode: string;
    quantity: number;
    condition: 'GOOD' | 'DAMAGED' | 'SCRAP' | 'MISSING';
    remarks?: string;
  }[];
  createdAt: string;
}

export interface BufferRequest {
  id: string;
  projectId: string;
  projectCode: string;
  currentRentalEndDate: string;
  requestedBufferDays: number;
  proposedRemovalDeadline: string;
  bufferEndDate?: string;
  paymentStatus?: 'PAID' | 'UNPAID';
  totalAgreedPrice?: number;
  paymentReceived?: number;
  openingPaymentReceived?: number;
  balanceAmount?: number;
  reason: string;
  additionalCharges: number;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedBy?: string;
  approverName?: string;
  approvedAt?: string;
  createdBy: string;
  creatorName: string;
  createdAt: string;
}

export interface RentalExtension {
  id: string;
  extensionNumber: string; // EXT-2026-000001
  projectId: string;
  projectCode: string;
  originalRentalEndDate?: string;
  previousRentalEndDate: string;
  newRentalEndDate: string;
  durationMonths: number;
  extensionUnit?: 'DAYS' | 'MONTHS';
  extensionValue?: number;
  extensionReason: string;
  monthlyRentalRate: number;
  additionalCharges: number;
  extensionAmount?: number;
  selectedScaffoldingIds?: string[];
  selectedScaffoldingLabels?: string[];
  scaffoldingCharges?: {
    scaffoldingId: string;
    scaffoldingLabel: string;
    charge: number;
  }[];
  startDate?: string;
  endDate?: string;
  chargePerScaffolding?: number;
  paymentReceived?: number;
  openingPaymentReceived?: number;
  balanceAmount?: number;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedBy?: string;
  approverName?: string;
  approvedAt?: string;
  createdBy: string;
  creatorName: string;
  createdAt: string;
}

export interface ShiftingRequest {
  id: string;
  shiftingNumber: string; // SHF-2026-000001
  projectId: string;
  projectCode: string;
  shiftingType: 'TYPE_A_UNCHANGED' | 'TYPE_B_QUANTITY_CHANGE';
  currentSiteId: string;
  currentSiteName: string;
  destinationSiteId?: string;
  destinationSiteName?: string;
  destinationAreaDescription: string;
  plannedShiftingDate: string;
  actualCompletionDate?: string;
  supervisorId: string;
  supervisorName: string;
  teamMembers?: string;
  labourCharges: number;
  transportCharges: number;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedBy?: string;
  remarks?: string;
  materialLines?: {
    materialId: string;
    materialName: string;
    itemCode: string;
    previousQuantity: number;
    newRequiredQuantity: number;
    quantityDifference: number; // new - previous
    additionalIssuedQty: number;
    surplusReturnedQty: number;
    damagedQty: number;
    missingQty: number;
  }[];
  createdAt: string;
}

export interface RemovalRequest {
  id: string;
  removalNumber: string; // RMV-2026-000001
  projectId: string;
  projectCode: string;
  customerName: string;
  siteName: string;
  requestedRemovalDate: string;
  actualDismantlingDate?: string;
  reason?: string;
  supervisorId: string;
  supervisorName: string;
  teamMembers?: string;
  transportDetails?: string;
  warehouseId: string;
  warehouseName: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'RECONCILED' | 'COMPLETED';
  receivedByWarehouseStaff?: string;
  warehouseReceiptAt?: string;
  reconciliationNotes?: string;
  returnLines: {
    materialId: string;
    materialName: string;
    itemCode: string;
    expectedSiteQty: number;
    collectedQty: number;
    usableReturnedQty: number;
    damagedQty: number;
    missingQty: number;
    quantityStillAtSite: number;
    inspectionResult: 'PASSED' | 'DAMAGED_DETECTED' | 'MISSING_DETECTED' | 'QUARANTINE';
    remarks?: string;
  }[];
  createdAt: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string; // INV-2026-000001
  customerId: string;
  customerName: string;
  customerGstin?: string;
  customerAddress: string;
  projectId?: string;
  projectCode?: string;
  invoiceType: 'RENTAL_CHARGE' | 'TRANSPORT' | 'LABOUR' | 'SHIFTING' | 'DAMAGE_PENALTY';
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  discountAmount: number;
  taxableValue: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  status: 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED';
  notes?: string;
  lines: {
    id: string;
    description: string;
    hsnSacCode: string;
    quantity: number;
    rate: number;
    amount: number;
  }[];
  createdAt: string;
}

export interface Payment {
  id: string;
  receiptNumber: string; // RCP-2026-000001
  customerId: string;
  customerName: string;
  projectId?: string;
  projectCode?: string;
  invoiceId: string;
  invoiceNumber: string;
  paymentDate: string;
  amount: number;
  paymentMethod: 'NEFT' | 'RTGS' | 'CHEQUE' | 'UPI' | 'CASH';
  transactionReference: string;
  bankName?: string;
  receivedBy: string;
  receiverName: string;
  remarks?: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  supplierCode: string;
  companyName: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  pan?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  orderDate: string;
  expectedDeliveryDate?: string;
  totalAmount: number;
  status: 'ORDERED' | 'PARTIAL_RECEIVED' | 'RECEIVED' | 'CANCELLED';
  lines: {
    materialId: string;
    materialName: string;
    itemCode: string;
    orderedQuantity: number;
    receivedQuantity: number;
    unitCost: number;
    totalCost: number;
  }[];
  createdAt: string;
}

export interface Notification {
  id: string;
  userId?: string;
  roleTarget?: UserRole;
  title: string;
  message: string;
  type: 'INFO' | 'WARNING' | 'URGENT' | 'SUCCESS';
  entityType?: 'PROJECT' | 'RENTAL' | 'INVENTORY' | 'INVOICE';
  entityId?: string;
  projectCode?: string;
  customerName?: string;
  siteAddress?: string;
  installationDate?: string;
  removalDate?: string;
  remainingDays?: number;
  reminderMilestone?: RentalExpiryMilestone;
  supervisorName?: string;
  notificationDate?: string;
  scheduledTime?: string;
  isRead: boolean;
  isDismissed?: boolean;
  dismissedAt?: string;
  dismissedBy?: string;
  createdAt: string;
}

export type RentalExpiryMilestone =
  | '7_DAYS'
  | '6_DAYS'
  | '5_DAYS'
  | '4_DAYS'
  | '3_DAYS'
  | '2_DAYS'
  | '1_DAY'
  | '0_DAYS'
  | 'OVERDUE';

export interface RentalExpiryReminderRecord {
  id: string;
  projectId: string;
  projectCode: string;
  removalDate: string; // YYYY-MM-DD (effective removal date)
  milestone: RentalExpiryMilestone;
  remainingDays: number;
  status: 'SENT' | 'CANCELLED';
  notificationId?: string;
  sentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstallationReminder {
  id: string;
  projectId: string;
  projectCode: string;
  customerName: string;
  siteAddress: string;
  supervisorName?: string;
  installationDate: string; // YYYY-MM-DD
  notificationDate: string; // YYYY-MM-DD (1 day prior)
  scheduledTime: string; // e.g. '13:00 - 14:00 IST'
  scheduledAt: string; // ISO string in Asia/Kolkata (+05:30)
  status: 'PENDING' | 'SENT' | 'CANCELLED';
  sentAt?: string;
  notificationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole?: string;
  action: string;
  entityTable: string;
  entityId: string;
  oldState?: any;
  newState?: any;
  ipAddress?: string;
  isReversed?: boolean;
  reversedAt?: string;
  reversedById?: string;
  reversedByName?: string;
  reversalReason?: string;
  reversedEventId?: string;
  createdAt: string;
}

export interface ProjectActivityEvent {
  id: string;
  projectId: string;
  eventType: string;
  eventTitle: string;
  eventDescription: string;
  actorId: string;
  actorName: string;
  actorRole?: string;
  metadata?: any;
  isReversed?: boolean;
  reversedAt?: string;
  reversedById?: string;
  reversedByName?: string;
  reversalReason?: string;
  reversedEventId?: string;
  createdAt: string;
}

export interface CompanySettings {
  companyName: string;
  gstin: string;
  pan: string;
  address: string;
  state: string;
  stateCode: string;
  contactPhone: string;
  contactEmail: string;
  defaultGstRate: number;
  bufferDaysDefault: number;
  extensionDurationMonthsDefault: number;
  lowStockThresholdDefault: number;
  rentalCurrency: string;
  termsAndConditions?: any[];
}

// ============================================================================
// MODULE 1: ACCOUNTS & FINANCE DATA CONTRACTS
// ============================================================================

export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
export type AccountClassification = 'CONTROL' | 'BANK_CASH' | 'COST_CENTER' | 'STATUTORY' | 'GENERAL';

export interface ChartOfAccount {
  id: string;
  accountCode: string; // e.g. "1000", "2000"
  accountName: string;
  accountType: AccountType;
  classification: AccountClassification;
  parentId?: string;
  isControlAccount: boolean;
  currentBalance: number; // Positive debit balance for Asset/Expense, credit balance for Liab/Equity/Rev
  currency: string;
  status: 'ACTIVE' | 'ARCHIVED';
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccountingPeriod {
  id: string;
  fiscalYear: string; // e.g. "2026-2027"
  periodNumber: number; // 1 to 12
  periodName: string; // e.g. "April 2026"
  startDate: string;
  endDate: string;
  isLocked: boolean;
  closedAt?: string;
  closedBy?: string;
}

export type JournalEntryKind = 'GENERAL' | 'OPENING' | 'CONTRA' | 'ADJUSTMENT' | 'PAYROLL_AUTO' | 'AP_AUTO' | 'AR_AUTO' | 'INVENTORY_AUTO';
export type JournalEntryStatus = 'DRAFT' | 'POSTED' | 'REVERSED';

export interface JournalLine {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  costCenterId?: string;
  debit: number;
  credit: number;
  memo?: string;
  reconciled: boolean;
}

export interface JournalEntry {
  id: string;
  entryNumber: string; // e.g. "JRN-2026-000001"
  postingDate: string;
  accountingDate: string;
  periodId?: string;
  kind: JournalEntryKind;
  referenceNumber?: string;
  narration: string;
  totalDebit: number;
  totalCredit: number;
  status: JournalEntryStatus;
  lines: JournalLine[];
  reversedEntryId?: string;
  createdBy: string;
  creatorName: string;
  createdAt: string;
  postedAt?: string;
}

export interface VendorBillLine {
  id: string;
  description: string;
  hsnSacCode?: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  accountId: string; // Expense or asset account
  costCenterId?: string;
}

export interface VendorBill {
  id: string;
  billNumber: string; // e.g. "BILL-2026-0001"
  vendorInvoiceNumber: string;
  supplierId: string;
  supplierName: string;
  supplierGstin?: string;
  purchaseOrderId?: string;
  poNumber?: string;
  billDate: string;
  dueDate: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  status: 'DRAFT' | 'POSTED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';
  journalEntryId?: string;
  lines: VendorBillLine[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CostCenter {
  id: string;
  code: string;
  name: string;
  departmentId?: string;
  budget: number;
  spent: number;
  isActive: boolean;
  createdAt: string;
}

// ============================================================================
// MODULE 2: HUMAN RESOURCES (HR) & WORKFORCE DATA CONTRACTS
// ============================================================================

export type EmployeeStatus = 'PROBATION' | 'ACTIVE' | 'ON_LEAVE' | 'TERMINATED';
export type EmploymentType = 'FULL_TIME' | 'CONTRACT' | 'DAILY_WAGE' | 'INTERN';

export interface Department {
  id: string;
  code: string;
  name: string;
  headId?: string;
  headName?: string;
  costCenterId?: string;
  description?: string;
  employeeCount?: number;
  createdAt: string;
}

export interface SalaryComponent {
  id: string;
  name: string;
  type: 'EARNING' | 'DEDUCTION';
  amount: number;
  isPercentage: boolean;
  percentageOf?: 'BASIC' | 'GROSS';
  isStatutory: boolean; // PF, ESI, TDS, Professional Tax
}

export interface Employee {
  id: string;
  employeeCode: string; // e.g. "EMP-0001"
  fullName: string;
  email: string;
  phone: string;
  aadhaarNumber?: string;
  panNumber?: string;
  emergencyContact?: {
    name: string;
    relationship: string;
    phone: string;
  };
  bankDetails?: {
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    branchName: string;
  };
  departmentId: string;
  departmentName: string;
  designation: string;
  employmentType: EmploymentType;
  hierarchyLevel: number; // 1 (Exec/Worker), 2 (Supervisor), 3 (Manager/Admin)
  managerId?: string;
  managerName?: string;
  shopFloorRole?: 'NONE' | 'FABRICATOR' | 'RIGGER' | 'SCAFFOLDER' | 'DRIVER' | 'YARD_SUPERVISOR';
  hireDate: string;
  exitDate?: string;
  status: EmployeeStatus;
  baseSalary: number; // Base monthly compensation in INR
  salaryComponents: SalaryComponent[];
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE' | 'ON_DUTY';

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  workDate: string; // YYYY-MM-DD
  checkIn?: string; // HH:mm or ISO
  checkOut?: string;
  status: AttendanceStatus;
  overtimeMinutes: number;
  regularised: boolean;
  regularisationReason?: string;
  notes?: string;
  createdAt: string;
}

export type LeaveType = 'CASUAL' | 'SICK' | 'EARNED' | 'UNPAID';
export type LeaveApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface LeaveRequest {
  id: string;
  leaveNumber: string; // e.g. "LV-2026-0001"
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: LeaveApprovalStatus;
  approverId?: string;
  approverName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt: string;
}

export type PaySlipStatus = 'DRAFT' | 'APPROVED' | 'DISBURSED' | 'CANCELLED';

export interface PaySlipLineItem {
  id: string;
  name: string;
  type: 'EARNING' | 'DEDUCTION';
  amount: number;
  isStatutory: boolean;
}

export interface PaySlip {
  id: string;
  slipNumber: string; // e.g. "PAY-2026-04-001"
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  designation: string;
  bankAccountNumber?: string;
  ifscCode?: string;
  periodMonth: string; // e.g. "2026-04"
  workingDays: number;
  presentDays: number;
  leaveDays: number;
  absentDays: number;
  overtimeHours: number;
  basicPay: number;
  grossEarnings: number;
  totalDeductions: number;
  netSalary: number;
  status: PaySlipStatus;
  disbursedDate?: string;
  journalEntryId?: string;
  lineItems: PaySlipLineItem[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// MODULE 3: CHALLAN MANAGEMENT DATA CONTRACTS
// ============================================================================

export type ChallanStatus = 'UNCLOSED' | 'CLOSED';

export interface ChallanMaterialEntry {
  id: string;
  date: string; // YYYY-MM-DD
  materialId: string;
  materialName: string;
  itemCode?: string;
  unit?: string;
  quantity: number;
  remarks?: string;
}

export interface ChallanLostEntry {
  id: string;
  date: string; // YYYY-MM-DD
  materialId: string;
  materialName: string;
  itemCode?: string;
  unit?: string;
  quantity: number;
  reason?: string;
  approvedById?: string;
  approvedByName?: string;
  recordedAt: string;
}

export interface ChallanReconciliationLine {
  materialId: string;
  materialName: string;
  itemCode: string;
  unit: string;
  issuedQuantity: number;
  returnedQuantity: number;
  pendingQuantity: number; // issued - returned
  lostQuantity: number;
  remainingAtSite: number; // issued - returned - lost
}

export interface ChallanHistoryEntry {
  id: string;
  actionType:
    | 'CREATED'
    | 'EDITED'
    | 'OUTPUT_ADDED'
    | 'RETURN_RECORDED'
    | 'LOSS_RECORDED'
    | 'CLOSED'
    | 'REOPENED';
  description: string;
  actorId: string;
  actorName: string;
  timestamp: string;
  metadata?: any;
}

export interface ChallanImage {
  id: string;
  url: string;
  fileName?: string;
  source?: 'CAMERA' | 'GALLERY';
  uploadedAt?: string;
}

export interface Challan {
  id: string;
  challanNumber: string; // e.g. CHL-2026-000001
  customerId: string;
  customerName: string;
  customerPhone?: string;
  siteId: string;
  siteName: string;
  siteAddress?: string;
  projectId?: string;
  projectCode?: string;
  size: string;
  issueDate: string; // YYYY-MM-DD
  outputEntries: ChallanMaterialEntry[];
  inputEntries: ChallanMaterialEntry[];
  lostEntries: ChallanLostEntry[];
  totalOutputQuantity: number;
  totalReturnedQuantity: number;
  totalLostQuantity: number;
  pendingQuantity: number; // totalOutputQuantity - totalReturnedQuantity
  remainingAtSiteQuantity: number; // totalOutputQuantity - totalReturnedQuantity - totalLostQuantity
  reconciliation: ChallanReconciliationLine[];
  status: ChallanStatus;
  hasLostMaterials: boolean;
  lossApproved?: boolean;
  lossApprovedBy?: string;
  lossApprovedAt?: string;
  notes?: string;
  images?: ChallanImage[];
  history: ChallanHistoryEntry[];
  clientRequestId?: string;
  createdBy: string;
  createdByName: string;
  closedBy?: string;
  closedByName?: string;
  closedAt?: string;
  createdAt: string;
  updatedAt: string;
}
