import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import type {
  AffidavitApplicationRecord,
  AffidavitDocumentRecord,
  AffidavitServiceRecord,
  DocumentTemplateRecord
} from '../src/types/affidavit.ts';
import { renderNinInformationSummaryExactPdf } from './ninInfoSummaryTemplatePdf.ts';

function sanitizePdfText(input: unknown, preserveNewlines = true): string {
  if (input === null || input === undefined) return '';
  const raw = String(input);
  if (preserveNewlines) {
    return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n/g, '\n');
  }
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
}

function getOrdinalSuffix(day: number): string {
  if (day >= 11 && day <= 13) return 'th';
  switch (day % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}

export function formatSubmissionDateVariants(rawDateIso?: string | null): {
  longDate: string;
  shortDate: string;
  ordinalDate: string;
  isoUsed: string;
} {
  const parsed = rawDateIso ? new Date(rawDateIso) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;

  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ];

  const day = safeDate.getUTCDate();
  const monthIdx = safeDate.getUTCMonth();
  const year = safeDate.getUTCFullYear();
  const mm = String(monthIdx + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');

  return {
    longDate: `${day} ${months[monthIdx]} ${year}`,
    shortDate: `${year}-${mm}-${dd}`,
    ordinalDate: `${day}${getOrdinalSuffix(day)} day of ${months[monthIdx]}, ${year}`,
    isoUsed: safeDate.toISOString()
  };
}

function formatAnswerDisplayValue(val: string): string {
  const trimmed = String(val || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v)).join(', ');
      }
    } catch {
      // treat as regular string
    }
  }
  return trimmed;
}

function getLgaReferenceSamples(): Record<string, string> {
  return {
    full_name: 'APPLICANT FULL NAME',
    fullName: 'APPLICANT FULL NAME',
    residential_address: 'Applicant Residential Address, Town, State',
    residentialAddress: 'Applicant Residential Address, Town, State',
    community_of_origin: 'Sample Community',
    communityOfOrigin: 'Sample Community',
    town_of_origin: 'Sample Community',
    townOfOrigin: 'Sample Community',
    lga: '[LOCAL GOVERNMENT AREA]',
    lga_name: '[LOCAL GOVERNMENT AREA]',
    lgaName: '[LOCAL GOVERNMENT AREA]',
    council_name: '',
    councilName: '',
    state_of_origin: '[STATE]',
    state_name: '[STATE]',
    stateName: '[STATE]',
    issue_date: formatInlineOrdinalDate(new Date().toISOString()),
    issueDate: formatInlineOrdinalDate(new Date().toISOString()),
    authorised_officer_name: "AUTHORISED OFFICER'S NAME",
    authorisedOfficerName: "AUTHORISED OFFICER'S NAME",
    authorized_officer_name: "AUTHORISED OFFICER'S NAME",
    signing_title: 'Local Government Chairman / Secretary',
    signingTitle: 'Local Government Chairman / Secretary'
  };
}

function formatLgaDisplayName(raw?: string | null): string {
  const cleaned = sanitizePdfText(raw || '', false).trim();
  if (!cleaned) return 'Local Government Area';
  if (cleaned.startsWith('[') && cleaned.endsWith(']')) return cleaned;
  if (/local\s+government(\s+area|\s+council)?$/i.test(cleaned)) {
    return cleaned.replace(/local\s+government$/i, 'Local Government Area');
  }
  if (/\bl\.?g\.?a\.?$/i.test(cleaned)) {
    return cleaned.replace(/\bl\.?g\.?a\.?$/i, 'Local Government Area').replace(/\s+/g, ' ').trim();
  }
  return `${cleaned} Local Government Area`;
}

function formatStateDisplayName(raw?: string | null): string {
  const cleaned = sanitizePdfText(raw || '', false).trim();
  if (!cleaned) return 'State';
  if (cleaned.startsWith('[') && cleaned.endsWith(']')) return cleaned;
  if (/\bstate$/i.test(cleaned)) return cleaned;
  return `${cleaned} State`;
}

function formatCommunityDisplayName(raw?: string | null): string {
  const cleaned = sanitizePdfText(raw || '', false).trim().replace(/[,.;]+$/, '');
  if (!cleaned) return '—';
  if (cleaned.startsWith('[') && cleaned.endsWith(']')) return cleaned;
  if (/\bcommunity$/i.test(cleaned)) return cleaned;
  return `${cleaned} Community`;
}

