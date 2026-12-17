import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import type {
  AffidavitApplicationRecord,
  AffidavitDocumentRecord,
  AffidavitServiceRecord,
  DocumentTemplateRecord
} from '../src/types/affidavit.ts';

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

  for (const [k, mapped] of Object.entries(template.fieldMappings || {})) {
    if (!samples[k]) {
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
      if (!sourceKey) continue;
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
