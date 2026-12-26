// ALOKHANDWALA - Zod Schemas for Form & API Validation

import { z } from 'zod';

/**
 * Standard Indian 15-character GSTIN regular expression
 * 2 digits (State code) + 10 chars (PAN) + 1 entity num + 'Z' + 1 checksum char
 */
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function isValidGSTIN(val?: string | null): boolean {
  if (!val || val === 'N/A') return false;
  return GSTIN_REGEX.test(val.trim().toUpperCase());
}

export const customerSchema = z.object({
  companyName: z.string().min(2, 'Customer name is required'),
  referenceName: z.string().optional(),
  contactPerson: z.string().optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'Phone number must be exactly 10 digits'),
  email: z.string().email('Valid email address is required').optional().or(z.literal('')),
  billingAddress: z.string().min(5, 'Address is required'),
  city: z.string().optional().default('Indore'),
  state: z.string().optional().default('Madhya Pradesh'),
  gstin: z.string().optional(),
  creditLimit: z.coerce.number().min(0).default(500000),
});

export const siteInspectionSchema = z.object({
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  referralName: z.string().optional(),
  referenceName: z.string().optional(),
  assignedSupervisorId: z.string().optional(),
  supervisorName: z.string().optional(),
  siteName: z.string().optional(),
  siteAddress: z.string().min(2, 'Site address is required'),
  address: z.string().optional(),
  landmark: z.string().optional(),
  latitude: z.coerce.number().optional(),
  longitude: z.coerce.number().optional(),
  locationType: z.enum(['ON_SITE', 'NOT_ON_SITE']).optional(),
  locationAccuracyMeters: z.coerce.number().optional(),
  houseNumber: z.string().optional(),
  street: z.string().optional(),
  locality: z.string().optional(),
  pincode: z.string().optional(),
  isLocationConfirmed: z.boolean().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  contactPerson: z.string().optional(),
  contactPhone: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{10}$/.test(v), 'Phone number must be exactly 10 digits')
    .optional(),
  phone: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{10}$/.test(v), 'Phone number must be exactly 10 digits')
    .optional(),
  hasClientGst: z.boolean().optional(),
  clientGstNumber: z.string().optional(),
  gstin: z.string().optional(),
  // Measurements / Size
  width: z.coerce.number().min(0).default(0),
  depth: z.coerce.number().min(0).default(3),
  height: z.coerce.number().min(0).default(0),
  length: z.coerce.number().min(0).default(0),
  unit: z.enum(['METERS', 'FEET']).default('FEET'),
  measurementType: z.enum([
    'FAÇADE_SCAFFOLD',
    'TOWER_SCAFFOLD',
    'CUP_LOCK_SYSTEM',
    'HEAVY_DUTY_SHORING',
    'SUSPENDED_CRADLE'
  ]).default('FAÇADE_SCAFFOLD'),
  size: z.string().optional(),
  siteRemarks: z.string().optional(),
  remark: z.string().optional(),
  photoUrls: z.array(z.string()).default([]),
});