export function formatInlineOrdinalDate(rawDate?: string | null): string {
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ];
  const raw = sanitizePdfText(rawDate || '', false).trim();
  if (raw && /^\d{1,2}(st|nd|rd|th)\s+[A-Za-z]+,?\s+\d{4}$/i.test(raw)) {
    return raw;
  }
  // Support pure YYYY-MM-DD cleanly without timezone shift
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [yStr, mStr, dStr] = raw.split('-');
    const year = Number(yStr);
    const monthIdx = Number(mStr) - 1;
    const day = Number(dStr);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${day}${getOrdinalSuffix(day)} ${months[monthIdx]}, ${year}`;
    }
  }
  const parsed = raw ? new Date(raw) : new Date();
  const safe = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const day = safe.getUTCDate();
  const monthIdx = safe.getUTCMonth();
  const year = safe.getUTCFullYear();
  return `${day}${getOrdinalSuffix(day)} ${months[monthIdx]}, ${year}`;
}

export function isLgaIdentificationExactTemplate(template: DocumentTemplateRecord): boolean {
  return (
    template.id === 'tpl-lga-letter-of-identification' ||
    template.fieldMappings?.__layout_preset === 'lga_identification_exact'
  );
}

export function isNinInformationSummaryTemplate(template: DocumentTemplateRecord): boolean {
  return (
    template.id === 'tpl-nin-information-summary' ||
    template.fieldMappings?.__layout_preset === 'nin_information_summary_exact'
  );
}

interface TextRun {
  text: string;
  bold?: boolean;
}

function drawWrappedTextRuns(
  doc: PDFKit.PDFDocument,
  runs: TextRun[],
  x: number,
  startY: number,
  maxWidth: number,
  fontSize: number,
  lineHeight: number,
  regularFont = 'Times-Roman',
  boldFont = 'Times-Bold',
  color = '#000000'
): number {
  interface WordPiece {
    text: string;
    bold: boolean;
    width: number;
  }
  const words: WordPiece[] = [];
  for (const run of runs) {
    const f = run.bold ? boldFont : regularFont;
    doc.font(f).fontSize(fontSize);
    const parts = run.text.split(/\s+/).filter(Boolean);
    for (const part of parts) {
      words.push({
        text: part,
        bold: Boolean(run.bold),
        width: doc.widthOfString(part)
      });
    }
  }

  doc.font(regularFont).fontSize(fontSize);
  const spaceW = doc.widthOfString(' ');

  const lines: WordPiece[][] = [];
  let current: WordPiece[] = [];
  let currentW = 0;

  for (const w of words) {
    const needed = current.length === 0 ? w.width : currentW + spaceW + w.width;
    if (needed > maxWidth && current.length > 0) {
      lines.push(current);
      current = [w];
      currentW = w.width;
    } else {
      current.push(w);
      currentW = needed;
    }
  }
  if (current.length > 0) lines.push(current);

  let y = startY;
  for (const line of lines) {
    let cursorX = x;
    for (let i = 0; i < line.length; i++) {
      const piece = line[i];
      doc
        .font(piece.bold ? boldFont : regularFont)
        .fontSize(fontSize)
        .fillColor(color)
        .text(piece.text, cursorX, y, { lineBreak: false });
      cursorX += piece.width;
      if (i < line.length - 1) {
        cursorX += spaceW;
      }
    }
    y += lineHeight;
  }

  return y;
}

function buildSamplePlaceholderMap(template: DocumentTemplateRecord): Record<string, string> {
  const dateVariants = formatSubmissionDateVariants(new Date().toISOString());
  const samples: Record<string, string> = {
    reference_number: 'DOC-2026-104829',
    service_title: template.documentTitle || template.name || 'Official Document Service',
    category_name: 'Affidavits & Attestations',
    submission_date: dateVariants.longDate,
    submission_date_short: dateVariants.shortDate,
    submission_date_ordinal: dateVariants.ordinalDate,
    full_name: 'Chukwuebuka Emmanuel Ezeh',
    fullName: 'Chukwuebuka Emmanuel Ezeh',
    first_name: 'Chukwuebuka',
    firstName: 'Chukwuebuka',
    middle_name: 'Emmanuel',
    middleName: 'Emmanuel',
    surname: 'Ezeh',
    date_of_birth: '1999-05-14',
    dateOfBirth: '1999-05-14',
    gender: 'Male',
    marital_status: 'Single',
    maritalStatus: 'Single',
    occupation: 'Undergraduate Student',
    phone_number: '08012345678',
    phoneNumber: '08012345678',
    email: 'applicant@example.com',
    residential_address: '14 University Road, Enugu',
    residentialAddress: '14 University Road, Enugu',
    nationality: 'Nigerian',
    state_of_origin: 'Enugu State',
    stateOfOrigin: 'Enugu State',
    lga: 'Nsukka',
    town_of_origin: 'Nsukka',
    townOfOrigin: 'Nsukka',
    id_type: 'NIN',
    idType: 'NIN',
    id_number: '12345678901',
    idNumber: '12345678901'
  };

  if (isLgaIdentificationExactTemplate(template)) {
    Object.assign(samples, getLgaReferenceSamples());
  }

  for (const [k, mapped] of Object.entries(template.fieldMappings || {})) {
    if (k.startsWith('__')) continue;
    if (!Object.prototype.hasOwnProperty.call(samples, k)) {
      samples[k] = samples[mapped] || `[Sample: ${mapped || k}]`;
    }
  }
  return samples;
}

export function buildApplicationPlaceholderMap(
  application: AffidavitApplicationRecord,
  service?: AffidavitServiceRecord | null,
  categoryName?: string | null,
  template?: DocumentTemplateRecord | null
): { map: Record<string, string>; submittedDateIsoUsed: string } {
  const rawDate = application.submittedAt || application.createdAt;
  const dateVariants = formatSubmissionDateVariants(rawDate);
  const snap = application.customerInfoSnapshot || {};

  const fullName =
    [snap.firstName, snap.middleName, snap.surname].filter(Boolean).join(' ').trim() ||
    application.userFullName ||
    'Applicant';

  const map: Record<string, string> = {
    reference_number: application.referenceNumber || '',
    service_title: application.affidavitTitleSnapshot || service?.title || '',
    category_name:
      categoryName || application.categoryNameSnapshot || service?.categoryGroup || 'Document Services',
    submission_date: dateVariants.longDate,
    submission_date_short: dateVariants.shortDate,
    submission_date_ordinal: dateVariants.ordinalDate,
    full_name: fullName,
    fullName,
    first_name: snap.firstName || '',
    firstName: snap.firstName || '',
    middle_name: snap.middleName || '',
    middleName: snap.middleName || '',
    surname: snap.surname || '',
    date_of_birth: snap.dateOfBirth || '',
    dateOfBirth: snap.dateOfBirth || '',
    gender: snap.gender || '',
    marital_status: snap.maritalStatus || '',
    maritalStatus: snap.maritalStatus || '',
    occupation: snap.occupation || '',
    phone_number: snap.phoneNumber || application.userPhone || '',
    phoneNumber: snap.phoneNumber || application.userPhone || '',
    email: snap.email || application.userEmail || '',
    residential_address: snap.residentialAddress || '',
    residentialAddress: snap.residentialAddress || '',
    nationality: snap.nationality || '',
    state_of_origin: snap.stateOfOrigin || '',
    stateOfOrigin: snap.stateOfOrigin || '',
    lga: snap.lga || '',
    town_of_origin: snap.townOfOrigin || '',
    townOfOrigin: snap.townOfOrigin || '',
    id_type: snap.idType || '',
    idType: snap.idType || '',
    id_number: snap.idNumber || '',
    idNumber: snap.idNumber || ''
  };

  for (const ans of application.answers || []) {
    const cleanVal = formatAnswerDisplayValue(ans.fieldValue);
    if (ans.fieldKey) {
      map[ans.fieldKey] = cleanVal;
      map[ans.fieldKey.toLowerCase()] = cleanVal;
    }
  }

  // Apply explicit template field mappings (templateVar -> sourceFieldKey)
  if (template?.fieldMappings) {
    for (const [placeholderKey, sourceKey] of Object.entries(template.fieldMappings)) {
      if (!sourceKey || placeholderKey.startsWith('__')) continue;
      const resolved = map[sourceKey] ?? map[sourceKey.toLowerCase()];
      if (resolved !== undefined && resolved !== '') {
        map[placeholderKey] = resolved;
        map[placeholderKey.toLowerCase()] = resolved;
      }
    }
  }

  return { map, submittedDateIsoUsed: dateVariants.isoUsed };
}

function resolveTemplateString(
  rawText: string,
  valuesMap: Record<string, string>,
  isPreviewSample: boolean
): string {
  const sanitized = sanitizePdfText(rawText, true);
  return sanitized.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, rawKey: string) => {
    const key = String(rawKey).trim();
    const val = valuesMap[key] ?? valuesMap[key.toLowerCase()];
    if (val !== undefined && val !== '') {
      return sanitizePdfText(val, true);
    }
    return isPreviewSample ? `[${key}]` : '—';
  });
}

function resolveImageDocAbsolutePath(
  doc: AffidavitDocumentRecord | undefined,
  uploadRootDir?: string
): string | null {
  if (!doc || !doc.storedRelativePath || !uploadRootDir) return null;
  if (doc.mimeType !== 'image/jpeg' && doc.mimeType !== 'image/png') return null;
  try {
    const rootResolved = path.resolve(uploadRootDir);
    const normalizedRel = path.normalize(doc.storedRelativePath).replace(/^(\.\.(\/|\\|$))+/, '');
    const target = path.resolve(rootResolved, normalizedRel);
    if (!target.startsWith(rootResolved + path.sep)) return null;
    if (!fs.existsSync(target)) return null;
    return target;
  } catch {
    return null;
  }
}

export interface GenerateDynamicPdfOptions {
  template: DocumentTemplateRecord;
  application?: AffidavitApplicationRecord | null;
  service?: AffidavitServiceRecord | null;
  categoryName?: string | null;
  uploadRootDir?: string;
  isPreviewSample?: boolean;
  /** Pass raw document records WITH storedRelativePath if image embedding is desired */
  rawDocumentsWithPaths?: AffidavitDocumentRecord[];
  /** Optional admin-confirmed officer name override at approval/preview time */
  authorisedOfficerNameOverride?: string | null;
  /** Optional admin-confirmed issue date override at approval/preview time */
  issueDateOverride?: string | null;
  /** Optional admin-confirmed council/LGA header override at approval/preview time */
  councilHeaderOverride?: string | null;
  /** Optional admin-confirmed signing designation override */
  signingTitleOverride?: string | null;
  /** Optional NIN Information Summary card field overrides & branding */
  ninTaxIdOverride?: string | null;
  ninNumberOverride?: string | null;
  backSectionNotesOverride?: string | null;
  passportPhotoBufferOverride?: Buffer | null;
  portalUrl?: string;
  supportEmail?: string;
  supportPhone?: string;
}

async function renderLgaIdentificationExactPdf(
  options: GenerateDynamicPdfOptions
): Promise<{ buffer: Buffer; submittedDateUsed: string }> {
  const {
    template,
    application,
    service,
    categoryName,
    isPreviewSample = false,
    authorisedOfficerNameOverride,
    issueDateOverride,
    councilHeaderOverride,
    signingTitleOverride
  } = options;

  const { map, submittedDateIsoUsed } = application
    ? buildApplicationPlaceholderMap(application, service, categoryName, template)
    : {
        map: buildSamplePlaceholderMap(template),
        submittedDateIsoUsed: new Date().toISOString()
      };

  const fullNameRaw = sanitizePdfText(
    map.full_name || map.fullName || (isPreviewSample ? 'APPLICANT FULL NAME' : 'APPLICANT'),
    false
  ).trim();
  const fullNameUpper = fullNameRaw.toUpperCase();

  const addressRaw = sanitizePdfText(
    map.residential_address ||
      map.residentialAddress ||
      (isPreviewSample ? 'Applicant Residential Address, Town, State' : '—'),
    false
  ).replace(/[,.;\s]+$/, '');

  const communityRaw =
    map.community_of_origin ||
    map.communityOfOrigin ||
    map.community ||
    map.town_of_origin ||
    map.townOfOrigin ||
    (isPreviewSample ? 'Community of Origin' : '');
  const communityDisplay = communityRaw ? formatCommunityDisplayName(communityRaw) : '—';

  const lgaRaw =
    map.lga_name ||
    map.lgaName ||
    map.lga ||
    (isPreviewSample ? '[LOCAL GOVERNMENT AREA]' : '');
  const lgaDisplay = lgaRaw ? formatLgaDisplayName(lgaRaw) : 'Local Government Area';

  const councilRaw = sanitizePdfText(
    (councilHeaderOverride && councilHeaderOverride.trim()) ||
      map.council_name ||
      map.councilName ||
      '',
    false
  ).trim();
  const headerPrimaryText = councilRaw ? councilRaw.toUpperCase() : lgaDisplay.toUpperCase();
  const footerCouncilText = councilRaw || lgaDisplay;
  const councilClauseText = councilRaw ? councilRaw : 'the Council';

  const stateRaw =
    map.state_name ||
    map.stateName ||
    map.state_of_origin ||
    map.stateOfOrigin ||
    map.state ||
    (isPreviewSample ? '[STATE]' : '');
  const stateDisplay = stateRaw ? formatStateDisplayName(stateRaw) : 'State';

  const rawDateCandidate =
    (issueDateOverride && issueDateOverride.trim()) ||
    map.issue_date ||
    map.issueDate ||
    submittedDateIsoUsed;
  const issueDateFormatted = formatInlineOrdinalDate(rawDateCandidate);

  const rawOfficer = sanitizePdfText(
    (authorisedOfficerNameOverride && authorisedOfficerNameOverride.trim()) ||
      map.authorised_officer_name ||
      map.authorisedOfficerName ||
      map.authorized_officer_name ||
      map.officer_name ||
      "AUTHORISED OFFICER'S NAME",
    false
  ).trim();
  const officerUpper = rawOfficer.toUpperCase();

  const signingTitle = sanitizePdfText(
    (signingTitleOverride && signingTitleOverride.trim()) ||
      map.signing_title ||
      map.signingTitle ||
      'Local Government Chairman / Secretary',
    false
  ).trim();

  const doc = new PDFDocument({
    size: 'A4',
    layout: 'portrait',
    margins: { top: 0, right: 0, bottom: 0, left: 0 },
    info: {
      Title: 'LETTER OF IDENTIFICATION',
      Author: footerCouncilText,
      Subject: `Letter of Identification - ${fullNameUpper}`
    }
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const donePromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  // Exact A4 portrait geometry measured from reference DOC-20261218-WA0157.pdf
  const PAGE_W = 595.28;
  const HEADER_BLUE = '#1B4363';
  const BLACK = '#000000';
  const RULE_LEFT = 70.5;
  const RULE_RIGHT = 524.78;
  const BODY_LEFT = 77;
  const BODY_WIDTH = PAGE_W - BODY_LEFT * 2; // 441.28 pt
  const BODY_SIZE = 10.8;
  const LINE_HEIGHT = 16.4;

  // 1. Header Line 1: Dynamic LGA / Council Name (Dark-blue, bold uppercase, centered)
  doc
    .font('Helvetica-Bold')
    .fontSize(headerPrimaryText.length > 44 ? 12.2 : headerPrimaryText.length > 36 ? 13.0 : 14.1)
    .fillColor(HEADER_BLUE)
    .text(headerPrimaryText, 0, 74, {
      width: PAGE_W,
      align: 'center',
      lineBreak: false
    });

  // 2. Header Line 2: Dynamic STATE, NIGERIA (Black, bold uppercase, centered)
  doc
    .font('Helvetica-Bold')
    .fontSize(10.5)
    .fillColor(BLACK)
    .text(`${stateDisplay.toUpperCase()}, NIGERIA`, 0, 92, {
      width: PAGE_W,
      align: 'center',
      lineBreak: false
    });

  // 3. Thin dark-blue horizontal line directly beneath government heading
  doc
    .moveTo(RULE_LEFT, 109.5)
    .lineTo(RULE_RIGHT, 109.5)
    .lineWidth(1.1)
    .strokeColor(HEADER_BLUE)
    .stroke();

  // 4. Title: LETTER OF IDENTIFICATION (Centered, Times-Bold, black)
  doc
    .font('Times-Bold')
    .fontSize(15.2)
    .fillColor(BLACK)
    .text('LETTER OF IDENTIFICATION', 0, 130.5, {
      width: PAGE_W,
      align: 'center',
      lineBreak: false
    });

  // 5. Salutation: TO WHOM IT MAY CONCERN (Left-aligned, Times-Bold)
  doc
    .font('Times-Bold')
    .fontSize(11.1)
    .fillColor(BLACK)
    .text('TO WHOM IT MAY CONCERN', BODY_LEFT, 170.5, {
      lineBreak: false
    });

  // 6. Paragraph 1 — exact wording with dynamic bold applicant/location runs
  let y = 207;
  y = drawWrappedTextRuns(
    doc,
    [
      { text: 'This is to certify that ' },
      { text: `${fullNameUpper},`, bold: true },
      { text: ' whose residential address is ' },
      { text: `${addressRaw},`, bold: true },
      { text: ' has been presented for identification as an indigene of ' },
      { text: `${communityDisplay},`, bold: true },
      { text: ' within ' },
      { text: `${lgaDisplay}, ${stateDisplay}, Nigeria.`, bold: true }
    ],
    BODY_LEFT,
    y,
    BODY_WIDTH,
    BODY_SIZE,
    LINE_HEIGHT,
    'Times-Roman',
    'Times-Bold',
    BLACK
  );

  // 7. Paragraph 2 — exact wording (dynamic council name if provided)
  y += 14.5;
  y = drawWrappedTextRuns(
    doc,
    [
      {
        text: `Following the appropriate verification of the applicant\u2019s personal details and community of origin by the relevant authorities, the applicant may be recognised as an indigene of the Local Government Area, subject to the records and confirmation maintained by ${councilClauseText}.`
      }
    ],
    BODY_LEFT,
    y,
    BODY_WIDTH,
    BODY_SIZE,
    LINE_HEIGHT,
    'Times-Roman',
    'Times-Bold',
    BLACK
  );

  // 8. Paragraph 3 — exact wording
  y += 14.5;
  y = drawWrappedTextRuns(
    doc,
    [
      {
        text: "This letter is intended to serve as a formal record of identification for presentation to the relevant institution, organisation, or authority requesting confirmation of the applicant\u2019s local government and community of origin."
      }
    ],
    BODY_LEFT,
    y,
    BODY_WIDTH,
    BODY_SIZE,
    LINE_HEIGHT,
    'Times-Roman',
    'Times-Bold',
    BLACK
  );

  // 9. Paragraph 4 — exact wording with dynamic LGA/Council name
  y += 14.5;
  y = drawWrappedTextRuns(
    doc,
    [
      {
        text: `It is issued at the applicant\u2019s request for official purposes and is subject to confirmation and authentication by the authorised officials of ${footerCouncilText}.`
      }
    ],
    BODY_LEFT,
    y,
    BODY_WIDTH,
    BODY_SIZE,
    LINE_HEIGHT,
    'Times-Roman',
    'Times-Bold',
    BLACK
  );

  // 10. Closing arrangement (exact spacing & sequence)
  y += 14.5;
  doc
    .font('Times-Roman')
    .fontSize(BODY_SIZE)
    .fillColor(BLACK)
    .text('Thank you.', BODY_LEFT, y, { lineBreak: false });

  y += 37;
  doc
    .font('Times-Roman')
    .fontSize(BODY_SIZE)
    .fillColor(BLACK)
    .text('Yours faithfully,', BODY_LEFT, y, { lineBreak: false });

  y += 23;
  doc
    .font('Times-Bold')
    .fontSize(BODY_SIZE)
    .fillColor(BLACK)
    .text(officerUpper, BODY_LEFT, y, { lineBreak: false });

  y += 15.8;
  doc
    .font('Times-Roman')
    .fontSize(BODY_SIZE)
    .fillColor(BLACK)
    .text(`For: ${signingTitle}`, BODY_LEFT, y, { lineBreak: false });

  y += 14.8;
  doc
    .font('Times-Roman')
    .fontSize(BODY_SIZE)
    .fillColor(BLACK)
    .text(footerCouncilText, BODY_LEFT, y, { lineBreak: false });

  // 11. Bottom Row: Date (bottom left) & Signature line (bottom right)
  const bottomRowY = y + 26.5;
  const dateLabel = 'Date:';
  doc.font('Helvetica-Bold').fontSize(9.6).fillColor(BLACK);
  const dateLabelW = doc.widthOfString(dateLabel);
  doc.text(dateLabel, BODY_LEFT, bottomRowY, { lineBreak: false });
  doc
    .font('Times-Roman')
    .fontSize(BODY_SIZE)
    .fillColor(BLACK)
    .text(` ${issueDateFormatted}`, BODY_LEFT + dateLabelW, bottomRowY - 0.5, { lineBreak: false });

  // Signature line on the right (matches exact position x=337..474 in reference)
  const sigLineLeft = 337;
  const sigLineRight = 474;
  const sigLineY = bottomRowY - 2;
  doc
    .moveTo(sigLineLeft, sigLineY)
    .lineTo(sigLineRight, sigLineY)
    .lineWidth(1.0)
    .strokeColor(BLACK)
    .stroke();

  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(BLACK)
    .text('Signature', sigLineLeft, bottomRowY + 1.5, {
      width: sigLineRight - sigLineLeft,
      align: 'center',
      lineBreak: false
    });

  doc.end();
  const buffer = await donePromise;
  return { buffer, submittedDateUsed: submittedDateIsoUsed };
}

export async function generateDynamicPdfBuffer(
  options: GenerateDynamicPdfOptions
): Promise<{ buffer: Buffer; submittedDateUsed: string }> {
  const {
    template,
    application,
    service,
    categoryName,
    uploadRootDir,
    isPreviewSample = false,
    rawDocumentsWithPaths = []
  } = options;

  if (isLgaIdentificationExactTemplate(template)) {
    return await renderLgaIdentificationExactPdf(options);
  }

  if (isNinInformationSummaryTemplate(template)) {
    return await renderNinInformationSummaryExactPdf({
      template,
      application,
      service,
      uploadRootDir,
      isPreviewSample,
      rawDocumentsWithPaths,
      ninTaxIdOverride: options.ninTaxIdOverride,
      ninNumberOverride: options.ninNumberOverride,
      issueDateOverride: options.issueDateOverride,
      backSectionNotesOverride: options.backSectionNotesOverride,
      passportPhotoBufferOverride: options.passportPhotoBufferOverride,
      portalUrl: options.portalUrl,
      supportEmail: options.supportEmail,
      supportPhone: options.supportPhone
    });
  }

  const { map, submittedDateIsoUsed } = application
    ? buildApplicationPlaceholderMap(application, service, categoryName, template)
    : {
        map: buildSamplePlaceholderMap(template),
        submittedDateIsoUsed: new Date().toISOString()
      };

  const baseFont = template.fontFamily === 'Helvetica' ? 'Helvetica' : 'Times-Roman';
  const boldFont = template.fontFamily === 'Helvetica' ? 'Helvetica-Bold' : 'Times-Bold';

  const mTop = Math.max(24, Math.min(120, Number(template.marginTop || 56)));
  const mRight = Math.max(24, Math.min(120, Number(template.marginRight || 56)));
  const mBottom = Math.max(24, Math.min(120, Number(template.marginBottom || 56)));
  const mLeft = Math.max(24, Math.min(120, Number(template.marginLeft || 56)));
  const bodySize = Math.max(8, Math.min(18, Number(template.bodyFontSize || 11)));
  const titleSize = Math.max(10, Math.min(28, Number(template.titleFontSize || 15)));
  const lineGap = Math.max(0, Math.min(16, Number(template.lineGap ?? 4)));

  const doc = new PDFDocument({
    size: 'A4',
    layout: 'portrait',
    margins: { top: mTop, right: mRight, bottom: mBottom, left: mLeft },
    info: {
      Title: sanitizePdfText(template.documentTitle || template.name, false),
      Author: 'MenMex Digital Solution Team',
      Subject: sanitizePdfText(map.reference_number || template.name, false)
    }
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const donePromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - mLeft - mRight;
  const BLACK = '#111827';
  const MUTED = '#4B5563';
  const RULE = '#9CA3AF';

  // Optional header banner
  const banner = resolveTemplateString(template.headerBannerText || '', map, isPreviewSample).trim();
  const subHeader = resolveTemplateString(template.subHeaderText || '', map, isPreviewSample).trim();

  if (banner) {
    doc.font(boldFont).fontSize(13).fillColor(BLACK).text(banner, mLeft, doc.y, {
      width: contentWidth,
      align: 'center'
    });
  }
  if (subHeader) {
    doc.moveDown(0.2);
    doc.font(baseFont).fontSize(9.5).fillColor(MUTED).text(subHeader, mLeft, doc.y, {
      width: contentWidth,
      align: 'center'
    });
  }
  if (banner || subHeader) {
    doc.moveDown(0.4);
    doc.moveTo(mLeft, doc.y).lineTo(mLeft + contentWidth, doc.y).lineWidth(0.8).strokeColor(RULE).stroke();
    doc.moveDown(0.6);
  }

  // Optional Reference & Submission Date header row
  const showRef = template.showReferenceHeader !== false;
  const showDate = template.showSubmissionDate !== false;
  if (showRef || showDate) {
    const rowY = doc.y;
    doc.font(baseFont).fontSize(9.5).fillColor(MUTED);
    if (showRef) {
      doc.text(`Ref: ${map.reference_number || '—'}`, mLeft, rowY, {
        width: contentWidth * 0.55,
        align: 'left'
      });
    }
    if (showDate) {
      doc.text(`Date: ${map.submission_date}`, mLeft, rowY, {
        width: contentWidth,
        align: 'right'
      });
    }
    doc.y = rowY + 18;
  }

  // Optional Passport Photo (top-right corner below ref bar)
  const passportDoc = rawDocumentsWithPaths.find(
    (d) => d.documentCategory === 'passport_photo' || d.id === application?.customerInfoSnapshot?.passportPhotoDocId
  );
  const passportImgPath = resolveImageDocAbsolutePath(passportDoc, uploadRootDir);
  if (passportImgPath) {
    try {
      const photoSize = 68;
      doc.image(passportImgPath, pageWidth - mRight - photoSize, doc.y, {
        fit: [photoSize, photoSize],
        align: 'right'
      });
      doc.y += photoSize + 6;
    } catch {
      // Ignore unreadable image without aborting PDF generation
    }
  }

  // Optional Recipient Address / Header Block
  const recipient = resolveTemplateString(template.recipientBlock || '', map, isPreviewSample).trim();
  if (recipient) {
    doc.font(baseFont).fontSize(bodySize).fillColor(BLACK).text(recipient, mLeft, doc.y, {
      width: contentWidth,
      align: 'left',
      lineGap: Math.max(2, lineGap - 1)
    });
    doc.moveDown(0.8);
  }

  // Document Title
  const titleText = resolveTemplateString(template.documentTitle || template.name, map, isPreviewSample).trim();
  if (titleText) {
    doc.moveDown(0.3);
    doc.font(boldFont).fontSize(titleSize).fillColor(BLACK).text(titleText, mLeft, doc.y, {
      width: contentWidth,
      align: 'center'
    });
    doc.moveDown(0.8);
  }

  // Body Blocks
  const blocks = Array.isArray(template.bodyBlocks) ? template.bodyBlocks : [];
  for (const blk of blocks) {
    const resolvedParagraph = resolveTemplateString(blk.text || '', map, isPreviewSample);
    if (!resolvedParagraph.trim()) continue;
    const blockFont = blk.bold ? boldFont : baseFont;
    const blockSize = Math.max(8, Math.min(20, Number(blk.fontSize || bodySize)));
    const blockAlign = blk.align || 'justify';
    doc.font(blockFont).fontSize(blockSize).fillColor(BLACK).text(resolvedParagraph, mLeft, doc.y, {
      width: contentWidth,
      align: blockAlign,
      lineGap
    });
    const gapAfter = Number(blk.marginBottom ?? 10);
    doc.y += Math.max(4, gapAfter);
  }

  // Signature block / image at bottom
  const sigDoc = rawDocumentsWithPaths.find(
    (d) =>
      d.documentCategory === 'signature' ||
      d.documentCategory === 'signature_upload' ||
      d.id === application?.customerInfoSnapshot?.signatureDocId
  );
  const sigImgPath = resolveImageDocAbsolutePath(sigDoc, uploadRootDir);
  const footerText = resolveTemplateString(template.footerSignatureText || '', map, isPreviewSample).trim();

  if (sigImgPath || footerText) {
    doc.moveDown(1.1);
    if (sigImgPath) {
      try {
        doc.image(sigImgPath, mLeft, doc.y, { fit: [130, 46] });
        doc.y += 50;
      } catch {
        // Ignore unreadable signature image
      }
    }
    if (footerText) {
      doc.moveTo(mLeft, doc.y).lineTo(mLeft + 185, doc.y).lineWidth(0.7).strokeColor(BLACK).stroke();
      doc.moveDown(0.3);
      doc.font(baseFont).fontSize(Math.max(9, bodySize - 0.5)).fillColor(BLACK).text(footerText, mLeft, doc.y, {
        width: contentWidth,
        align: 'left',
        lineGap: 2
      });
    }
  }

  if (isPreviewSample) {
    doc.moveDown(1.5);
    doc
      .font(baseFont)
      .fontSize(8.5)
      .fillColor(MUTED)
      .text('SAMPLE TEMPLATE PREVIEW — Populated fields show example data and customer submission date format.', mLeft, doc.y, {
        width: contentWidth,
        align: 'center'
      });
  }

  doc.end();
  const buffer = await donePromise;
  return { buffer, submittedDateUsed: submittedDateIsoUsed };
}
