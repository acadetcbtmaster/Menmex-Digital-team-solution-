export type AffidavitStatus =
  | 'Pending'
  | 'Pending Payment'
  | 'Awaiting Payment'
  | 'Awaiting Submission'
  | 'Awaiting Processing'
  | 'Submitted'
  | 'Pending Review'
  | 'Under Review'
  | 'Processing'
  | 'Awaiting Supporting Documents'
  | 'Ready for Approval'
  | 'Awaiting Additional Information'
  | 'Correction Required'
  | 'Requires Correction'
  | 'Approved'
  | 'Ready for Collection'
  | 'Completed'
  | 'Rejected';

export const AFFIDAVIT_STATUSES: AffidavitStatus[] = [
  'Pending',
  'Pending Payment',
  'Awaiting Submission',
  'Awaiting Processing',
  'Submitted',
  'Pending Review',
  'Under Review',
  'Processing',
  'Awaiting Supporting Documents',
  'Ready for Approval',
  'Awaiting Additional Information',
  'Correction Required',
  'Requires Correction',
  'Approved',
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

export type DynamicFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'radio'
  | 'checkbox_group'
  | 'yes_no'
  | 'file'
  | 'image'
  | 'document'
  | 'signature'
  | 'tel';

export const DYNAMIC_FIELD_TYPE_OPTIONS: { value: DynamicFieldType; label: string; description: string }[] = [
  { value: 'text', label: 'Short Text', description: 'Single-line text input' },
  { value: 'textarea', label: 'Long Text', description: 'Multi-line paragraph response' },
  { value: 'number', label: 'Number', description: 'Numeric value with optional min/max' },
  { value: 'date', label: 'Date', description: 'Calendar date picker' },
  { value: 'tel', label: 'Phone Number', description: 'Telephone contact input' },
  { value: 'select', label: 'Dropdown', description: 'Dropdown list selection' },
  { value: 'radio', label: 'Single-Choice Radio', description: 'Select one option via radio buttons' },
  { value: 'checkbox_group', label: 'Multiple-Choice Checkbox', description: 'Select one or more options' },
  { value: 'yes_no', label: 'Yes / No Question', description: 'Boolean Yes or No toggle' },
  { value: 'file', label: 'File Upload', description: 'Any permitted document or image upload' },
  { value: 'image', label: 'Image Upload', description: 'JPG or PNG image upload' },
  { value: 'document', label: 'Document Upload', description: 'Official PDF or scanned document' },
  { value: 'signature', label: 'Signature Upload', description: 'Signed specimen image or PDF' }
];

export interface DependentFieldConfig {
  enabled: boolean;
  parentFieldKey: string;
  inactiveMode?: 'disable' | 'hide';
  optionsByParentValue?: Record<string, string[]>;
  showForParentValues?: string[];
}

export interface FieldValidationRules {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
  patternMessage?: string;
  dependentConfig?: DependentFieldConfig;
}

export type FulfilmentMethod =
  | 'automatic_pdf'
  | 'manual_digital_delivery'
  | 'admin_processing'
  | 'digital_product'
  | 'external_service';

export const FULFILMENT_METHOD_OPTIONS: {
  value: FulfilmentMethod;
  label: string;
  shortDesc: string;
}[] = [
  {
    value: 'automatic_pdf',
    label: 'Automatic PDF Generation from Document Template',
    shortDesc: 'Generate formatted A4 PDF from an assigned template populated with customer submission answers and date.'
  },
  {
    value: 'manual_digital_delivery',
    label: 'Manual Processing & Digital Delivery (Branded Card PDF + Email)',
    shortDesc: 'Admin manually processes paid requests, enters configured delivery credentials (PIN/serial/exam info), previews & approves a horizontal MenMex PDF card, and sends it to the customer dashboard & email.'
  },
  {
    value: 'admin_processing',
    label: 'Manual Admin Processing + Upload Processed Document',
    shortDesc: 'Administrator reviews application and attaches a processed legal/official file for download.'
  },
  {
    value: 'digital_product',
    label: 'Digital Product Delivery (PIN / Serial / Token / Download)',
    shortDesc: 'Administrator fulfills request by delivering a PIN, serial number, token, or digital code to customer dashboard.'
  },
  {
    value: 'external_service',
    label: 'External Service / Assisted Processing + Instructions',
    shortDesc: 'Provides assisted external portal/institutional processing instructions, links, and status updates.'
  }
];

export type DeliveryFieldInputType = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'url';

export interface DeliveryFieldConfig {
  id: string;
  fieldKey: string;
  label: string;
  fieldType: DeliveryFieldInputType;
  placeholder?: string;
  options?: string[];
  isRequired: boolean;
  isSensitive?: boolean;
  placement?: 'left' | 'right' | 'footer';
  sortOrder: number;
}

export interface ManualDeliveryRecord {
  id: string;
  applicationId: string;
  serviceId: string;
  userId: string;
  version: number;
  deliveryData: Record<string, string>;
  deliveryFieldsSnapshot: DeliveryFieldConfig[];
  instructions?: string;
  adminNote: string;
  isApproved: boolean;
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  pdfDocumentId?: string | null;
  pdfDocument?: AffidavitDocumentRecord | null;
  emailStatus: 'not_sent' | 'sent' | 'logged' | 'failed';
  emailRecipient?: string | null;
  emailSentAt?: string | null;
  emailError?: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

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
  whatsappNumber?: string;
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
  validationRules?: FieldValidationRules;
  isRequired: boolean;
  sortOrder: number;
}

export interface RequiredDocumentOption {
  categoryKey: string;
  label: string;
  required: boolean;
  description?: string;
  requiredWhenFieldKey?: string;
  requiredWhenEquals?: string;
}

export interface AffidavitServiceRecord {
  id: string;
  numberOrder: number;
  slug: string;
  title: string;
  description: string;
  instructions: string;
  categoryGroup: string;
  categoryId?: string;
  fulfilmentMethod?: FulfilmentMethod;
  templateId?: string | null;
  configuredIssueDate?: string | null;
  estimatedMinutes?: number;
  processingInfo?: string;
  iconName?: string;
  imageUrl?: string | null;
  externalUrl?: string | null;
  externalInstructions?: string | null;
  requiredCustomerFields: CommonCustomerFieldKey[];
  optionalCustomerFields?: CommonCustomerFieldKey[];
  requiredDocumentTypes: RequiredDocumentOption[];
  deliveryFields?: DeliveryFieldConfig[];
  requiresPassportPhoto: boolean;
  requiresSignature: boolean;
  feeNgn: number;
  paymentRequired: boolean;
  isActive: boolean;
  allowApplicantRevisionNotes?: boolean;
  revisionNoteLabel?: string;
  whatsappContactEnabled?: boolean;
  whatsappContactRequired?: boolean;
  isReady?: boolean;
  readinessReason?: string | null;
  updatedAt: string;
  fields?: AffidavitFieldConfig[];
}

export interface TemplateBodyBlock {
  id: string;
  text: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  bold?: boolean;
  fontSize?: number;
  marginBottom?: number;
}

export interface DocumentTemplateRecord {
  id: string;
  name: string;
  description: string;
  headerBannerText: string;
  subHeaderText: string;
  recipientBlock: string;
  documentTitle: string;
  bodyBlocks: TemplateBodyBlock[];
  footerSignatureText: string;
  fontFamily: 'Times' | 'Helvetica';
  titleFontSize: number;
  bodyFontSize: number;
  lineGap: number;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  showReferenceHeader: boolean;
  showSubmissionDate: boolean;
  fieldMappings: Record<string, string>;
  sampleFileName?: string | null;
  sampleFileMime?: string | null;
  sampleFilePath?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceGeneratedDocumentRecord {
  id: string;
  applicationId: string;
  templateId: string;
  documentId: string;
  submittedDateUsed: string;
  createdAt: string;
}

export interface FulfilmentPayload {
  method: FulfilmentMethod;
  pin?: string;
  serialNumber?: string;
  token?: string;
  accessLink?: string;
  instructions?: string;
  deliveryValues?: Record<string, string>;
  externalReference?: string;
  deliveredAt?: string;
  deliveredByName?: string;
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

export interface ApplicationNoteExchange {
  id: string;
  title?: string;
  content: string;
  editableByApplicant: boolean;
  applicantEditedContent?: string;
  applicantNote?: string;
  applicantAttachmentDocId?: string | null;
  status: 'sent_to_applicant' | 'returned_by_applicant' | 'acknowledged';
  sentById: string;
  sentByName: string;
  sentAt: string;
  respondedAt?: string | null;
  updatedAt: string;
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
  categoryIdSnapshot?: string | null;
  categoryNameSnapshot?: string | null;
  fulfilmentMethodSnapshot?: FulfilmentMethod;
  status: AffidavitStatus;
  paymentId?: string | null;
  paymentReference?: string | null;
  customerInfoSnapshot: Partial<CustomerAffidavitProfile>;
  declarationConfirmed: boolean;
  adminNotes: string;
  adminTaxId?: string;
  correctionNote?: string | null;
  noteExchanges?: ApplicationNoteExchange[];
  rejectionReason?: string | null;
  finalDocumentId?: string | null;
  activeManualDeliveryId?: string | null;
  fulfilmentPayload?: FulfilmentPayload | null;
  fulfilledAt?: string | null;
  fulfilledBy?: string | null;
  submittedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  answers?: AffidavitAnswerRecord[];
  documents?: AffidavitDocumentRecord[];
  statusHistory?: AffidavitStatusHistoryRecord[];
  finalDocument?: AffidavitDocumentRecord | null;
  manualDelivery?: ManualDeliveryRecord | null;
  manualDeliveries?: ManualDeliveryRecord[];
  userFullName?: string;
  userEmail?: string;
  userPhone?: string;
  whatsappNumber?: string | null;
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