export const projectConfirmationSchema = z.object({
  projectId: z.string().min(1, 'Project ID is required'),
  quotationNumber: z.string().min(1, 'Quotation number is required'),
  quotationDate: z.string().min(1, 'Quotation date is required'),
  agreedProjectPrice: z.coerce.number().min(0, 'Total price must be non-negative'),
  pricingModel: z.enum(['MONTHLY_RENTAL', 'LUMP_SUM', 'METRIC_RATE']).default('MONTHLY_RENTAL'),
  monthlyRentalRate: z.coerce.number().min(0, 'Monthly rental amount must be non-negative'),
  plannedInstallationDate: z.string().min(1, 'Planned installation date is required'),
  durationMonths: z.coerce.number().min(1).default(1),
  depositAmount: z.coerce.number().min(0).default(0),
  transportCharges: z.coerce.number().min(0).default(0),
  installationLabourCharges: z.coerce.number().min(0).default(0),
  paymentTerms: z.string().optional(),
  remarks: z.string().optional(),
  materials: z.array(
    z.object({
      materialId: z.string().min(1),
      requiredQuantity: z.coerce.number().int().positive('Quantity must be greater than 0'),
      monthlyRentalRate: z.coerce.number().min(0).default(0),
    })
  ).min(1, 'At least one material must be reserved for the project'),
  scaffoldingPlan: z.any().optional(),
  siteDimensions: z.any().optional(),
  termsSnapshot: z.any().optional(),
  ratePerSqFt: z.coerce.number().optional(),
  totalAreaSqFt: z.coerce.number().optional(),
  extraJaliQuantity: z.coerce.number().optional(),
  extraJaliCharges: z.coerce.number().optional(),
  twoWayTransportCharges: z.coerce.number().optional(),
  advancePercentage: z.coerce.number().optional(),
  advanceRequiredAmount: z.coerce.number().optional(),
  completionDueAmount: z.coerce.number().optional(),
  clientAccepted: z.boolean().optional(),
  clientAcceptanceVerified: z.boolean().optional(),
});

export const installationSubmissionSchema = z.object({
  projectId: z.string().min(1, 'Project ID is required'),
  actualInstallationDate: z.string().min(1, 'Actual installation date and time is required'),
  supervisorId: z.string().min(1, 'Supervisor is required'),
  executingSupervisorName: z.string().optional(),
  isSameSupervisor: z.boolean().default(true).optional(),
  supervisorDelegationRemarks: z.string().optional(),
  teamMembers: z.string().optional(),
  workersList: z.array(
    z.object({
      id: z.string().optional(),
      name: z.string().min(1, 'Worker name is required'),
      role: z.string().default('Scaffolder'),
    })
  ).default([]).optional(),
  actualMeasurements: z.object({
    length: z.coerce.number().min(0),
    width: z.coerce.number().min(0),
    height: z.coerce.number().min(0),
    unit: z.enum(['METERS', 'FEET']).default('METERS'),
    isCorrect: z.boolean().default(true),
    variancePercentage: z.coerce.number().optional(),
    remarks: z.string().optional(),
  }).optional(),
  safetyChecklistCompleted: z.boolean().default(true).optional(),
  clientRepresentativeName: z.string().optional(),
  clientSignOff: z.boolean().default(true),
  remarks: z.string().optional(),
  afterPhotoUrls: z.array(z.string()).default([]),
  materialsUsed: z.array(
    z.object({
      materialId: z.string().min(1),
      installedQuantity: z.coerce.number().int().min(0),
      unusedReturnedQty: z.coerce.number().int().min(0).default(0),
    })
  ).min(1, 'Material installation records are required'),
});

export const scaffoldingPaymentEntrySchema = z.object({
  clientRequestId: z.string().optional(),
  paymentDate: z.string().min(1, 'Payment date is required'),
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  paymentMode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER']).default('CASH'),
  transactionReference: z.string().trim().max(120).optional(),
  remarks: z.string().trim().max(500).optional(),
});

export const sharedRentalAllocationSchema = z.object({
  enabled: z.boolean().default(true),
  paymentStatus: z.enum(['PAID', 'UNPAID']).default('PAID'),
  newChargeAmount: z.coerce.number().min(0).default(0),
  newAmountReceived: z.coerce.number().min(0).default(0),
  paymentDate: z.string().optional(),
  paymentMode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER']).default('CASH'),
  transactionReference: z.string().trim().max(120).optional(),
  remarks: z.string().trim().max(500).optional(),
  clientRequestId: z.string().optional(),
});

