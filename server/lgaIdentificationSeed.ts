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
    name: 'Letter of Identification (Dynamic LGA Template)',
    description:
      'Reusable A4 portrait Letter of Identification format. Dynamically populates the LGA/Council heading, State subheading, applicant full name, residential address, community of origin, council name, issue date, and authorised officer name for each applicant.',
    headerBannerText: '{{lga_name}}',
    subHeaderText: '{{state_name}}, NIGERIA',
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
        text: 'Following the appropriate verification of the applicant\u2019s personal details and community of origin by the relevant authorities, the applicant may be recognised as an indigene of the Local Government Area, subject to the records and confirmation maintained by {{council_name}}.',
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
      'Thank you.\n\nYours faithfully,\n\n{{authorised_officer_name}}\nFor: {{signing_title}}\n{{lga_name}}\n\nDate: {{issue_date}}',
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
      council_name: 'council_name',
      lga_name: 'lga',
      state_name: 'state_of_origin',
      issue_date: 'issue_date',
      authorised_officer_name: 'authorised_officer_name',
      signing_title: 'signing_title'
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
      placeholder: 'Enter your community or town of origin',
      helpText: 'This appears directly in the identification letter body.',
      options: [],
      isRequired: true,
      sortOrder: 1
    },
    {
      id: 'fld-lga-id-council',
      affidavitServiceId: LGA_IDENTIFICATION_SERVICE_ID,
      fieldKey: 'council_name',
      label: 'Local Government Council Name (Optional)',
      fieldType: 'text',
      placeholder: 'Leave blank to use your LGA name as the heading',
      helpText: 'If filled, this exact council/LGA title is used as the letter heading and closing.',
      options: [],
      isRequired: false,
      sortOrder: 2
    }
  ];

  const service: AffidavitServiceRecord = {
    id: LGA_IDENTIFICATION_SERVICE_ID,
    numberOrder: 38,
    slug: LGA_IDENTIFICATION_SERVICE_SLUG,
    title: 'Letter / Certificate of Local Government Identification',
    description:
      'Apply for a Local Government Letter of Identification customised dynamically to your Local Government Area, State, council, and community of origin. Applications remain pending verification and approval before official issuance.',
    instructions:
      'Enter your full name, residential address, Local Government Area, State of origin, community of origin, and optional Council name accurately. Your letter heading and body will automatically reflect your details and remain pending approval before issuance.',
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
