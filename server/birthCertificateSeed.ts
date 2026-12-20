import type {
  AffidavitFieldConfig,
  AffidavitServiceRecord
} from '../src/types/affidavit.ts';

export const ACADEMIC_CLEARANCE_CATEGORY_ID = 'cat-academic-clearance-documents';
export const ACADEMIC_CLEARANCE_CATEGORY_SLUG = 'academic-clearance-documents';
export const ACADEMIC_CLEARANCE_CATEGORY_TITLE = 'ACADEMIC & CLEARANCE DOCUMENTS';

export const BIRTH_CERTIFICATE_SERVICE_ID = 'svc-birth-certificate-processing';
export const BIRTH_CERTIFICATE_SERVICE_SLUG = 'birth-certificate-processing';

export function buildBirthCertificateServiceSeed(
  categoryId = ACADEMIC_CLEARANCE_CATEGORY_ID,
  now = new Date().toISOString()
): {
  service: AffidavitServiceRecord;
  fields: AffidavitFieldConfig[];
} {
  const fields: AffidavitFieldConfig[] = [
    {
      id: 'fld-birth-cert-place-of-birth',
      affidavitServiceId: BIRTH_CERTIFICATE_SERVICE_ID,
      fieldKey: 'place_of_birth',
      label: 'Place of Birth',
      fieldType: 'text',
      placeholder: 'Enter hospital, town, or city of birth',
      helpText: 'Provide the exact hospital, clinic, town, or city where the birth occurred.',
      options: [],
      isRequired: true,
      sortOrder: 1
    },
    {
      id: 'fld-birth-cert-country-of-birth',
      affidavitServiceId: BIRTH_CERTIFICATE_SERVICE_ID,
      fieldKey: 'country_of_birth',
      label: 'Country of Birth',
      fieldType: 'text',
      placeholder: 'e.g., Nigeria',
      helpText: 'Country where the applicant was born.',
      options: [],
      isRequired: true,
      sortOrder: 2
    },
    {
      id: 'fld-birth-cert-father-name',
      affidavitServiceId: BIRTH_CERTIFICATE_SERVICE_ID,
      fieldKey: 'father_full_name',
      label: "Father's Full Name",
      fieldType: 'text',
      placeholder: "Enter father's full legal name",
      helpText: "Father's surname, first name, and middle name as recorded.",
      options: [],
      isRequired: true,
      sortOrder: 3
    },
    {
      id: 'fld-birth-cert-mother-name',
      affidavitServiceId: BIRTH_CERTIFICATE_SERVICE_ID,
      fieldKey: 'mother_full_name',
      label: "Mother's Full Name",
      fieldType: 'text',
      placeholder: "Enter mother's full legal name",
      helpText: "Mother's full legal name (including maiden surname if applicable).",
      options: [],
      isRequired: true,
      sortOrder: 4
    },
    {
      id: 'fld-birth-cert-reg-status',
      affidavitServiceId: BIRTH_CERTIFICATE_SERVICE_ID,
      fieldKey: 'birth_registration_status',
      label: 'Birth Registration Status',
      fieldType: 'select',
      placeholder: 'Select current registration status',
      helpText:
        'Selecting "Certificate Replacement / Reissue" requires uploading the Previous Birth Certificate in the next step.',
      options: [
        'Previously Registered',
        'Not Yet Registered',
        'Certificate Replacement / Reissue'
      ],
      isRequired: true,
      sortOrder: 5
    },
    {
      id: 'fld-birth-cert-nationality',
      affidavitServiceId: BIRTH_CERTIFICATE_SERVICE_ID,
      fieldKey: 'applicant_nationality',
      label: "Applicant's Nationality",
      fieldType: 'text',
      placeholder: 'e.g., Nigerian',
      helpText: 'Enter the applicant’s current nationality.',
      options: [],
      isRequired: true,
      sortOrder: 6
    }
  ];

  const service: AffidavitServiceRecord = {
    id: BIRTH_CERTIFICATE_SERVICE_ID,
    numberOrder: 43,
    slug: BIRTH_CERTIFICATE_SERVICE_SLUG,
    title: 'Birth Certificate Processing',
    description:
      'Assisted processing for official Birth Certificate applications, registrations, and replacements. Completed certificates are verified and issued by the authorised civil registration authority before being released securely to your MenMex dashboard.',
    instructions:
      'Complete your applicant profile, answer all six birth registration questions accurately, and upload any relevant supporting documents. If you are applying for a Certificate Replacement / Reissue, uploading your Previous Birth Certificate is required. Once processed, our team will upload the genuine authority-issued certificate for secure download.',
    categoryGroup: 'Personal & Identification Documents',
    categoryId,
    fulfilmentMethod: 'admin_processing',
    templateId: null,
    estimatedMinutes: 60,
    processingInfo:
      'Manual processing & digital delivery. Only the genuine, authorised certificate issued by the appropriate civil registration authority is uploaded and released after administrator approval.',
    iconName: 'FileCheck2',
    externalUrl: '',
    externalInstructions: '',
    requiredCustomerFields: [
      'firstName',
      'middleName',
      'surname',
      'dateOfBirth',
      'gender',
      'phoneNumber',
      'email',
      'residentialAddress',
      'stateOfOrigin',
      'lga'
    ],
    optionalCustomerFields: ['middleName', 'stateOfOrigin', 'lga'],
    requiredDocumentTypes: [
      {
        categoryKey: 'hospital_birth_record',
        label: 'Hospital Birth Record / Birth Notification',
        required: false,
        description: 'Optional scan or photo of hospital birth record or birth notification slip.'
      },
      {
        categoryKey: 'parent_valid_id',
        label: "Parent's Valid Identification",
        required: false,
        description: "Optional valid ID of parent (NIN slip, Voter's Card, Driver's Licence, or International Passport)."
      },
      {
        categoryKey: 'previous_birth_certificate',
        label: 'Previous Birth Certificate',
        required: false,
        description: 'Required only when Birth Registration Status is "Certificate Replacement / Reissue".',
        requiredWhenFieldKey: 'birth_registration_status',
        requiredWhenEquals: 'Certificate Replacement / Reissue'
      }
    ],
    deliveryFields: [],
    requiresPassportPhoto: false,
    requiresSignature: false,
    feeNgn: 15000,
    paymentRequired: true,
    isActive: true,
    updatedAt: now
  };

  return { service, fields };
}