export const bufferRequestSchema = z.object({
  projectId: z.string().min(1, 'Project ID is required'),
  requestedBufferDays: z.coerce.number().int().min(1, 'Buffer days must be at least 1').max(3650).optional(),
  bufferEndDate: z.string().optional(),
  paymentStatus: z.enum(['PAID', 'UNPAID']).default('UNPAID'),
  totalAmount: z.coerce.number().min(0, 'Total Agreed Price cannot be negative').optional(),
  paymentReceived: z.coerce.number().min(0, 'Payment Received cannot be negative').optional(),
  balanceAmount: z.coerce.number().optional(),
  reason: z.string().trim().min(2).default('Configured rental buffer period activated'),
  additionalCharges: z.coerce.number().min(0).default(0),
  startDate: z.string().optional(),
  selectedScaffoldingIds: z.array(z.string()).optional(),
  chargePerScaffolding: z.coerce.number().min(0).optional(),
  scaffoldingCharges: z
    .array(
      z.object({
        scaffoldingId: z.string().min(1),
        scaffoldingLabel: z.string().min(1),
        charge: z.coerce.number().min(0),
      })
    )
    .optional(),
  scaffoldingConfigs: z
    .array(
      z.object({
        scaffoldingId: z.string().min(1),
        scaffoldingLabel: z.string().optional(),
        paymentStatus: z.enum(['PAID', 'UNPAID']).default('UNPAID'),
        bufferDays: z.coerce.number().int().min(1).max(3650).optional(),
        bufferEndDate: z.string().optional(),
        chargeAmount: z.coerce.number().min(0).default(0),
        reason: z.string().trim().max(500).optional(),
        payments: z.array(scaffoldingPaymentEntrySchema).optional().default([]),
      })
    )
    .optional(),
  sharedAllocation: sharedRentalAllocationSchema.optional(),
});

export const extensionRequestSchema = z
  .object({
    projectId: z.string().min(1, 'Project ID is required'),
    extensionType: z.enum(['DAYS', 'MONTHS']).optional(),
    extensionValue: z.coerce.number().int().min(1, 'Extension duration must be at least 1').max(3650).optional(),
    durationMonths: z.coerce.number().int().min(1).optional(),
    extensionReason: z.string().trim().max(500).optional().default('Rental extension approved'),
    monthlyRentalRate: z.coerce.number().min(0).optional(),
    extensionAmount: z.coerce.number().positive('Extension Amount must be greater than zero').optional(),
    paymentReceived: z.coerce.number().min(0, 'Payment Received cannot be negative').default(0),
    projectTotalAmount: z.coerce.number().min(0, 'Total Agreed Price cannot be negative').optional(),
    projectPaymentReceived: z.coerce.number().min(0, 'Total Payment Received cannot be negative').optional(),
    projectBalanceAmount: z.coerce.number().min(0, 'Balance Amount cannot be negative').optional(),
    additionalCharges: z.coerce.number().min(0).default(0),
    startDate: z.string().optional(),
    selectedScaffoldingIds: z.array(z.string()).optional(),
    chargePerScaffolding: z.coerce.number().min(0).optional(),
    scaffoldingCharges: z
      .array(
        z.object({
          scaffoldingId: z.string().min(1),
          scaffoldingLabel: z.string().min(1),
          charge: z.coerce.number().min(0),
        })
      )
      .optional(),
    scaffoldingConfigs: z
      .array(
        z.object({
          scaffoldingId: z.string().min(1),
          scaffoldingLabel: z.string().optional(),
          paymentStatus: z.enum(['PAID', 'UNPAID']).default('PAID'),
          extensionType: z.enum(['DAYS', 'MONTHS']).default('DAYS'),
          extensionValue: z.coerce.number().int().min(1).max(3650).optional(),
          endDate: z.string().optional(),
          chargeAmount: z.coerce.number().min(0).default(0),
          reason: z.string().trim().max(500).optional(),
          payments: z.array(scaffoldingPaymentEntrySchema).optional().default([]),
        })
      )
      .optional(),
    sharedAllocation: sharedRentalAllocationSchema.optional(),
  })
  .refine(
    (val) =>
      (val.extensionValue !== undefined && val.extensionValue >= 1) ||
      (val.durationMonths !== undefined && val.durationMonths >= 1) ||
      (Array.isArray(val.scaffoldingConfigs) && val.scaffoldingConfigs.length > 0),
    { message: 'Extension duration must be a positive number' }
  )
  .refine(
    (val) => val.extensionAmount === undefined || val.paymentReceived <= val.extensionAmount,
    { message: 'Payment Received cannot exceed Extension Amount' }
  )
  .refine(
    (val) =>
      val.projectTotalAmount === undefined ||
      val.projectPaymentReceived === undefined ||
      val.projectBalanceAmount === undefined ||
      Math.abs((val.projectTotalAmount - val.projectPaymentReceived) - val.projectBalanceAmount) <= 0.01,
    { message: 'Balance Amount must equal Total Agreed Price − Total Payment Received' }
  );

