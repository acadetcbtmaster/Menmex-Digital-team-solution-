export type UserRole = 'student' | 'admin';

export type RelationshipType = 'Biological Father' | 'Biological Mother' | 'Guardian';

export type PaymentStatus = 'pending' | 'verified' | 'failed';

export type AttestationStatus =
  | 'Awaiting Payment'
  | 'Payment Confirmed'
  | 'Form Incomplete'
  | 'Submitted'
  | 'Processing'
  | 'Under Review'
  | 'Correction Required'
  | 'Approved'
  | 'Document Ready'
  | 'Rejected';

export interface UserProfileRecord {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  passwordHash?: string;
  emailVerified: boolean;
  emailVerificationToken?: string | null;
  profilePhotoUrl?: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export type DocumentAvailabilityStatus = 'available' | 'coming_soon' | 'unavailable';

export interface DocumentCategoryRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  iconName: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AttestationServiceConfig {
  id: string;
  slug: string;
  categoryId?: string;
  title: string;
  description: string;
  requirements: string[];
  processingInfo: string;
  estimatedMinutes: number;
  feeNgn: number;
  currency: string;
  iconName?: string;
  availabilityStatus?: DocumentAvailabilityStatus;
  sortOrder?: number;
  isActive: boolean;
  whatsappContactEnabled?: boolean;
  whatsappContactRequired?: boolean;
  autoApproveEnabled?: boolean;
  autoApproveDelayMinutes?: number;
  updatedAt: string;
}

export interface ServicePaymentRecord {
  id: string;
  userId: string;
  serviceId: string;
  reference: string;
  gateway: string;
  amountKobo: number;
  amountNgn: number;
  currency: string;
  status: PaymentStatus;
  gatewayResponse?: Record<string, unknown> | null;
  verifiedAt?: string | null;
  createdAt: string;
  userFullName?: string;
  userEmail?: string;
}

export interface ValidationCheckItem {
  field: string;
  label: string;
  passed: boolean;
  message: string;
}

export interface ValidationReport {
  isValid: boolean;
  checkedAt: string;
  checks: ValidationCheckItem[];
  summary: string;
}

export interface AttestationApplicationRecord {
  id: string;
  referenceNumber: string;
  userId: string;
  serviceId: string;
  paymentId: string;
  status: AttestationStatus;
  institutionName: string;
  recipientDesignation: string;
  institutionAddress: string;
  institutionCity: string;
  institutionState: string;
  studentFullName: string;
  registrationNumber: string;
  parentFullName: string;
  relationshipType: RelationshipType;
  parentPhone: string;
  whatsappNumber?: string | null;
  parentAddress: string;
  declarationConfirmed: boolean;
  validationReport?: ValidationReport | null;
  correctionNote?: string | null;
  rejectionReason?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  approvedAt?: string | null;
  autoApproveDueAt?: string | null;
  autoApproved?: boolean;
  autoEmailStatus?: 'pending' | 'sent' | 'logged' | 'failed' | null;
  autoEmailSentAt?: string | null;
  autoEmailRecipient?: string | null;
  autoEmailError?: string | null;
  createdAt: string;
  updatedAt: string;
  // Joined convenience fields
  studentEmail?: string;
  studentPhone?: string;
  paymentReference?: string;
  paymentStatus?: PaymentStatus;
  paymentAmountNgn?: number;
  latestDocument?: GeneratedDocumentSummary | null;
  startedByAdminId?: string | null;
  startedByAdminName?: string | null;
  startedByAdminRole?: string | null;
  startedByAdminCode?: string | null;
  startedAt?: string | null;
  completedByAdminId?: string | null;
  completedByAdminName?: string | null;
  completedByAdminRole?: string | null;
  completedByAdminCode?: string | null;
  completedAt?: string | null;
}

export interface AttestationTemplateRecord {
  id: string;
  templateKey: string;
  title: string;
  bannerTopText: string;
  bannerSecondText: string;
  paragraphOne: string;
  paragraphTwo: string;
  paragraphThree: string;
  closingText: string;
  updatedAt: string;
}

export interface ApplicationReviewRecord {
  id: string;
  applicationId: string;
  reviewerId: string;
  reviewerName: string;
  action: 'approved' | 'correction_requested' | 'rejected';
  reason?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface GeneratedDocumentSummary {
  id: string;
  applicationId: string;
  documentReference: string;
  version: number;
  fileName: string;
  mimeType: string;
  sha256Checksum: string;
  generatedBy: string;
  createdAt: string;
}

export interface GeneratedDocumentRecord extends GeneratedDocumentSummary {
  pdfBase64: string;
}

export interface ApplicationAuditLogRecord {
  id: string;
  applicationId?: string | null;
  userId?: string | null;
  actorRole: string;
  action: string;
  details: Record<string, unknown>;
  createdAt: string;
}
