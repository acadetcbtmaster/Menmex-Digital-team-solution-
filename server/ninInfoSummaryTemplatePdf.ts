import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import type {
  AffidavitApplicationRecord,
  AffidavitDocumentRecord,
  AffidavitServiceRecord,
  DocumentTemplateRecord
} from '../src/types/affidavit.ts';

function cleanPdfStr(input: unknown, fallback = ''): string {
  if (input === null || input === undefined) return fallback;
  const normalized = String(input)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return normalized || fallback;
}

function formatConfiguredIssueDate(raw?: string | null): string {
  const s = cleanPdfStr(raw, '');
  if (!s) return 'Pending Admin Date';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(d).padStart(2, '0')} ${months[m - 1]} ${y}`;
    }
  }
  const dt = new Date(s);
  if (Number.isNaN(dt.getTime())) return s;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Lagos'
  });
}

function drawAdaptiveCellText(
  doc: PDFKit.PDFDocument,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { font?: string; sizes?: number[]; align?: 'left' | 'center' | 'right'; padX?: number; color?: string } = {}
): void {
  const font = opts.font || 'Helvetica';
  const sizes = opts.sizes && opts.sizes.length > 0 ? opts.sizes : [7.4, 6.7, 6.0, 5.4];
  const align = opts.align || 'left';
  const padX = opts.padX ?? 4.5;
  const color = opts.color || '#111111';
  const innerW = Math.max(8, w - padX * 2);
  const maxH = Math.max(6, h - 3);

  let chosenSize = sizes[sizes.length - 1];
  let measuredH = maxH;

  doc.font(font);
  for (const candidate of sizes) {
    doc.fontSize(candidate);
    const hVal = doc.heightOfString(text, { width: innerW, align, lineGap: 0.5 });
    const singleTokenTooWide =
      !text.includes(' ') && doc.widthOfString(text) > innerW - 1;
    if (hVal <= maxH && !singleTokenTooWide) {
      chosenSize = candidate;
      measuredH = hVal;
      break;
    }
    measuredH = hVal;
  }

  const drawY = Math.max(y + 1.5, y + (h - Math.min(measuredH, maxH)) / 2);
  doc.save();
  doc.rect(x + 1, y + 1, Math.max(2, w - 2), Math.max(2, h - 2)).clip();
  doc.font(font).fontSize(chosenSize).fillColor(color);
  doc.text(text, x + padX, drawY, {
    width: innerW,
    height: maxH,
    align,
    lineGap: 0.5,
    ellipsis: true
  });
  doc.restore();
}

function drawNeutralHeaderEmblem(doc: PDFKit.PDFDocument, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  doc.save().lineWidth(0.8).strokeColor('#1F2937').fillColor('#1F2937');
  doc.roundedRect(cx - 12, cy - 9, 24, 18, 2).stroke();
  doc.circle(cx - 5.5, cy - 1.5, 2.8).stroke();
  doc.moveTo(cx - 9, cy + 4.5).lineTo(cx - 2, cy + 4.5).stroke();
  doc.moveTo(cx + 1.5, cy - 3.5).lineTo(cx + 8.5, cy - 3.5).stroke();
  doc.moveTo(cx + 1.5, cy).lineTo(cx + 8.5, cy).stroke();
  doc.moveTo(cx + 1.5, cy + 3.5).lineTo(cx + 6.5, cy + 3.5).stroke();
  doc.restore();
}

function drawVectorContactIcon(
  doc: PDFKit.PDFDocument,
  kind: 'record' | 'preview' | 'verify' | 'card',
  cx: number,
  cy: number
): void {
  doc.save().lineWidth(0.75).strokeColor('#111111').fillColor('#111111');
  if (kind === 'record') {
    doc.rect(cx - 5.5, cy - 3.5, 11, 7).stroke();
    doc.moveTo(cx - 5.5, cy - 3.5).lineTo(cx, cy + 0.8).lineTo(cx + 5.5, cy - 3.5).stroke();
  } else if (kind === 'preview') {
    doc.circle(cx, cy, 4.4).stroke();
    doc.moveTo(cx - 4.4, cy).lineTo(cx + 4.4, cy).stroke();
    doc.moveTo(cx, cy - 4.4).lineTo(cx, cy + 4.4).stroke();
    doc.ellipse(cx, cy, 2.1, 4.4).stroke();
  } else if (kind === 'verify') {
    doc.circle(cx, cy, 4.4).stroke();
    doc.moveTo(cx - 2.1, cy + 0.1).lineTo(cx - 0.5, cy + 1.8).lineTo(cx + 2.4, cy - 1.6).stroke();
  } else {
    doc.rect(cx - 5.5, cy - 3.8, 11, 7.6).stroke();
    doc.circle(cx - 2.1, cy, 1.3).stroke();
    doc.moveTo(cx + 0.8, cy - 1.2).lineTo(cx + 3.8, cy - 1.2).stroke();
    doc.moveTo(cx + 0.8, cy + 1.2).lineTo(cx + 3.8, cy + 1.2).stroke();
  }
  doc.restore();
}

function drawLowerSectionFixedMark(doc: PDFKit.PDFDocument, cx: number, cy: number): void {
  doc.save();
  doc.lineWidth(0.9).strokeColor('#D1D5DB');
  doc.circle(cx, cy, 31).stroke();
  doc.lineWidth(0.5).circle(cx, cy, 26).stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(5.6)
    .fillColor('#CBD5E1')
    .text('UNOFFICIAL', cx - 24, cy - 5.5, { width: 48, align: 'center', lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(5.0)
    .fillColor('#CBD5E1')
    .text('PREVIEW', cx - 24, cy + 2.5, { width: 48, align: 'center', lineBreak: false });
  doc.restore();
}

export interface RenderNinInfoSummaryCardParams {
  template: DocumentTemplateRecord;
  application?: AffidavitApplicationRecord | null;
  service?: AffidavitServiceRecord | null;
  uploadRootDir?: string;
  isPreviewSample?: boolean;
  rawDocumentsWithPaths?: AffidavitDocumentRecord[];
  issueDateOverride?: string | null;
  passportPhotoBufferOverride?: Buffer | null;
}

function resolvePassportPhotoBytes(
  application: AffidavitApplicationRecord | null | undefined,
  rawDocumentsWithPaths: AffidavitDocumentRecord[] | undefined,
  uploadRootDir: string | undefined,
  passportPhotoBufferOverride?: Buffer | null
): Buffer | null {
  if (passportPhotoBufferOverride && passportPhotoBufferOverride.length > 0) {
    return passportPhotoBufferOverride;
  }
  if (!application || !uploadRootDir) return null;
  const targetDocId = application.customerInfoSnapshot?.passportPhotoDocId
    ? String(application.customerInfoSnapshot.passportPhotoDocId)
    : rawDocumentsWithPaths?.find((d) => d.documentCategory === 'passport_photo')?.id ||
      application.documents?.find((d) => d.documentCategory === 'passport_photo')?.id ||
      null;
  if (!targetDocId) return null;
  const doc = rawDocumentsWithPaths?.find((d) => d.id === targetDocId);
  if (!doc?.storedRelativePath) return null;
  try {
    const rootResolved = path.resolve(uploadRootDir);
    const full = path.resolve(rootResolved, doc.storedRelativePath);
    if (!full.startsWith(rootResolved + path.sep)) return null;
    if (fs.existsSync(full)) return fs.readFileSync(full);
  } catch {
    return null;
  }
  return null;
}

export async function renderNinInformationSummaryExactPdf(
  params: RenderNinInfoSummaryCardParams
): Promise<{ buffer: Buffer; submittedDateUsed: string }> {
  const {
    template,
    application,
    service,
    uploadRootDir,
    isPreviewSample = false,
    rawDocumentsWithPaths = [],
    issueDateOverride,
    passportPhotoBufferOverride
  } = params;

  const snap = application?.customerInfoSnapshot || {};
  const ansMap = new Map<string, string>();
  for (const a of application?.answers || []) {
    if (a.fieldKey) ansMap.set(a.fieldKey, cleanPdfStr(a.fieldValue));
  }

  const submittedIso = application?.submittedAt || application?.createdAt || new Date().toISOString();

  const refNumber = application
    ? cleanPdfStr(application.referenceNumber, 'DOC-2026-000001')
    : 'DOC-2026-PREVIEW';

  const ninVal =
    cleanPdfStr(ansMap.get('nin_number')) ||
    cleanPdfStr(snap.idNumber) ||
    (isPreviewSample ? '84734573152' : 'Not Provided');

  // STRICTLY admin-configured Issue Date from backend (never customer-submitted)
  const adminConfiguredDateRaw =
    cleanPdfStr(issueDateOverride) ||
    cleanPdfStr(service?.configuredIssueDate) ||
    cleanPdfStr(template.fieldMappings?.configuredIssueDate) ||
    (isPreviewSample ? new Date().toISOString().slice(0, 10) : '');

  const issueDateStr = adminConfiguredDateRaw
    ? formatConfiguredIssueDate(adminConfiguredDateRaw)
    : 'Not Configured';

  const surname = cleanPdfStr(
    snap.surname,
    isPreviewSample ? 'MOHAMMED' : 'N/A'
  ).toUpperCase();
  const firstName = cleanPdfStr(
    snap.firstName,
    isPreviewSample ? 'ZAINAB' : 'N/A'
  ).toUpperCase();
  const middleName = cleanPdfStr(
    snap.middleName,
    isPreviewSample ? 'LARUBA' : '-'
  ).toUpperCase();

  const rawGender = cleanPdfStr(snap.gender, isPreviewSample ? 'Female' : '-');
  const genderDisplay =
    /^female$/i.test(rawGender)
      ? 'F'
      : /^male$/i.test(rawGender)
      ? 'M'
      : rawGender.toUpperCase();

  const addressLine = cleanPdfStr(
    snap.residentialAddress,
    isPreviewSample ? 'NO 21 LABOUR ROAD ADANKOLO' : 'Not Provided'
  ).toUpperCase();
  const lgaText = cleanPdfStr(snap.lga, isPreviewSample ? 'LOKOJA' : '').toUpperCase();
  const stateText = cleanPdfStr(snap.stateOfOrigin, isPreviewSample ? 'KOGI STATE' : '').toUpperCase();

  const passportPhotoBuffer = resolvePassportPhotoBytes(
    application,
    rawDocumentsWithPaths,
    uploadRootDir,
    passportPhotoBufferOverride
  );

  // STRICT A4 PORTRAIT PRINTABLE PAGE (595.28 x 841.89 pt), ZERO MenMex branding
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'portrait',
    margin: 0,
    info: {
      Title: `NIN INFORMATION SUMMARY - ${refNumber}`,
      Author: 'Automated Customer Information Preview',
      Subject: 'Unofficial Customer Information Preview'
    }
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const donePromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const pageW = doc.page.width; // 595.28
  const pageH = doc.page.height; // 841.89
  doc.rect(0, 0, pageW, pageH).fill('#FFFFFF');

  const marginX = 38;
  const cardW = pageW - marginX * 2; // 519.28

  // ==================== SECTION A: TOP INFORMATION PANEL ====================
  const frontY = 92;
  const headerH = 44;
  const tableH = 96;
  const noteH = 26;
  const contactH = 26;
  const frontH = headerH + tableH + noteH + contactH; // 192

  doc.lineWidth(0.95).rect(marginX, frontY, cardW, frontH).fillAndStroke('#FFFFFF', '#111111');

  // Subtle neutral geometric emblem on top-left (NO Coat of Arms, NO NIMC seal, NO MenMex)
  drawNeutralHeaderEmblem(doc, marginX + 10, frontY + 8, 34, 28);

  // Subtle monochrome outline status badge on top-right (NO MenMex, NO NIMC logo)
  const rightTagW = 74;
  const rightTagX = marginX + cardW - rightTagW - 9;
  doc.lineWidth(0.7).rect(rightTagX, frontY + 9, rightTagW, 26).stroke('#111111');
  doc
    .font('Helvetica-Bold')
    .fontSize(6.6)
    .fillColor('#111111')
    .text('UNOFFICIAL', rightTagX + 4, frontY + 14.5, { width: rightTagW - 8, align: 'center', lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(5.8)
    .fillColor('#374151')
    .text('PREVIEW COPY', rightTagX + 4, frontY + 24, { width: rightTagW - 8, align: 'center', lineBreak: false });

  // Top Heading centered cleanly between left emblem & right badge
  const headCenterX = marginX + 52;
  const headCenterW = cardW - 52 - rightTagW - 18;
  doc
    .font('Helvetica-Bold')
    .fontSize(11.8)
    .fillColor('#111111')
    .text('NIN INFORMATION SUMMARY', headCenterX, frontY + 6.5, {
      width: headCenterW,
      align: 'center',
      lineBreak: false
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(9.2)
    .fillColor('#111111')
    .text('Unofficial Customer Information Preview', headCenterX, frontY + 20.5, {
      width: headCenterW,
      align: 'center',
      lineBreak: false
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(7.6)
    .fillColor('#222222')
    .text('Applicant Identity Summary Card', headCenterX, frontY + 32, {
      width: headCenterW,
      align: 'center',
      lineBreak: false
    });

  // Divider below header
  const tableY = frontY + headerH;
  doc.lineWidth(0.75).moveTo(marginX, tableY).lineTo(marginX + cardW, tableY).stroke('#111111');

  // Middle 4-column Table Geometry matching reference proportions on A4 Portrait
  const col1W = 136;
  const col2W = 152;
  const col3W = 147;
  const col4W = cardW - col1W - col2W - col3W; // 84.28

  const col1X = marginX;
  const col2X = col1X + col1W;
  const col3X = col2X + col2W;
  const col4X = col3X + col3W;

  doc.lineWidth(0.7);
  doc.moveTo(col2X, tableY).lineTo(col2X, tableY + tableH).stroke('#111111');
  doc.moveTo(col3X, tableY).lineTo(col3X, tableY + tableH).stroke('#111111');
  doc.moveTo(col4X, tableY).lineTo(col4X, tableY + tableH).stroke('#111111');

  // Column 1 (3 rows: Tracking ID, NIN, Issue Date)
  const col1Split = 52;
  const col1RowH = tableH / 3; // 32
  doc.moveTo(col1X + col1Split, tableY).lineTo(col1X + col1Split, tableY + tableH).stroke('#111111');
  const col1Rows: [string, string][] = [
    ['Tracking ID:', refNumber],
    ['NIN:', ninVal],
    ['Issue Date:', issueDateStr]
  ];
  col1Rows.forEach(([label, val], idx) => {
    const ry = tableY + idx * col1RowH;
    if (idx > 0) doc.moveTo(col1X, ry).lineTo(col2X, ry).stroke('#111111');
    drawAdaptiveCellText(doc, label, col1X, ry, col1Split, col1RowH, {
      font: 'Helvetica-Bold',
      sizes: [7.0, 6.4, 5.8],
      padX: 3.5
    });
    drawAdaptiveCellText(doc, val, col1X + col1Split, ry, col1W - col1Split, col1RowH, {
      font: idx === 1 ? 'Helvetica-Bold' : 'Helvetica',
      sizes: [7.0, 6.3, 5.6, 5.0],
      padX: 3.5
    });
  });

  // Column 2 (4 rows: Surname, First Name, Middle Name, Gender)
  const col2Split = 62;
  const col2RowH = tableH / 4; // 24
  doc.moveTo(col2X + col2Split, tableY).lineTo(col2X + col2Split, tableY + tableH).stroke('#111111');
  const col2Rows: [string, string][] = [
    ['Surname:', surname],
    ['First Name:', firstName],
    ['Middle Name:', middleName],
    ['Gender:', genderDisplay]
  ];
  col2Rows.forEach(([label, val], idx) => {
    const ry = tableY + idx * col2RowH;
    if (idx > 0) doc.moveTo(col2X, ry).lineTo(col3X, ry).stroke('#111111');
    drawAdaptiveCellText(doc, label, col2X, ry, col2Split, col2RowH, {
      font: 'Helvetica-Bold',
      sizes: [7.2, 6.5, 6.0]
    });
    drawAdaptiveCellText(doc, val, col2X + col2Split, ry, col2W - col2Split, col2RowH, {
      font: 'Helvetica-Bold',
      sizes: [7.4, 6.7, 6.0, 5.3]
    });
  });

  // Column 3 (Residential Address wrapped cleanly with LGA & State anchored cleanly below)
  doc
    .font('Helvetica-Bold')
    .fontSize(7.2)
    .fillColor('#111111')
    .text('Residential Address:', col3X + 5, tableY + 4, { width: col3W - 10, lineBreak: false });

  const addressBoxTop = tableY + 15;
  const addressBoxH = tableH - 42; // leaves 27pt cleanly for LGA & State below
  const addrSizes = [7.1, 6.4, 5.8, 5.2];
  let chosenAddrSize = addrSizes[addrSizes.length - 1];
  doc.font('Helvetica');
  for (const sz of addrSizes) {
    doc.fontSize(sz);
    if (doc.heightOfString(addressLine, { width: col3W - 10, lineGap: 0.5 }) <= addressBoxH) {
      chosenAddrSize = sz;
      break;
    }
  }
  doc.save();
  doc.rect(col3X + 1, addressBoxTop, col3W - 2, addressBoxH).clip();
  doc
    .font('Helvetica')
    .fontSize(chosenAddrSize)
    .fillColor('#111111')
    .text(addressLine, col3X + 5, addressBoxTop + 1, {
      width: col3W - 10,
      height: addressBoxH - 1,
      lineGap: 0.5,
      ellipsis: true
    });
  doc.restore();

  const locBottomY = tableY + tableH - 23;
  const locLines = [lgaText, stateText].filter(Boolean);
  if (locLines.length > 0) {
    const locSizes = [7.3, 6.5, 5.8];
    const locTextJoined = locLines.join('\n');
    let chosenLocSz = locSizes[locSizes.length - 1];
    doc.font('Helvetica-Bold');
    for (const sz of locSizes) {
      doc.fontSize(sz);
      if (doc.heightOfString(locTextJoined, { width: col3W - 10, lineGap: 0.5 }) <= 21) {
        chosenLocSz = sz;
        break;
      }
    }
    doc.save();
    doc.rect(col3X + 1, locBottomY - 1, col3W - 2, 23).clip();
    doc
      .font('Helvetica-Bold')
      .fontSize(chosenLocSz)
      .fillColor('#111111')
      .text(locTextJoined, col3X + 5, locBottomY, {
        width: col3W - 10,
        height: 21,
        lineGap: 0.5,
        ellipsis: true
      });
    doc.restore();
  }

  // Column 4 (Dedicated Right Rectangular Passport Photograph Frame)
  const photoPad = 4.5;
  const px = col4X + photoPad;
  const py = tableY + photoPad;
  const pw = col4W - photoPad * 2;
  const ph = tableH - photoPad * 2;
  doc.lineWidth(0.7).rect(px, py, pw, ph).stroke('#111111');

  let drawnPhoto = false;
  if (passportPhotoBuffer && passportPhotoBuffer.length > 0) {
    try {
      doc.save();
      doc.rect(px + 1, py + 1, pw - 2, ph - 2).clip();
      doc.image(passportPhotoBuffer, px + 1.5, py + 1.5, {
        fit: [pw - 3, ph - 3],
        align: 'center',
        valign: 'center'
      });
      doc.restore();
      drawnPhoto = true;
    } catch {
      drawnPhoto = false;
    }
  }
  if (!drawnPhoto) {
    doc
      .font('Helvetica-Bold')
      .fontSize(6.2)
      .fillColor('#555555')
      .text('PASSPORT\nPHOTOGRAPH', px + 3, py + ph / 2 - 8, {
        width: pw - 6,
        align: 'center'
      });
  }

  // Fixed Note Strip below Table (Zero MenMex, Zero NIMC)
  const noteY = tableY + tableH;
  doc.lineWidth(0.75).moveTo(marginX, noteY).lineTo(marginX + cardW, noteY).stroke('#111111');
  doc
    .font('Helvetica-Bold')
    .fontSize(6.8)
    .fillColor('#111111')
    .text('Note:', marginX + 6, noteY + 4.5, { lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(6.6)
    .fillColor('#111111')
    .text(
      'This NIN Information Summary is an unofficial customer information preview prepared from submitted applicant details.',
      marginX + 27,
      noteY + 4.5,
      { width: cardW - 33, lineBreak: false, ellipsis: true }
    );
  doc
    .font('Helvetica')
    .fontSize(6.4)
    .fillColor('#222222')
    .text(
      'Please verify all personal entries carefully. This preview card does not replace an official government-issued identification slip.',
      marginX + 6,
      noteY + 14.5,
      { width: cardW - 12, lineBreak: false, ellipsis: true }
    );

  // Fixed 4-Column Bottom Layout Strip (mirrors reference proportions cleanly with neutral labels)
  const contactY = noteY + noteH;
  doc.lineWidth(0.75).moveTo(marginX, contactY).lineTo(marginX + cardW, contactY).stroke('#111111');
  const contactColW = cardW / 4;
  const bottomStripItems: { kind: 'record' | 'preview' | 'verify' | 'card'; text: string }[] = [
    { kind: 'record', text: 'Customer Data Record' },
    { kind: 'preview', text: 'Unofficial Preview Copy' },
    { kind: 'verify', text: 'Admin Date Verified' },
    { kind: 'card', text: 'Identity Information Card' }
  ];
  bottomStripItems.forEach((item, idx) => {
    const cx = marginX + idx * contactColW;
    if (idx > 0) {
      doc.lineWidth(0.7).moveTo(cx, contactY).lineTo(cx, contactY + contactH).stroke('#111111');
    }
    drawVectorContactIcon(doc, item.kind, cx + contactColW / 2, contactY + 7.5);
    doc
      .font('Helvetica')
      .fontSize(6.0)
      .fillColor('#111111')
      .text(item.text, cx + 4, contactY + 15.5, {
        width: contactColW - 8,
        align: 'center',
        lineBreak: false,
        ellipsis: true
      });
  });

  // ==================== SECTION B: FIXED LOWER RECTANGULAR PANEL ====================
  // Strictly part of the fixed template: NO customer notes, phone numbers, email addresses,
  // administrative remarks, or additional tables; NO MenMex or NIMC/Coat of Arms branding.
  const backY = frontY + frontH + 20; // 304
  const backH = 180;
  doc.lineWidth(1.0).rect(marginX, backY, cardW, backH).fillAndStroke('#FFFFFF', '#111111');

  // Symmetrical light neutral geometric marks preserving visual balance of Section B
  drawLowerSectionFixedMark(doc, marginX + cardW * 0.30, backY + backH / 2);
  drawLowerSectionFixedMark(doc, marginX + cardW * 0.70, backY + backH / 2);

  doc.end();
  const buffer = await donePromise;
  return { buffer, submittedDateUsed: submittedIso };
}