export const removalDismantlingSchema = z
  .object({
    projectId: z.string().min(1, 'Project ID is required'),
    actualDismantlingDate: z.string().min(1, 'Dismantling date is required'),
    warehouseId: z.string().optional(),
    supervisorId: z.string().min(1, 'Supervisor is required'),
    teamMembers: z.string().optional(),
    transportDetails: z.string().optional(),
    reconciliationNotes: z.string().optional(),
    afterPhotoUrls: z.array(z.string()).default([]),
    projectTotalAmount: z.coerce.number().min(0, 'Total Agreed Price cannot be negative').optional(),
    projectPaymentReceived: z.coerce.number().min(0, 'Total Payment Received cannot be negative').optional(),
    projectBalanceAmount: z.coerce.number().min(0, 'Balance Amount cannot be negative').optional(),
    outstandingPaymentNote: z.string().trim().max(500).optional(),
    paymentDateType: z.enum(['EXPECTED', 'ACTUAL']).optional(),
    outstandingPaymentDate: z.string().optional(),
    materialReturns: z
      .array(
        z.object({
          materialId: z.string().min(1),
          expectedSiteQty: z.coerce.number().int().min(0),
          collectedQty: z.coerce.number().int().min(0),
          usableReturnedQty: z.coerce.number().int().min(0),
          damagedQty: z.coerce.number().int().min(0).default(0),
          missingQty: z.coerce.number().int().min(0).default(0),
          remarks: z.string().optional(),
        })
      )
      .optional()
      .default([]),
  })
  .refine(
    (val) =>
      val.projectTotalAmount === undefined ||
      val.projectPaymentReceived === undefined ||
      val.projectBalanceAmount === undefined ||
      Math.abs((val.projectTotalAmount - val.projectPaymentReceived) - val.projectBalanceAmount) <= 0.01,
    { message: 'Balance Amount must equal Total Agreed Price − Total Payment Received' }
  );

export const scaffoldingDismantleEntrySchema = z.object({
  scaffoldingId: z.string().min(1, 'Scaffolding ID is required'),
  actualDismantlingDate: z.string().min(1, 'Actual dismantling date is required'),
  supervisorId: z.string().optional(),
  supervisorName: z.string().optional(),
  reconciliationNotes: z.string().optional(),
  paymentAmount: z.coerce.number().min(0, 'Payment amount cannot be negative').optional().default(0),
  paymentDate: z.string().optional(),
  paymentMode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE']).optional().default('CASH'),
  transactionReference: z.string().optional(),
  paymentRemarks: z.string().optional(),
});

export const scaffoldingDismantleSchema = z.object({
  projectId: z.string().min(1, 'Project ID is required'),
  mode: z.literal('SCAFFOLDING_WISE').optional().default('SCAFFOLDING_WISE'),
  scaffoldingEntries: z
    .array(scaffoldingDismantleEntrySchema)
    .min(1, 'Select at least one scaffolding unit to dismantle'),
  actorId: z.string().optional(),
  actorName: z.string().optional(),
});

