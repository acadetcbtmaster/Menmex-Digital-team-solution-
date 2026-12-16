export type AffidavitStatus =
  | 'Pending Review'
  | 'Under Review'
  | 'Correction Required'
  | 'Awaiting Payment'
  | 'Processing'
  | 'Ready for Collection'
  | 'Completed'
  | 'Rejected';

export const AFFIDAVIT_STATUSES: AffidavitStatus[] = [
  'Pending Review',
  'Under Review',
  'Correction Required',
  'Awaiting Payment',
  'Processing',
  'Ready for Collection',
  'Completed',
  'Rejected'
];

export type CommonCustomerFieldKey =
  | 'firstName'
  | 'middleName'
  | 'surname'
  | 'dateOfBirth'
  | 'gender'
  | 'maritalStatus'
  | 'occupation'
  | 'phoneNumber'
  | 'email'
  | 'residentialAddress'
  | 'nationality'
  | 'stateOfOrigin'
  | 'lga'
  | 'townOfOrigin'
  | 'idType'
  | 'idNumber'
  | 'passportPhoto'
  | 'signature';

export type DynamicFieldType = 'text' | 'textarea' | 'date' | 'select' | 'tel' | 'number';

export interface CustomerAffidavitProfile {
  userId: string;
  firstName: string;
  middleName: string;
  surname: string;
  dateOfBirth: string;
  gender: string;
  maritalStatus: string;
  occupation: string;
  phoneNumber: string;
  email: string;
  residentialAddress: string;
  nationality: string;
  stateOfOrigin: string;
  lga: string;
  townOfOrigin: string;
  idType: string;
  idNumber: string;
  passportPhotoDocId?: string | null;
  signatureDocId?: string | null;
  updatedAt: string;
}

export interface AffidavitFieldConfig {
  id: string;
  affidavitServiceId: string;
  fieldKey: string;
  label: string;
  fieldType: DynamicFieldType;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  isRequired: boolean;
  sortOrder: number;
}

export interface RequiredDocumentOption {
  categoryKey: string;
  label: string;
  required: boolean;
  description?: string;
}

export interface AffidavitServiceRecord {
  id: string;
  numberOrder: number;
  slug: string;
  title: string;
  description: string;
  instructions: string;
  categoryGroup: string;
  requiredCustomerFields: CommonCustomerFieldKey[];
  requiredDocumentTypes: RequiredDocumentOption[];
  requiresPassportPhoto: boolean;
  requiresSignature: boolean;
  feeNgn: number;
  paymentRequired: boolean;
  isActive: boolean;
  updatedAt: string;
  fields?: AffidavitFieldConfig[];
}

export interface AffidavitAnswerRecord {
  id: string;
  applicationId: string;
  fieldKey: string;
  fieldLabel: string;
  fieldValue: string;
}

export interface AffidavitDocumentRecord {
  id: string;
  applicationId?: string | null;
  userId: string;
  documentCategory: string;
  originalFileName: string;
  storedRelativePath?: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf' | string;
  fileSize: number;
  sha256Checksum: string;
  uploadedByRole: 'student' | 'admin';
  isFinalProcessed: boolean;
  createdAt: string;
}

export interface AffidavitStatusHistoryRecord {
  id: string;
  applicationId: string;
  status: AffidavitStatus;
  changedById: string;
  changedByName: string;
  note: string;
  createdAt: string;
}

export type AffidavitPaymentStatus = 'pending' | 'verified' | 'failed';

export interface AffidavitPaymentRecord {
  id: string;
  userId: string;
  affidavitServiceId: string;
  affidavitTitle?: string;
  reference: string;
  gateway: 'paystack';
  amountKobo: number;
  amountNgn: number;
  currency: 'NGN';
  status: AffidavitPaymentStatus;
  applicationId?: string | null;
  gatewayResponse?: Record<string, unknown> | null;
  verifiedAt?: string | null;
  createdAt: string;
}

export interface AffidavitApplicationRecord {
  id: string;
  referenceNumber: string;
  userId: string;
  affidavitServiceId: string;
  affidavitTitleSnapshot: string;
  status: AffidavitStatus;
  paymentId?: string | null;
  paymentReference?: string | null;
  customerInfoSnapshot: Partial<CustomerAffidavitProfile>;
  declarationConfirmed: boolean;
  adminNotes: string;
  correctionNote?: string | null;
  rejectionReason?: string | null;
  finalDocumentId?: string | null;
  submittedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  answers?: AffidavitAnswerRecord[];
  documents?: AffidavitDocumentRecord[];
  statusHistory?: AffidavitStatusHistoryRecord[];
  finalDocument?: AffidavitDocumentRecord | null;
  userFullName?: string;
  userEmail?: string;
  userPhone?: string;
}
