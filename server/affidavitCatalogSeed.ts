import type {
  AffidavitFieldConfig,
  AffidavitServiceRecord,
  CommonCustomerFieldKey,
  RequiredDocumentOption
} from '../src/types/affidavit.ts';

const CORE_IDENTITY_FIELDS: CommonCustomerFieldKey[] = [
  'firstName',
  'middleName',
  'surname',
  'dateOfBirth',
  'gender',
  'phoneNumber',
  'email',
  'residentialAddress',
  'nationality',
  'stateOfOrigin',
  'lga',
  'idType',
  'idNumber'
];

const FULL_PERSONAL_FIELDS: CommonCustomerFieldKey[] = [
  'firstName',
  'middleName',
  'surname',
  'dateOfBirth',
  'gender',
  'maritalStatus',
  'occupation',
  'phoneNumber',
  'email',
  'residentialAddress',
  'nationality',
  'stateOfOrigin',
  'lga',
  'townOfOrigin',
  'idType',
  'idNumber'
];

const COMPACT_APPLICANT_FIELDS: CommonCustomerFieldKey[] = [
  'firstName',
  'middleName',
  'surname',
  'gender',
  'occupation',
  'phoneNumber',
  'email',
  'residentialAddress',
  'nationality',
  'stateOfOrigin',
  'idType',
  'idNumber'
];

const DOC_STANDARD_ID: RequiredDocumentOption = {
  categoryKey: 'national_id',
  label: 'Valid Government ID (NIN / Voter Card / Driver Licence / Passport)',
  required: true,
  description: 'Clear JPG, PNG, or PDF copy of applicant valid identification.'
};

const DOC_PASSPORT_PHOTO: RequiredDocumentOption = {
  categoryKey: 'passport_photo',
  label: 'Recent Passport Photograph',
  required: true,
  description: 'Clear recent colour passport photograph on a plain background.'
};

const DOC_BIRTH_CERT: RequiredDocumentOption = {
  categoryKey: 'birth_certificate',
  label: 'Birth Certificate / Hospital Record / Previous Age Document',
  required: false,
  description: 'Upload supporting birth evidence if available.'
};

const DOC_MARRIAGE_CERT: RequiredDocumentOption = {
  categoryKey: 'marriage_certificate',
  label: 'Marriage Certificate / Traditional Marriage Proof',
  required: false,
  description: 'Supporting document where marriage status or name change applies.'
};

const DOC_SCHOOL_DOC: RequiredDocumentOption = {
  categoryKey: 'school_document',
  label: 'Academic Credentials / School Admission / Result Document',
  required: false,
  description: 'Upload result, transcript, admission letter, or school ID card.'
};

const DOC_PREVIOUS_AFFIDAVIT: RequiredDocumentOption = {
  categoryKey: 'previous_affidavit',
  label: 'Previous Affidavit / Official Record (if any)',
  required: false,
  description: 'Upload any earlier affidavit, newspaper publication, or reference document.'
};

const DOC_POLICE_OR_EVIDENCE: RequiredDocumentOption = {
  categoryKey: 'supporting_evidence',
  label: 'Police Extract / Ownership Receipt / Supporting Evidence',
  required: false,
  description: 'Upload receipt, police extract, authorization letter, or corroborating document.'
};

function makeField(
  serviceId: string,
  sortOrder: number,
  fieldKey: string,
  label: string,
  fieldType: AffidavitFieldConfig['fieldType'],
  opts: {
    placeholder?: string;
    helpText?: string;
    options?: string[];
    isRequired?: boolean;
  } = {}
): AffidavitFieldConfig {
  return {
    id: `${serviceId}-fld-${sortOrder}`,
    affidavitServiceId: serviceId,
    fieldKey,
    label,
    fieldType,
    placeholder: opts.placeholder || '',
    helpText: opts.helpText || '',
    options: opts.options || [],
    isRequired: opts.isRequired ?? true,
    sortOrder
  };
}

interface RawSeed {
  numberOrder: number;
  slug: string;
  title: string;
  categoryGroup: string;
  description: string;
  instructions: string;
  customerFields: CommonCustomerFieldKey[];
  docs: RequiredDocumentOption[];
  requiresPassportPhoto?: boolean;
  requiresSignature?: boolean;
  buildFields: (serviceId: string) => AffidavitFieldConfig[];
}

