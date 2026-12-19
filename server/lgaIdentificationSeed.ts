import type {
  AffidavitFieldConfig,
  AffidavitServiceRecord,
  DocumentTemplateRecord
} from '../src/types/affidavit.ts';

export const LGA_IDENTIFICATION_TEMPLATE_ID = 'tpl-lga-letter-of-identification';
export const LGA_IDENTIFICATION_SERVICE_ID = 'svc-lga-letter-of-identification';
export const LGA_IDENTIFICATION_SERVICE_SLUG = 'letter-of-local-government-identification';

export function buildLgaIdentificationTemplateSeed(now = new Date().toISOString()): DocumentTemplateRecord {
  return {
    id: LGA_IDENTIFICATION_TEMPLATE_ID,
    name: 'Letter of Identification (Igbo Etiti LGA Exact)',
    description:
      'Exact A4 portrait clone of the Igbo Etiti Local Government Area Letter of Identification reference template. No logos, seals, QR codes, watermarks, reference numbers, or personal declarations.',
    headerBannerText: 'IGBO ETITI LOCAL GOVERNMENT AREA',
    subHeaderText: 'ENUGU STATE, NIGERIA',
    recipientBlock: 'TO WHOM IT MAY CONCERN',
    documentTitle: 'LETTER OF IDENTIFICATION',
    bodyBlocks: [
      {
        id: 'lga-id-blk-1',
        text: 'This is to certify that {{full_name}}, whose residential address is {{residential_address}}, has been presented for identification as an indigene of {{community_of_origin}}, within {{lga_name}}, {{state_name}}, Nigeria.',
        align: 'left',
        bold: false,
        marginBottom: 14
      },
      {
        id: 'lga-id-blk-2',
        text: 'Following the appropriate verification of the applicant\u2019s personal details and community of origin by the relevant authorities, the applicant may be recognised as an indigene of the Local Government Area, subject to the records and confirmation maintained by the Council.',
        align: 'left',
        bold: false,
        marginBottom: 14
      },
      {
        id: 'lga-id-blk-3',
        text: 'This letter is intended to serve as a formal record of identification for presentation to the relevant institution, organisation, or authority requesting confirmation of the applicant\u2019s local government and community of origin.',
        align: 'left',
        bold: false,
        marginBottom: 14
      },
      {
        id: 'lga-id-blk-4',
        text: 'It is issued at the applicant\u2019s request for official purposes and is subject to confirmation and authentication by the authorised officials of {{lga_name}}.',
        align: 'left',
        bold: false,
        marginBottom: 14
      }
    ],
    footerSignatureText:
      'Thank you.\n\nYours faithfully,\n\n{{authorised_officer_name}}\nFor: Local Government Chairman / Secretary\n{{lga_name}}\n\nDate: {{issue_date}}',
    fontFamily: 'Times',
    titleFontSize: 15,
    bodyFontSize: 11,
    lineGap: 5,
    marginTop: 74,
    marginRight: 77,
    marginBottom: 56,
    marginLeft: 77,
    showReferenceHeader: false,
    showSubmissionDate: false,
    fieldMappings: {
      __layout_preset: 'lga_identification_exact',
      community_of_origin: 'community_of_origin',
      lga_name: 'lga',
      state_name: 'state_of_origin',
      issue_date: 'issue_date',
      authorised_officer_name: 'authorised_officer_name'
    },
    sampleFileName: null,
    sampleFileMime: null,
    sampleFilePath: null,
    isActive: true,
    createdAt: now,
    updatedAt: now
  };
}

export function buildLgaIdentificationServiceSeed(now = new Date().toISOString()): {
  service: AffidavitServiceRecord;
  fields: AffidavitFieldConfig[];
} {
  const fields: AffidavitFieldConfig[] = [
    {
      id: 'fld-lga-id-community',
      affidavitServiceId: LGA_IDENTIFICATION_SERVICE_ID,
      fieldKey: 'community_of_origin',
      label: 'Community of Origin',
      fieldType: 'text',
      placeholder: 'e.g., Ukehe Community',
      helpText: 'Enter your autonomous community of origin within the Local Government Area.',
      options: [],
      isRequired: true,
      sortOrder: 1
    }
  ];

  const service: AffidavitServiceRecord = {
    id: LGA_IDENTIFICATION_SERVICE_ID,
    numberOrder: 38,
    slug: LGA_IDENTIFICATION_SERVICE_SLUG,
    title: 'Letter / Certificate of Local Government Identification',
    description:
      'Apply for a Local Government Letter of Identification. Submitted applications remain pending verification and approval by the relevant Local Government authority before official issuance.',
    instructions:
      'Complete your full name, current residential address, community of origin, Local Government Area, and State of origin accurately. Your application will remain pending verification and approval before the official Letter of Identification is issued.',
    categoryGroup: 'Local Government & Identification',
    categoryId: 'cat-affidavits-attestations',
    fulfilmentMethod: 'automatic_pdf',
    templateId: LGA_IDENTIFICATION_TEMPLATE_ID,
    estimatedMinutes: 15,
    processingInfo: 'Pending verification and approval by the relevant Local Government authority before official issuance.',
    iconName: 'FileText',
    externalUrl: '',
    externalInstructions: '',
    requiredCustomerFields: [
      'firstName',
      'middleName',
      'surname',
      'residentialAddress',
      'lga',
      'stateOfOrigin',
      'townOfOrigin',
      'phoneNumber',
      'email'
    ],
    requiredDocumentTypes: [],
    deliveryFields: [],
    requiresPassportPhoto: false,
    requiresSignature: false,
    feeNgn: 5000,
    paymentRequired: true,
    isActive: true,
    updatedAt: now
  };

  return { service, fields };
}