export const invoiceGenerationSchema = z.object({
  customerId: z.string().min(1, 'Customer is required'),
  projectId: z.string().optional(),
  invoiceType: z.enum(['RENTAL_CHARGE', 'TRANSPORT', 'LABOUR', 'SHIFTING', 'DAMAGE_PENALTY']).default('RENTAL_CHARGE'),
  invoiceDate: z.string().min(1, 'Invoice date is required'),
  dueDate: z.string().min(1, 'Due date is required'),
  notes: z.string().optional(),
  lines: z.array(
    z.object({
      description: z.string().min(1, 'Line description is required'),
      hsnSacCode: z.string().default('997312'),
      quantity: z.coerce.number().int().positive().default(1),
      rate: z.coerce.number().min(0),
    })
  ).min(1, 'At least one invoice line item is required'),
});

export const paymentRecordSchema = z.object({
  invoiceId: z.string().min(1, 'Invoice is required'),
  customerId: z.string().min(1, 'Customer is required'),
  projectId: z.string().optional(),
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  paymentDate: z.string().min(1, 'Payment date is required'),
  paymentMethod: z.enum(['NEFT', 'RTGS', 'CHEQUE', 'UPI', 'CASH']),
  transactionReference: z.string().min(1, 'Transaction reference/UTR number is required'),
  bankName: z.string().optional(),
  remarks: z.string().optional(),
});

export const scaffoldingFinancialItemSchema = z.object({
  id: z.string().min(1),
  scaffoldingNumber: z.coerce.number().int().min(1),
  label: z.string().min(1),
  width: z.coerce.number().min(0, 'Width cannot be negative').optional(),
  depth: z.coerce.number().min(0, 'Depth cannot be negative').optional(),
  height: z.coerce.number().min(0, 'Height cannot be negative').optional(),
  unit: z.enum(['FEET', 'METERS']).optional(),
  amount: z.coerce.number().min(0, 'Scaffolding amount cannot be negative'),
  receivedAmount: z.coerce.number().min(0, 'Scaffolding received amount cannot be negative').default(0),
  balanceAmount: z.coerce.number().min(0).optional(),
});

export const addProjectSchema = z.object({
  mode: z.literal('DIRECT_PROJECT').optional(),
  customerId: z.string().optional(),
  customerName: z.string().min(1, 'Customer name is required'),
  customerPhone: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{10}$/.test(v), 'Phone number must be exactly 10 digits')
    .optional(),
  customerEmail: z.string().optional(),
  siteId: z.string().optional(),
  siteName: z.string().min(1, 'Site name is required'),
  siteAddress: z.string().min(1, 'Complete site address is required'),
  assignedSupervisorId: z.string().min(1, 'Supervisor assignment is required'),
  supervisorName: z.string().optional(),
  staffIds: z.array(z.string()).default([]),
  staffNames: z.array(z.string()).default([]),
  status: z.enum([
    'SITE_CREATED',
    'NOT_INSTALLED',
    'QUOTATION_DRAFT',
    'QUOTATION_SENT',
    'QUOTATION_ACCEPTED',
    'QUOTATION_REJECTED',
    'CONFIRMED_PROJECT',
    'SCHEDULED',
    'INSTALLED',
    'ACTIVE_RENTAL',
    'BUFFER_PERIOD',
    'EXTENSION_REQUESTED',
    'EXTENDED',
    'SHIFTING_PENDING',
    'SHIFTING_IN_PROGRESS',
    'REMOVAL_PENDING',
    'RETURNED_RECONCILIATION',
    'CLOSED',
    'CANCELLED',
  ]).default('NOT_INSTALLED'),
  width: z.coerce.number().min(0).default(0),
  depth: z.coerce.number().min(0).default(0),
  height: z.coerce.number().min(0).default(0),
  unit: z.enum(['FEET', 'METERS']).default('FEET'),
  installationDate: z.string().optional(),
  removalDate: z.string().optional(),
  rentalDurationMonths: z.coerce.number().int().min(0).optional(),
  rentalDurationDays: z.coerce.number().int().min(0).optional(),
  rentalDurationDisplay: z.string().optional(),
  totalAmount: z.coerce.number().min(0, 'Total amount cannot be negative').default(0),
  paymentReceived: z.coerce.number().min(0, 'Payment received cannot be negative').default(0),
  balanceAmount: z.coerce.number().min(0).optional(),
  isWheelScaffolding: z.boolean().optional(),
  scaffoldingCount: z.coerce.number().int().min(0).optional(),
  scaffoldingItems: z.array(scaffoldingFinancialItemSchema).optional(),
  vehicleCharges: z.coerce.number().min(0, 'Vehicle charges cannot be negative').default(0),
  remark: z.string().optional(),
  followUpDate: z.string().optional(),
  followUpNotes: z.string().optional(),
  rentalMode: z.enum(['BY_MONTH', 'BY_DATE']).optional(),
  hasCompanyGst: z.boolean().optional(),
  companyGstNumber: z.string().optional(),
  hasClientGst: z.boolean().optional(),
  clientGstNumber: z.string().optional(),
  clientRequestId: z.string().optional(),
}).refine((data) => data.paymentReceived <= data.totalAmount, {
  message: 'Payment Received cannot exceed Total Amount',
  path: ['paymentReceived'],
}).refine(
  (data) => !(data.installationDate && data.removalDate && data.removalDate < data.installationDate),
  {
    message: 'Date of Removal cannot be earlier than Date of Installation',
    path: ['removalDate'],
  }
);

