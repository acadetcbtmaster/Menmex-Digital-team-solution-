import type {
  AffidavitFieldConfig,
  AffidavitServiceRecord,
  DocumentTemplateRecord
} from '../src/types/affidavit.ts';
import { ACADEMIC_CLEARANCE_CATEGORY_ID } from './birthCertificateSeed.ts';

export const NIN_INFO_SUMMARY_TEMPLATE_ID = 'tpl-nin-information-summary';
export const NIN_INFO_SUMMARY_SERVICE_ID = 'svc-nin-information-summary';
export const NIN_INFO_SUMMARY_SERVICE_SLUG = 'nin-information-summary';

export function buildNinInfoSummaryTemplateSeed(
  now = new Date().toISOString()
): DocumentTemplateRecord {
  const defaultIssueDate = /^\d{4}-\d{2}-\d{2}/.test(now) ? now.slice(0, 10) : '2026-12-20';
  return {
    id: NIN_INFO_SUMMARY_TEMPLATE_ID,
    name: 'NIN Information Summary (A4 Portrait Two-Panel Card)',
    description:
      'Fixed A4 portrait white-background two-panel NIN Information Summary card with thin black borders, top customer information panel + right passport photograph (Section A), fixed lower blank/neutral rectangular panel (Section B), and admin-configured Issue Date.',
    headerBannerText: 'NIN INFORMATION SUMMARY',
    subHeaderText: 'Unofficial Customer Information Preview',
    recipientBlock: '',
    documentTitle: 'NIN INFORMATION SUMMARY',
    bodyBlocks: [
      {
        id: 'nin-sum-blk-note',
        text: 'Note: This NIN Information Summary is an unofficial customer information preview generated strictly from submitted customer details. Confirm all entries against official identity records.',
        align: 'left',
        bold: false,
        marginBottom: 8
      }
    ],
    footerSignatureText: 'Unofficial Customer Information Preview',
    fontFamily: 'Helvetica',
    titleFontSize: 12,
    bodyFontSize: 7.5,
    lineGap: 2,
    marginTop: 36,
    marginRight: 38,
    marginBottom: 36,
    marginLeft: 38,
    showReferenceHeader: true,
    showSubmissionDate: false,
    fieldMappings: {
      __layout_preset: 'nin_information_summary_exact',
      configuredIssueDate: defaultIssueDate,
      nin_number: 'nin_number'
    },
    sampleFileName: null,
    sampleFileMime: null,
    sampleFilePath: null,
    isActive: true,
    createdAt: now,
    updatedAt: now
  };
}

export function buildNinInfoSummaryServiceSeed(
  categoryId = ACADEMIC_CLEARANCE_CATEGORY_ID,
  now = new Date().toISOString()
): {
  service: AffidavitServiceRecord;
  fields: AffidavitFieldConfig[];
} {
  const defaultIssueDate = /^\d{4}-\d{2}-\d{2}/.test(now) ? now.slice(0, 10) : '2026-12-20';

  const fields: AffidavitFieldConfig[] = [
    {
      id: 'fld-nin-info-nin',
      affidavitServiceId: NIN_INFO_SUMMARY_SERVICE_ID,
      fieldKey: 'nin_number',
      label: 'National Identification Number (NIN)',
      fieldType: 'text',
      placeholder: 'Enter your 11-digit NIN',
      helpText:
        'Enter the exact 11-digit National Identification Number to appear on your NIN Information Summary.',
      options: [],
      validationRules: {
        minLength: 11,
        maxLength: 11,
        pattern: '^\\d{11}$',
        patternMessage: 'Please enter a valid 11-digit National Identification Number (NIN).'
      },
      isRequired: true,
      sortOrder: 1
    }
  ];

  const service: AffidavitServiceRecord = {
    id: NIN_INFO_SUMMARY_SERVICE_ID,
    numberOrder: 45,
    slug: NIN_INFO_SUMMARY_SERVICE_SLUG,
    title: 'NIN Information Summary',
    description:
      'Generate a structured A4 portrait two-panel NIN Information Summary PDF (Unofficial Customer Information Preview) automatically populated from your submitted personal details and passport photograph.',
    instructions:
      'Provide your Surname, First Name, Middle Name (optional), Gender, Residential Address, State, Local Government Area, 11-digit NIN, and upload a clear Passport Photograph. The Issue Date and official document layout are controlled by the administrator.',
    categoryGroup: 'Personal & Identification Documents',
    categoryId,
    fulfilmentMethod: 'automatic_pdf',
    templateId: NIN_INFO_SUMMARY_TEMPLATE_ID,
    configuredIssueDate: defaultIssueDate,
    estimatedMinutes: 30,
    processingInfo:
      'Automated A4 portrait PDF generation upon administrator review and approval. Available in your customer dashboard and sent via email where configured.',
    iconName: 'FileCheck2',
    externalUrl: '',
    externalInstructions: '',
    requiredCustomerFields: [
      'surname',
      'firstName',
      'middleName',
      'gender',
      'residentialAddress',
      'stateOfOrigin',
      'lga',
      'passportPhoto'
    ],
    optionalCustomerFields: ['middleName'],
    requiredDocumentTypes: [],
    deliveryFields: [],
    requiresPassportPhoto: true,
    requiresSignature: false,
    feeNgn: 5000,
    paymentRequired: true,
    isActive: true,
    updatedAt: now
  };

  return { service, fields };
}