const RAW_SEEDS: RawSeed[] = [
  {
    numberOrder: 1,
    slug: 'general-form-of-affidavit',
    title: 'General Form of Affidavit',
    categoryGroup: 'General & Facts',
    description: 'Standard sworn statement setting out general facts, declarations, or clarifications for official use.',
    instructions: 'Ensure all facts stated are truthful, chronological, and specific to the receiving organization.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_POLICE_OR_EVIDENCE],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'purpose_of_affidavit', 'Purpose of Affidavit', 'text', { placeholder: 'e.g., Clarification of personal records for employment' }),
      makeField(sid, 2, 'receiving_authority', 'Receiving Institution / Authority', 'text', { placeholder: 'e.g., The Registrar / Employer / Embassy' }),
      makeField(sid, 3, 'statement_of_facts', 'Detailed Statement of Facts to Swear To', 'textarea', { placeholder: 'Write clear numbered or chronological facts...' }),
      makeField(sid, 4, 'date_of_event', 'Relevant Incident / Reference Date', 'date', { isRequired: false })
    ]
  },
  {
    numberOrder: 2,
    slug: 'affidavit-of-sponsorship',
    title: 'Affidavit of Sponsorship',
    categoryGroup: 'Family & Sponsorship',
    description: 'Sworn declaration by a sponsor undertaking financial responsibility for a student or traveller.',
    instructions: 'Provide complete sponsor identity, relationship to beneficiary, beneficiary institution, and scope of sponsorship.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_SCHOOL_DOC, DOC_POLICE_OR_EVIDENCE],
    requiresPassportPhoto: true,
    buildFields: [
      { key: 'sponsor_full_name', label: 'Sponsor Full Name', type: 'text', placeholder: 'Full name of person sponsoring' },
      { key: 'sponsor_occupation', label: 'Sponsor Occupation / Business', type: 'text', placeholder: 'e.g., Civil Servant / Business Owner' },
      { key: 'sponsor_income_source', label: 'Sponsor Source of Income', type: 'text', placeholder: 'e.g., Monthly Salary & Trading Income' },
      { key: 'relationship_to_beneficiary', label: 'Relationship to Beneficiary', type: 'select', options: ['Father', 'Mother', 'Uncle', 'Aunt', 'Sibling', 'Guardian', 'Employer / Organization', 'Other'] },
      { key: 'beneficiary_full_name', label: 'Beneficiary Full Name', type: 'text', placeholder: 'Full name of student/beneficiary' },
      { key: 'beneficiary_institution', label: 'Beneficiary Institution / Embassy / Program', type: 'text', placeholder: 'Name of university, college, or embassy' },
      { key: 'sponsorship_scope', label: 'Sponsorship Scope & Duration', type: 'textarea', placeholder: 'Tuition, accommodation, feeding, travel expenses, and duration' }
    ].map((f, idx) => (sid: string) => makeField(sid, idx + 1, f.key, f.label, f.type as AffidavitFieldConfig['fieldType'], { placeholder: f.placeholder, options: f.options })).reduce((acc, fn) => (sid: string) => [...acc(sid), fn(sid)], (_sid: string): AffidavitFieldConfig[] => [])
  },
  {
    numberOrder: 3,
    slug: 'statutory-declaration-of-age',
    title: 'Statutory Declaration of Age',
    categoryGroup: 'Identity & Vital Records',
    description: 'Statutory declaration establishing true date and place of birth when a birth certificate is unavailable.',
    instructions: 'Provide accurate date of birth, place of birth, parents names, and declarant details (parent or elder relative where applicable).',
    customerFields: [...CORE_IDENTITY_FIELDS, 'townOfOrigin'],
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_BIRTH_CERT],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'person_full_name', 'Full Name of Subject Person', 'text', { placeholder: 'Full legal name of the person whose age is declared' }),
      makeField(sid, 2, 'declared_date_of_birth', 'Declared Date of Birth', 'date'),
      makeField(sid, 3, 'place_of_birth', 'Place of Birth (Hospital / Town / State)', 'text', { placeholder: 'e.g., General Hospital Lokoja, Kogi State' }),
      makeField(sid, 4, 'father_full_name', 'Father Full Name', 'text'),
      makeField(sid, 5, 'mother_full_name', 'Mother Full Name', 'text'),
      makeField(sid, 6, 'declarant_name', 'Declarant Full Name (if elder relative / parent)', 'text', { placeholder: 'Name of elder/parent swearing the declaration' }),
      makeField(sid, 7, 'reason_no_certificate', 'Reason Original Birth Certificate Is Unavailable', 'textarea', { placeholder: 'e.g., Birth occurred at home / original certificate misplaced' })
    ]
  },
  {
    numberOrder: 4,
    slug: 'affidavit-of-consent',
    title: 'Affidavit of Consent',
    categoryGroup: 'Family & Sponsorship',
    description: 'Formal sworn consent from parent, guardian, or stakeholder for travel, medical care, marriage, or academic release.',
    instructions: 'Clearly state who is giving consent, who receives the consent, and the specific activity or travel approved.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_POLICE_OR_EVIDENCE],
    requiresPassportPhoto: true,
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'consenting_party_role', 'Capacity of Consenting Person', 'select', { options: ['Biological Father', 'Biological Mother', 'Legal Guardian', 'Spouse', 'Property Owner', 'Authorized Representative'] }),
      makeField(sid, 2, 'beneficiary_name', 'Name of Person / Minor Consent Applies To', 'text'),
      makeField(sid, 3, 'consent_subject', 'Specific Matter / Purpose of Consent', 'text', { placeholder: 'e.g., International travel, passport issuance, school transfer' }),
      makeField(sid, 4, 'destination_or_institution', 'Receiving Authority / Destination Country', 'text', { placeholder: 'e.g., Nigerian Immigration Service / University Admissions' }),
      makeField(sid, 5, 'consent_details', 'Detailed Terms of Consent', 'textarea', { placeholder: 'State clear consent declaration and validity dates' })
    ]
  },
  {
    numberOrder: 5,
    slug: 'affidavit-of-change-of-signature',
    title: 'Affidavit of Change of Signature',
    categoryGroup: 'Name & Signature',
    description: 'Official affidavit notifying banks, employers, or agencies of a formal change from an old signature to a new signature.',
    instructions: 'Include clear reference to affected bank/institution accounts and attach a specimen signature image if required.',
    customerFields: [...CORE_IDENTITY_FIELDS, 'signature'],
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_POLICE_OR_EVIDENCE],
    requiresPassportPhoto: true,
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'old_signature_description', 'Description / Context of Old Signature', 'textarea', { placeholder: 'Describe where the old signature was used (bank, ID card, records)' }),
      makeField(sid, 2, 'new_signature_adoption_date', 'Effective Date of New Signature', 'date'),
      makeField(sid, 3, 'affected_institutions', 'Affected Banks / Institutions', 'text', { placeholder: 'e.g., First Bank, NIN Portal, University Registry' }),
      makeField(sid, 4, 'account_or_id_reference', 'Affected Account / File Reference Number', 'text', { isRequired: false, placeholder: 'Optional reference or last 4 digits' }),
      makeField(sid, 5, 'reason_for_signature_change', 'Reason for Changing Signature', 'textarea', { placeholder: 'e.g., Inconsistency over time / security update / name update' })
    ]
  },
  {
    numberOrder: 6,
    slug: 'affidavit-of-verification',
    title: 'Affidavit of Verification',
    categoryGroup: 'Loss & Verification',
    description: 'Sworn verification confirming the authenticity of personal details, submitted documents, or credentials.',
    instructions: 'List the exact documents or claims being verified and the receiving body requesting verification.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_SCHOOL_DOC, DOC_POLICE_OR_EVIDENCE],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'documents_or_facts_verified', 'Document(s) / Information Being Verified', 'textarea', { placeholder: 'List exact certificate numbers, credential titles, or facts' }),
      makeField(sid, 2, 'issuing_body', 'Original Issuing Authority', 'text', { placeholder: 'e.g., WAEC, NYSC, University, Employer' }),
      makeField(sid, 3, 'requesting_body', 'Requesting Organization', 'text'),
      makeField(sid, 4, 'verification_statement', 'Verification Statement', 'textarea', { placeholder: 'Confirm authenticity and origin of the document or record' })
    ]
  },
  {
    numberOrder: 7,
    slug: 'affidavit-of-surety-bail',
    title: 'Affidavit of Surety/Bail',
    categoryGroup: 'Property, Legal & Court',
    description: 'Surety declaration undertaken to stand as guarantor for bail or administrative release.',
    instructions: 'Provide full surety employment, residence, net worth/property details, and the name/charge details of the person bailed.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_POLICE_OR_EVIDENCE],
    requiresPassportPhoto: true,
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'accused_or_principal_name', 'Full Name of Accused / Principal Person', 'text'),
      makeField(sid, 2, 'court_or_station', 'Court / Police Station / Authority', 'text', { placeholder: 'e.g., Magistrate Court / Police Command' }),
      makeField(sid, 3, 'case_or_charge_number', 'Case / Charge Reference Number', 'text', { isRequired: false }),
      makeField(sid, 4, 'bail_amount_or_bond', 'Bail Bond Value / Financial Guarantee (NGN)', 'text', { placeholder: 'e.g., NGN 500,000' }),
      makeField(sid, 5, 'surety_means_description', 'Surety Means / Property / Employment Verification', 'textarea', { placeholder: 'Describe verifiable employment, landed property, or steady income' })
    ]
  },
  {
    numberOrder: 8,
    slug: 'affidavit-of-guardianship',
    title: 'Affidavit of Guardianship',
    categoryGroup: 'Family & Sponsorship',
    description: 'Sworn declaration establishing guardian responsibility over a minor or dependent student.',
    instructions: 'Provide guardian details, ward details, relationship, and circumstances necessitating guardianship.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_BIRTH_CERT],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'guardian_full_name', 'Guardian Full Name', 'text'),
      makeField(sid, 2, 'ward_full_name', 'Ward / Minor Full Name', 'text'),
      makeField(sid, 3, 'ward_date_of_birth', 'Ward Date of Birth', 'date'),
      makeField(sid, 4, 'relationship_to_ward', 'Relationship to Ward', 'select', { options: ['Uncle', 'Aunt', 'Elder Sibling', 'Grandparent', 'Family Friend', 'Legal Guardian', 'Other'] }),
      makeField(sid, 5, 'guardian_address', 'Guardian Current Residential Address', 'textarea'),
      makeField(sid, 6, 'reason_for_guardianship', 'Reason for Guardianship', 'textarea', { placeholder: 'State why guardianship was assumed and care responsibilities' })
    ]
  },
  {
    numberOrder: 9,
    slug: 'statutory-declaration-of-marriage',
    title: 'Statutory Declaration of Marriage',
    categoryGroup: 'Identity & Vital Records',
    description: 'Declaration confirming an existing customary, religious, or statutory marriage between spouses.',
    instructions: 'Provide spouse full names, marriage date, venue/type, and supporting marriage evidence if available.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_MARRIAGE_CERT],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'spouse_full_name', 'Spouse Full Name', 'text'),
      makeField(sid, 2, 'marriage_date', 'Date of Marriage', 'date'),
      makeField(sid, 3, 'marriage_type', 'Type of Marriage', 'select', { options: ['Statutory / Registry Marriage', 'Customary Marriage', 'Islamic Marriage', 'Church / Christian Marriage'] }),
      makeField(sid, 4, 'marriage_venue', 'Place / Venue of Marriage', 'text', { placeholder: 'City, State, and Registry/Community' }),
      makeField(sid, 5, 'maiden_name', 'Wife Maiden Name (if applicable)', 'text', { isRequired: false })
    ]
  },
  {
    numberOrder: 10,
    slug: 'affidavit-of-facts',
    title: 'Affidavit of Facts',
    categoryGroup: 'General & Facts',
    description: 'Structured sworn statement narrating factual events for administrative, legal, or institutional resolution.',
    instructions: 'State each key fact clearly and accurately with relevant dates and parties involved.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_POLICE_OR_EVIDENCE],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'subject_title', 'Subject / Matter of Facts', 'text', { placeholder: 'e.g., Discrepancy in bank verification / residence history' }),
      makeField(sid, 2, 'target_organization', 'Target Institution / Body', 'text'),
      makeField(sid, 3, 'key_facts_narration', 'Chronological Statement of Facts', 'textarea', { placeholder: 'State the full factual sequence clearly...' }),
      makeField(sid, 4, 'incident_date', 'Primary Date of Occurrence', 'date', { isRequired: false })
    ]
  },
  {
    numberOrder: 11,
    slug: 'affidavit-of-good-conduct',
    title: 'Affidavit of Good Conduct',
    categoryGroup: 'Academic & Conduct',
    description: 'Attestation confirming good moral character and absence of criminal conviction for employment, school, or civic roles.',
    instructions: 'Confirm your residential history, employer or institution requesting the affidavit, and declaration of clean record.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_SCHOOL_DOC],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'requesting_organization', 'Requesting Organization / School / Employer', 'text'),
      makeField(sid, 2, 'purpose', 'Purpose of Good Conduct Declaration', 'text', { placeholder: 'e.g., University Clearance / Employment / NYSC / Visa' }),
      makeField(sid, 3, 'years_at_current_address', 'Years Lived at Current Address', 'number', { placeholder: 'e.g., 4' }),
      makeField(sid, 4, 'character_declaration', 'Declaration of Clean Civic & Criminal Record', 'textarea', { placeholder: 'Confirm no prior conviction or pending disciplinary indictment' })
    ]
  },
  {
    numberOrder: 12,
    slug: 'affidavit-of-correction-name-dob',
    title: 'Affidavit of Correction of Name & Date of Birth',
    categoryGroup: 'Name & Signature',
    description: 'Combined affidavit reconciling and correcting both name spelling/order and date of birth discrepancies across documents.',
    instructions: 'Clearly state both the incorrect and correct versions of your name and date of birth, along with affected records.',
    customerFields: CORE_IDENTITY_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_BIRTH_CERT, DOC_SCHOOL_DOC],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'wrong_name_recorded', 'Wrong Name Recorded on Document(s)', 'text'),
      makeField(sid, 2, 'correct_full_name', 'Correct Full Name', 'text'),
      makeField(sid, 3, 'wrong_date_of_birth', 'Wrong Date of Birth Recorded', 'date'),
      makeField(sid, 4, 'correct_date_of_birth', 'Correct Date of Birth', 'date'),
      makeField(sid, 5, 'affected_documents', 'Affected Documents / Portals (NIN, BVN, WAEC, JAMB, Passport)', 'textarea'),
      makeField(sid, 6, 'reason_for_error', 'How the Discrepancy Occurred', 'textarea')
    ]
  },
  {
    numberOrder: 13,
    slug: 'affidavit-of-spinsterhood',
    title: 'Affidavit of Spinsterhood',
    categoryGroup: 'Identity & Vital Records',
    description: 'Sworn declaration by an unmarried female confirming she has never been legally married.',
    instructions: 'Confirm marital status history, intended marriage or administrative purpose, and upload valid identification.',
    customerFields: CORE_IDENTITY_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'father_name', 'Father Full Name', 'text'),
      makeField(sid, 2, 'intended_purpose', 'Purpose / Receiving Registry or Embassy', 'text', { placeholder: 'e.g., Marriage Registry / Visa / Official Documentation' }),
      makeField(sid, 3, 'spinsterhood_confirmation', 'Confirmation Statement', 'textarea', { placeholder: 'Confirm unmarried status under statutory and customary law' })
    ]
  },
  {
    numberOrder: 14,
    slug: 'affidavit-of-loss-phone-sim',
    title: 'Affidavit of Loss of Phone/SIM Pack',
    categoryGroup: 'Loss & Verification',
    description: 'Sworn loss declaration required by telecom operators or police for SIM retrieval, welcome-back, or phone IMEI reporting.',
    instructions: 'Provide exact mobile network, lost SIM phone number, phone brand/model, IMEI if known, and date/location of loss.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE],
    buildFields: (sid) => [
      makeField(sid, 1, 'phone_brand_model', 'Phone Brand & Model', 'text', { placeholder: 'e.g., Samsung Galaxy A54 / iPhone 13 (or N/A if SIM pack only)' }),
      makeField(sid, 2, 'imei_number', 'IMEI Number (if known)', 'text', { isRequired: false, placeholder: '15-digit IMEI if available' }),
      makeField(sid, 3, 'network_provider', 'Mobile Network Provider', 'select', { options: ['MTN', 'Airtel', 'Glo', '9mobile', 'Other'] }),
      makeField(sid, 4, 'lost_phone_number', 'Lost Phone Number', 'tel', { placeholder: 'e.g., 08031234567' }),
      makeField(sid, 5, 'sim_serial_number', 'SIM Pack / PUK Serial Number (if known)', 'text', { isRequired: false }),
      makeField(sid, 6, 'date_of_loss', 'Date of Loss', 'date'),
      makeField(sid, 7, 'location_and_circumstances', 'Place & Circumstances of Loss', 'textarea', { placeholder: 'Describe where and how the phone or SIM pack got missing' })
    ]
  },
  {
    numberOrder: 15,
    slug: 'affidavit-of-brekete-family-human-rights-radio',
    title: 'Affidavit of Brekete Family / Human Rights Radio',
    categoryGroup: 'Property, Legal & Court',
    description: 'Formal sworn statement supporting human rights complaints, mediation, or verification submissions before Human Rights Radio / Brekete Family.',
    instructions: 'This title and its fields are fully editable in Admin settings. Clearly state the complaint/verification summary and parties involved.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_POLICE_OR_EVIDENCE],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'complaint_or_case_title', 'Matter / Petition Title', 'text', { placeholder: 'Brief title of the complaint or intervention request' }),
      makeField(sid, 2, 'parties_involved', 'Other Party / Institution Involved', 'text'),
      makeField(sid, 3, 'incident_date', 'Date Incident Occurred', 'date', { isRequired: false }),
      makeField(sid, 4, 'statement_of_truth', 'Detailed Truthful Narration', 'textarea', { placeholder: 'Provide factual details and steps already taken' })
    ]
  },
  {
    numberOrder: 16,
    slug: 'affidavit-of-tender',
    title: 'Affidavit of Tender',
    categoryGroup: 'Property, Legal & Court',
    description: 'Corporate or contractor procurement declaration confirming non-bankruptcy, tax compliance, and bid authenticity for public/private tenders.',
    instructions: 'Enter tendering company name, RC/BN number, procuring entity, and tender bid reference.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE],
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'company_name', 'Company / Business Name', 'text'),
      makeField(sid, 2, 'cac_registration_number', 'CAC RC / BN Number', 'text'),
      makeField(sid, 3, 'declarant_position', 'Position in Company', 'text', { placeholder: 'e.g., Managing Director / Company Secretary' }),
      makeField(sid, 4, 'procuring_entity', 'Procuring Ministry / Agency / Organization', 'text'),
      makeField(sid, 5, 'tender_reference', 'Tender / Bid Reference & Lot Number', 'text'),
      makeField(sid, 6, 'compliance_statement', 'Procurement & Non-Disclosure Attestation', 'textarea', { placeholder: 'Confirm accuracy of bid documents and absence of conflict of interest' })
    ]
  },
  {
    numberOrder: 17,
    slug: 'affidavit-of-reconciliation-of-name',
    title: 'Affidavit of Reconciliation of Name',
    categoryGroup: 'Name & Signature',
    description: 'Sworn declaration confirming that two or more name variations across certificates, bank records, or IDs belong to the same individual.',
    instructions: 'List every name variation as it appears on each document and confirm your official uniform name.',
    customerFields: CORE_IDENTITY_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_SCHOOL_DOC],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'name_variant_one', 'First Name Variation (as written on Document A)', 'text'),
      makeField(sid, 2, 'document_a_title', 'Document A Title (e.g., BVN / NIN)', 'text'),
      makeField(sid, 3, 'name_variant_two', 'Second Name Variation (as written on Document B)', 'text'),
      makeField(sid, 4, 'document_b_title', 'Document B Title (e.g., WAEC / Certificate)', 'text'),
      makeField(sid, 5, 'confirmed_official_name', 'Confirmed Official Full Name', 'text'),
      makeField(sid, 6, 'reconciliation_reason', 'Explanation of Name Discrepancy', 'textarea')
    ]
  },
  {
    numberOrder: 18,
    slug: 'statutory-affidavit-of-next-of-kin',
    title: 'Statutory Affidavit of Next of Kin',
    categoryGroup: 'Family & Sponsorship',
    description: 'Formal statutory affidavit establishing next-of-kin status for pension, bank, probate, employment, or academic benefit claims.',
    instructions: 'Provide full particulars of the deceased or principal person, your relationship, and corroborating details.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_BIRTH_CERT, DOC_POLICE_OR_EVIDENCE],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'deceased_or_principal_name', 'Deceased / Principal Full Name', 'text'),
      makeField(sid, 2, 'relationship_to_deceased', 'Relationship to Deceased / Principal', 'select', { options: ['Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Other'] }),
      makeField(sid, 3, 'date_of_death', 'Date of Death (if deceased)', 'date', { isRequired: false }),
      makeField(sid, 4, 'institution_holding_record', 'Institution Requesting Next-of-Kin Affidavit (Bank / PFA / Employer)', 'text'),
      makeField(sid, 5, 'claim_details', 'Reason for Claim & Family Consent Summary', 'textarea', { placeholder: 'Describe purpose of claim and confirming family details' })
    ]
  },
  {
    numberOrder: 19,
    slug: 'affidavit-of-non-membership-of-cult',
    title: 'Affidavit of Non-Membership of Cult',
    categoryGroup: 'Academic & Conduct',
    description: 'Mandatory student or youth undertaking declaring non-affiliation with any secret cult or unlawful confraternity.',
    instructions: 'Required mainly for university, polytechnic, and college of education freshers/matriculation clearance.',
    customerFields: [...CORE_IDENTITY_FIELDS, 'townOfOrigin'],
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_SCHOOL_DOC],
    requiresPassportPhoto: true,
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'institution_name', 'Name of University / Polytechnic / College', 'text'),
      makeField(sid, 2, 'faculty_and_department', 'Faculty & Department', 'text'),
      makeField(sid, 3, 'registration_or_matric_no', 'JAMB Reg / Matriculation Number', 'text'),
      makeField(sid, 4, 'admission_session', 'Academic Session', 'text', { placeholder: 'e.g., 2025/2026' }),
      makeField(sid, 5, 'undertaking_statement', 'Non-Membership Undertaking Confirmation', 'textarea', { placeholder: 'Confirm abstinence from secret cults and commitment to institution rules' })
    ]
  },
  {
    numberOrder: 20,
    slug: 'affidavit-of-bachelorhood',
    title: 'Affidavit of Bachelorhood',
    categoryGroup: 'Identity & Vital Records',
    description: 'Sworn declaration by an unmarried male confirming he has never contracted any statutory or customary marriage.',
    instructions: 'Confirm your bachelor status, father name, and intended registry or administrative authority.',
    customerFields: CORE_IDENTITY_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'father_name', 'Father Full Name', 'text'),
      makeField(sid, 2, 'intended_purpose', 'Purpose / Receiving Registry or Embassy', 'text'),
      makeField(sid, 3, 'bachelorhood_confirmation', 'Confirmation Statement', 'textarea', { placeholder: 'Confirm unmarried status under statutory and customary law' })
    ]
  },
  {
    numberOrder: 21,
    slug: 'affidavit-to-obtain-death-certificate-npc',
    title: 'Affidavit to Obtain Death Certificate from National Population Commission',
    categoryGroup: 'Identity & Vital Records',
    description: 'Sworn affidavit supporting late registration or issuance of an official death certificate through the National Population Commission (NPC).',
    instructions: 'This title and its fields are editable in Admin settings. Provide accurate particulars of the deceased and circumstances of death.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE],
    buildFields: (sid) => [
      makeField(sid, 1, 'deceased_full_name', 'Deceased Full Name', 'text'),
      makeField(sid, 2, 'deceased_age_or_dob', 'Deceased Age or Date of Birth', 'text'),
      makeField(sid, 3, 'date_of_death', 'Date of Death', 'date'),
      makeField(sid, 4, 'place_and_cause_of_death', 'Place & Cause of Death', 'textarea', { placeholder: 'Hospital/home town and stated cause of death' }),
      makeField(sid, 5, 'applicant_relationship', 'Applicant Relationship to Deceased', 'text'),
      makeField(sid, 6, 'npc_registration_center', 'Target National Population Commission Office / LGA', 'text')
    ]
  },
  {
    numberOrder: 22,
    slug: 'affidavit-of-loss-of-document-items',
    title: 'Affidavit of Loss of Document/Items',
    categoryGroup: 'Loss & Verification',
    description: 'Sworn statement certifying the loss of academic certificates, ID cards, international passports, ATM cards, land titles, or valuables.',
    instructions: 'Describe each missing document or item accurately including serial/certificate numbers if known.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE, DOC_PREVIOUS_AFFIDAVIT],
    buildFields: (sid) => [
      makeField(sid, 1, 'lost_item_type', 'Type of Lost Document / Item', 'text', { placeholder: 'e.g., WAEC Certificate / Voter Card / Driver Licence / Land Title' }),
      makeField(sid, 2, 'document_serial_or_ref', 'Certificate / Document Serial Number (if known)', 'text', { isRequired: false }),
      makeField(sid, 3, 'issuing_authority', 'Original Issuing Authority', 'text', { placeholder: 'e.g., WAEC, INEC, FRSC, University' }),
      makeField(sid, 4, 'date_of_loss', 'Approximate Date of Loss', 'date'),
      makeField(sid, 5, 'place_and_circumstances', 'Location & Circumstances of Loss', 'textarea')
    ]
  },
  {
    numberOrder: 23,
    slug: 'affidavit-of-correction-of-date-of-birth',
    title: 'Affidavit of Correction of Date of Birth',
    categoryGroup: 'Identity & Vital Records',
    description: 'Official affidavit requesting correction of a mistakenly recorded date of birth on NIN, BVN, passport, WAEC/JAMB, or bank records.',
    instructions: 'State the exact wrong date recorded, the true date of birth, and every affected document/agency.',
    customerFields: CORE_IDENTITY_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_BIRTH_CERT, DOC_SCHOOL_DOC],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'wrong_date_of_birth', 'Wrong Date of Birth Recorded', 'date'),
      makeField(sid, 2, 'correct_date_of_birth', 'Correct Date of Birth', 'date'),
      makeField(sid, 3, 'affected_documents', 'Affected Document(s) / Portals (NIN, BVN, WAEC, Bank)', 'textarea'),
      makeField(sid, 4, 'reason_for_correction', 'Explanation of How Error Occurred', 'textarea')
    ]
  },
  {
    numberOrder: 24,
    slug: 'affidavit-of-legal-search',
    title: 'Affidavit of Legal Search',
    categoryGroup: 'Property, Legal & Court',
    description: 'Sworn declaration confirming completion or requirement of an official legal search at land registry, CAC, or court.',
    instructions: 'Specify the property title/company/court record searched and the registry office involved.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE],
    buildFields: (sid) => [
      makeField(sid, 1, 'registry_or_office', 'Registry / Authority Where Search Conducted', 'text', { placeholder: 'e.g., AGIS / State Land Registry / CAC' }),
      makeField(sid, 2, 'subject_property_or_entity', 'Property Plot / Company / Case Subject', 'text'),
      makeField(sid, 3, 'title_or_registration_number', 'File / C of O / RC Number', 'text'),
      makeField(sid, 4, 'search_findings_summary', 'Summary of Search Purpose / Findings', 'textarea')
    ]
  },
  {
    numberOrder: 25,
    slug: 'affidavit-of-withdrawal-of-case',
    title: 'Affidavit of Withdrawal of Case',
    categoryGroup: 'Property, Legal & Court',
    description: 'Formal sworn statement by a complainant or plaintiff confirming voluntary withdrawal or discontinuance of a pending case or petition.',
    instructions: 'State exact court/police division, suit or petition number, respondent name, and voluntary settlement confirmation.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE],
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'court_or_authority_name', 'Court / Police Division / Agency', 'text'),
      makeField(sid, 2, 'suit_or_case_number', 'Suit / Case / Petition Number', 'text'),
      makeField(sid, 3, 'other_party_name', 'Respondent / Defendant / Other Party Full Name', 'text'),
      makeField(sid, 4, 'withdrawal_reason', 'Reason for Voluntary Withdrawal (e.g., Amicable Settlement)', 'textarea')
    ]
  },
  {
    numberOrder: 26,
    slug: 'affidavit-of-relationship',
    title: 'Affidavit of Relationship',
    categoryGroup: 'Family & Sponsorship',
    description: 'Official affidavit establishing biological, marital, or guardian family relationship between two individuals for visa, school, or HR.',
    instructions: 'Provide full names of both individuals, exact familial link, and supporting common family details.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_BIRTH_CERT, DOC_MARRIAGE_CERT],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'related_person_full_name', 'Related Person Full Name', 'text'),
      makeField(sid, 2, 'exact_relationship', 'Exact Relationship Between Both Parties', 'select', { options: ['Biological Father / Child', 'Biological Mother / Child', 'Full Siblings', 'Half Siblings', 'Husband / Wife', 'Uncle / Aunt & Niece / Nephew', 'Other Family Member'] }),
      makeField(sid, 3, 'receiving_institution', 'Receiving Embassy / University / Organization', 'text'),
      makeField(sid, 4, 'relationship_details', 'Supporting Family Lineage / Shared Parent Details', 'textarea')
    ]
  },
  {
    numberOrder: 27,
    slug: 'affidavit-of-correction-of-name',
    title: 'Affidavit of Correction of Name',
    categoryGroup: 'Name & Signature',
    description: 'Affidavit correcting typographical spelling errors, misplaced initials, or wrong name arrangement on official records.',
    instructions: 'Distinct from Change of Name: use this when fixing an error or typo so records match your true existing name.',
    customerFields: CORE_IDENTITY_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_SCHOOL_DOC],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'incorrectly_spelled_name', 'Incorrectly Written / Spelled Name', 'text'),
      makeField(sid, 2, 'correct_full_name', 'Correct Legal Name', 'text'),
      makeField(sid, 3, 'affected_documents', 'Affected Document(s) / Portals', 'textarea', { placeholder: 'e.g., WAEC Certificate, Bank Account, NIN Slip' }),
      makeField(sid, 4, 'error_explanation', 'Explanation of Clerical / Spelling Error', 'textarea')
    ]
  },
  {
    numberOrder: 28,
    slug: 'affidavit-of-change-of-name',
    title: 'Affidavit of Change of Name',
    categoryGroup: 'Name & Signature',
    description: 'Formal statutory affidavit declaring adoption of a new name (due to marriage, personal choice, or deed poll).',
    instructions: 'Enter your complete former name, new name, reason for change, and effective date.',
    customerFields: [...CORE_IDENTITY_FIELDS, 'maritalStatus'],
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_MARRIAGE_CERT, DOC_PREVIOUS_AFFIDAVIT],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'old_full_name', 'Old Full Name', 'text'),
      makeField(sid, 2, 'new_full_name', 'New Full Name', 'text'),
      makeField(sid, 3, 'reason_for_change', 'Reason for Change of Name', 'select', { options: ['Marriage', 'Correction / Harmonization', 'Personal Preference / Family Alignment', 'Religious Conversion', 'Divorce / Reversion to Maiden Name'] }),
      makeField(sid, 4, 'effective_date_of_change', 'Effective Date of Change', 'date'),
      makeField(sid, 5, 'newspaper_publication_note', 'Additional Details / Publication Preference', 'textarea', { isRequired: false, placeholder: 'Specify any receiving institutions or publication notes' })
    ]
  },
  {
    numberOrder: 29,
    slug: 'affidavit-of-site-supervision',
    title: 'Affidavit of Site Supervision',
    categoryGroup: 'Property, Legal & Court',
    description: 'Technical or engineering supervision declaration required by urban planning/building control authorities.',
    instructions: 'Provide supervising engineer/architect registration number, project location, plot number, and planning authority.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE],
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'professional_body_reg', 'Professional Licence / COREN / ARCON Number', 'text'),
      makeField(sid, 2, 'site_location_address', 'Building / Project Site Address & Plot Number', 'textarea'),
      makeField(sid, 3, 'client_or_developer_name', 'Developer / Client Full Name', 'text'),
      makeField(sid, 4, 'planning_authority', 'Development Control / Planning Authority', 'text', { placeholder: 'e.g., FCDA Development Control / State Urban Planning Board' }),
      makeField(sid, 5, 'supervision_undertaking', 'Scope of Site Supervision Undertaking', 'textarea')
    ]
  },
  {
    numberOrder: 30,
    slug: 'affidavit-of-ownership-of-document',
    title: 'Affidavit of Ownership of Document',
    categoryGroup: 'Loss & Verification',
    description: 'Sworn declaration proving rightful ownership of a document, certificate, receipt, or title record.',
    instructions: 'Describe the document type, reference number, and how you legitimately acquired or hold the document.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE],
    buildFields: (sid) => [
      makeField(sid, 1, 'document_type', 'Document Type', 'text', { placeholder: 'e.g., Certificate of Occupancy / Vehicle Particulars / Academic Transcript' }),
      makeField(sid, 2, 'document_reference_number', 'Document Number / Reference', 'text'),
      makeField(sid, 3, 'date_issued_or_acquired', 'Date Acquired / Issued', 'date', { isRequired: false }),
      makeField(sid, 4, 'ownership_proof_description', 'How Ownership Was Acquired / Confirmation Statement', 'textarea')
    ]
  },
  {
    numberOrder: 31,
    slug: 'affidavit-of-authorization',
    title: 'Affidavit of Authorization',
    categoryGroup: 'Property, Legal & Court',
    description: 'Sworn authorization empowering a named representative or proxy to collect documents, sign filings, or act on your behalf.',
    instructions: 'Clearly state the full identity of the authorized representative and the exact scope/limits of authority granted.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_POLICE_OR_EVIDENCE],
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'authorized_person_name', 'Authorized Representative Full Name', 'text'),
      makeField(sid, 2, 'authorized_person_phone', 'Authorized Representative Phone Number', 'tel'),
      makeField(sid, 3, 'authorized_person_id', 'Representative ID Type & Number', 'text'),
      makeField(sid, 4, 'target_institution', 'Institution / Office Where Authority Applies', 'text'),
      makeField(sid, 5, 'scope_of_authorization', 'Exact Powers / Tasks Authorized', 'textarea', { placeholder: 'e.g., Collect original degree certificate / clear vehicle documents' })
    ]
  },
  {
    numberOrder: 32,
    slug: 'affidavit-of-confirmation-of-result',
    title: 'Affidavit of Confirmation of Result',
    categoryGroup: 'Academic & Conduct',
    description: 'Affidavit confirming authenticity of an academic statement of result, WAEC/NECO/JAMB slip, or degree notification.',
    instructions: 'Include exam body or institution, examination/matriculation number, year of graduation/exam, and grades/class obtained.',
    customerFields: CORE_IDENTITY_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_SCHOOL_DOC],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'exam_body_or_institution', 'Examining Body / Institution Name', 'text', { placeholder: 'e.g., WAEC, NECO, JAMB, Federal University Lokoja' }),
      makeField(sid, 2, 'exam_or_matric_number', 'Examination / Matriculation Number', 'text'),
      makeField(sid, 3, 'certificate_or_result_year', 'Year of Examination / Graduation', 'text', { placeholder: 'e.g., 2024' }),
      makeField(sid, 4, 'result_details', 'Course / Qualification & Grade Summary', 'textarea')
    ]
  },
  {
    numberOrder: 33,
    slug: 'affidavit-of-service',
    title: 'Affidavit of Service',
    categoryGroup: 'Property, Legal & Court',
    description: 'Proof of formal delivery/service of legal notices, court processes, demand letters, or official correspondence.',
    instructions: 'State exact recipient served, method of delivery (personal/substituted), date, time, and address of service.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE],
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'document_served', 'Title of Process / Notice Served', 'text'),
      makeField(sid, 2, 'recipient_served_name', 'Full Name of Recipient Served', 'text'),
      makeField(sid, 3, 'service_date', 'Date of Service', 'date'),
      makeField(sid, 4, 'service_address', 'Exact Address Where Service Was Effected', 'textarea'),
      makeField(sid, 5, 'manner_of_service', 'Mode of Service & Confirmation', 'select', { options: ['Personal Hand Delivery', 'Substituted Service (Adult at Premises)', 'Registered Courier / Dispatch', 'Court Bailiff Assisted'] })
    ]
  },
  {
    numberOrder: 34,
    slug: 'affidavit-of-transfer-change-of-ownership',
    title: 'Affidavit of Transfer/Change of Ownership',
    categoryGroup: 'Property, Legal & Court',
    description: 'Sworn declaration verifying lawful sale, gift, or transfer of ownership of a vehicle, phone line, business asset, or property.',
    instructions: 'Provide previous owner name, new owner name, asset serial/chassis/plot details, and date of transfer.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE],
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'previous_owner_name', 'Previous Owner (Transferor) Full Name', 'text'),
      makeField(sid, 2, 'new_owner_name', 'New Owner (Transferee) Full Name', 'text'),
      makeField(sid, 3, 'asset_description', 'Asset / Vehicle / Property Description', 'textarea', { placeholder: 'Include plate/chassis/engine number, SIM number, or plot details' }),
      makeField(sid, 4, 'transfer_date', 'Date of Transfer / Sale', 'date'),
      makeField(sid, 5, 'registering_agency', 'Agency Updating Ownership (FRSC / VIO / Telco / Registry)', 'text')
    ]
  },
  {
    numberOrder: 35,
    slug: 'affidavit-of-return',
    title: 'Affidavit of Return',
    categoryGroup: 'General & Facts',
    description: 'Sworn confirmation that an official item, advance, property, or travel requirement has been duly returned or concluded.',
    instructions: 'Detail the item or obligation returned, recipient authority, and date of return.',
    customerFields: COMPACT_APPLICANT_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_POLICE_OR_EVIDENCE],
    buildFields: (sid) => [
      makeField(sid, 1, 'returned_item_or_obligation', 'Item / Document / Obligation Returned', 'text'),
      makeField(sid, 2, 'recipient_person_or_office', 'Person or Institution Returned To', 'text'),
      makeField(sid, 3, 'return_date', 'Date of Return', 'date'),
      makeField(sid, 4, 'return_circumstances', 'Detailed Confirmation of Return', 'textarea')
    ]
  },
  {
    numberOrder: 36,
    slug: 'affidavit-of-single-mother',
    title: 'Affidavit of Single Mother',
    categoryGroup: 'Family & Sponsorship',
    description: 'Sworn declaration by a mother affirming sole parental responsibility and custody of her child or children.',
    instructions: 'Provide child full name(s), date(s) of birth, and purpose (travel, school registration, or custody documentation).',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_BIRTH_CERT],
    requiresPassportPhoto: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'children_names_and_ages', 'Child / Children Full Name(s) & Date(s) of Birth', 'textarea', { placeholder: 'List full name and date of birth of each child' }),
      makeField(sid, 2, 'custody_since_year', 'Sole Care / Custody Start Year', 'text', { placeholder: 'e.g., 2021' }),
      makeField(sid, 3, 'requesting_authority', 'Requesting Embassy / School / Agency', 'text'),
      makeField(sid, 4, 'custody_statement', 'Statement of Sole Parental Custody & Support', 'textarea')
    ]
  },
  {
    numberOrder: 37,
    slug: 'affidavit-of-renunciation-of-citizen',
    title: 'Affidavit of Renunciation of Citizen',
    categoryGroup: 'Identity & Vital Records',
    description: 'Sworn affidavit supporting formal renunciation of citizenship in compliance with immigration or dual-nationality laws.',
    instructions: 'Provide passport number, country whose citizenship is being renounced, destination country requiring renunciation, and confirmation of adult capacity.',
    customerFields: FULL_PERSONAL_FIELDS,
    docs: [DOC_STANDARD_ID, DOC_PASSPORT_PHOTO, DOC_BIRTH_CERT, DOC_POLICE_OR_EVIDENCE],
    requiresPassportPhoto: true,
    requiresSignature: true,
    buildFields: (sid) => [
      makeField(sid, 1, 'citizenship_renounced', 'Citizenship Being Renounced', 'text', { placeholder: 'e.g., Federal Republic of Nigeria' }),
      makeField(sid, 2, 'new_or_retained_citizenship', 'Acquired / Retained Foreign Citizenship', 'text'),
      makeField(sid, 3, 'passport_number_renounced', 'Current Passport Number Being Surrendered', 'text'),
      makeField(sid, 4, 'reason_and_voluntary_declaration', 'Voluntary Renunciation Statement & Immigration Authority', 'textarea')
    ]
  }
];

export const AFFIDAVIT_CATALOG_SEED: AffidavitServiceRecord[] = RAW_SEEDS.map((raw) => {
  const id = `aff-svc-${String(raw.numberOrder).padStart(2, '0')}`;
  const fields = raw.buildFields(id);
  return {
    id,
    numberOrder: raw.numberOrder,
    slug: raw.slug,
    title: raw.title,
    description: raw.description,
    instructions: raw.instructions,
    categoryGroup: raw.categoryGroup,
    requiredCustomerFields: raw.customerFields,
    requiredDocumentTypes: raw.docs,
    requiresPassportPhoto: Boolean(raw.requiresPassportPhoto),
    requiresSignature: Boolean(raw.requiresSignature),
    feeNgn: 5000,
    paymentRequired: true,
    isActive: true,
    updatedAt: new Date().toISOString(),
    fields
  };
});