export const challanMaterialEntrySchema = z.object({
  id: z.string().optional(),
  date: z.string().min(1, 'Entry date is required'),
  materialId: z.string().min(1, 'Material is required'),
  materialName: z.string().optional(),
  itemCode: z.string().optional(),
  unit: z.string().optional(),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
  remarks: z.string().optional(),
});

export const challanLostEntrySchema = z.object({
  id: z.string().optional(),
  date: z.string().min(1, 'Loss date is required'),
  materialId: z.string().min(1, 'Material is required'),
  materialName: z.string().optional(),
  itemCode: z.string().optional(),
  unit: z.string().optional(),
  quantity: z.coerce.number().int().min(1, 'Lost quantity must be at least 1'),
  reason: z.string().optional(),
});

export const challanUpsertSchema = z.object({
  customerId: z.string().min(1, 'Customer selection is required'),
  siteId: z.string().optional(),
  siteName: z.string().optional(),
  projectId: z.string().optional(),
  size: z.string().trim().min(1, 'Scaffolding size/dimensions is required'),
  issueDate: z.string().optional(),
  outputEntries: z.array(challanMaterialEntrySchema).min(1, 'At least one output material entry is required'),
  inputEntries: z.array(challanMaterialEntrySchema).default([]),
  lostEntries: z.array(challanLostEntrySchema).default([]),
  status: z.enum(['UNCLOSED', 'CLOSED']).optional(),
  lossApproved: z.boolean().optional(),
  notes: z.string().optional(),
  images: z
    .array(
      z.object({
        id: z.string().min(1),
        url: z.string().min(1),
        fileName: z.string().optional(),
        source: z.enum(['CAMERA', 'GALLERY']).optional(),
        uploadedAt: z.string().optional(),
      })
    )
    .optional()
    .default([]),
  clientRequestId: z.string().optional(),
});

export const challanImageSchema = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
  fileName: z.string().optional(),
  source: z.enum(['CAMERA', 'GALLERY']).optional(),
  uploadedAt: z.string().optional(),
});

export const challanAddReturnSchema = z.object({
  entries: z.array(challanMaterialEntrySchema).min(1, 'At least one return entry is required'),
  images: z.array(challanImageSchema).optional().default([]),
});

export const challanRecordLossSchema = z.object({
  entries: z.array(challanLostEntrySchema).min(1, 'At least one lost material entry is required'),
  approveLoss: z.boolean().optional(),
});
