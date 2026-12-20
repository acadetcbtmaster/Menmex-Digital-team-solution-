import type {
  AffidavitFieldConfig,
  AffidavitServiceRecord
} from '../src/types/affidavit.ts';
import { ACADEMIC_CLEARANCE_CATEGORY_ID } from './birthCertificateSeed.ts';

export const NIMC_NIN_SERVICE_ID = 'svc-nimc-nin-slip-processing';
export const NIMC_NIN_SERVICE_SLUG = 'nimc-nin-slip-processing';

export function buildNimcNinServiceSeed(
  categoryId = ACADEMIC_CLEARANCE_CATEGORY_ID,
  now = new Date().toISOString()
): {
  service: AffidavitServiceRecord;
  fields: AffidavitFieldConfig[];
} {
  const fields: AffidavitFieldConfig[] = [
    {
      id: 'fld-nimc-nin-slip-format',
      affidavitServiceId: NIMC_NIN_SERVICE_ID,
      fieldKey: 'preferred_slip_format',
      label: 'Preferred Slip Presentation (Optional)',
      fieldType: 'select',
      placeholder: 'Select slip format preference',
      helpText: 'Optional preference for your official NIMC NIN slip format.',
      options: [
        'Improved NIN Slip',
        'Premium NIN Slip',
        'Regular NIN Slip'
      ],
      isRequired: false,
      sortOrder: 1
    },
    {
      id: 'fld-nimc-nin-additional-notes',
      affidavitServiceId: NIMC_NIN_SERVICE_ID,
      fieldKey: 'additional_processing_notes',
      label: 'Additional Processing Notes (Optional)',
      fieldType: 'textarea',
      placeholder: 'Any helpful delivery or verification remarks for the administrator...',
      helpText: 'Optional instructions or clarification for our processing team.',
      options: [],
      isRequired: false,
      sortOrder: 2
    }
  ];

  const service: AffidavitServiceRecord = {
    id: NIMC_NIN_SERVICE_ID,
    numberOrder: 44,
    slug: NIMC_NIN_SERVICE_SLUG,
    title: 'NIMC NIN Slip Processing',
    description:
      'Assisted processing and official retrieval for your genuine NIMC National Identification Number (NIN) Slip. After administrative verification, only the genuine NIMC-issued slip is released securely to your MenMex dashboard.',
    instructions:
      'Complete your personal details (middle name is optional) and upload a clear passport photograph. Once your payment is verified and submitted, a MenMex administrator will process your application and upload your genuine NIMC-issued slip for download.',
    categoryGroup: 'Personal & Identification Documents',
    categoryId,
    fulfilmentMethod: 'admin_processing',
    templateId: null,
    estimatedMinutes: 45,
    processingInfo:
      'Manual administrative processing. MenMex generates an internal compact application summary from your submitted profile, and upon official processing releases only the genuine NIMC-issued slip directly to your dashboard and email.',
    iconName: 'BadgeCheck',
    externalUrl: '',
    externalInstructions: '',
    requiredCustomerFields: [
      'firstName',
      'middleName',
      'surname',
      'gender',
      'dateOfBirth',
      'phoneNumber',
      'email',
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
