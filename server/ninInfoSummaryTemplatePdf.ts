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

function formatCardDate(raw?: string | null): string {
  const s = cleanPdfStr(raw, '');
  if (!s) {
    return new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Africa/Lagos'
    });
  }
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

function drawCellText(
  doc: PDFKit.PDFDocument,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { font?: string; size?: number; align?: 'left' | 'center' | 'right'; padX?: number; color?: string } = {}
): void {
  const font = opts.font || 'Helvetica';
  const size = opts.size ?? 8;
  const align = opts.align || 'left';
  const padX = opts.padX ?? 6;
  const color = opts.color || '#111111';
  const innerW = Math.max(8, w - padX * 2);

  doc.font(font).fontSize(size).fillColor(color);
  const measured = doc.heightOfString(text, { width: innerW, align });
  const drawY = Math.max(y + 2, y + (h - Math.min(measured, h - 4)) / 2);
  doc.text(text, x + padX, drawY, {
    width: innerW,
    height: Math.max(8, h - 4),
    align,
    ellipsis: true
  });
}

function drawVectorContactIcon(
  doc: PDFKit.PDFDocument,
  kind: 'mail' | 'globe' | 'phone' | 'brand',
  cx: number,
  cy: number
): void {
  doc.save().lineWidth(0.75).strokeColor('#111111').fillColor('#111111');
  if (kind === 'mail') {
    doc.rect(cx - 6, cy - 4, 12, 8).stroke();
    doc.moveTo(cx - 6, cy - 4).lineTo(cx, cy + 1).lineTo(cx + 6, cy - 4).stroke();
  } else if (kind === 'globe') {
    doc.circle(cx, cy, 5.2).stroke();
    doc.moveTo(cx - 5.2, cy).lineTo(cx + 5.2, cy).stroke();
    doc.moveTo(cx, cy - 5.2).lineTo(cx, cy + 5.2).stroke();
    doc.ellipse(cx, cy, 2.5, 5.2).stroke();
  } else if (kind === 'phone') {
    doc.roundedRect(cx - 4.5, cy - 5.2, 9, 10.4, 1.5).stroke();
    doc.moveTo(cx - 2.2, cy - 2.8).lineTo(cx + 2.2, cy - 2.8).stroke();
    doc.circle(cx, cy + 3, 0.8).fill();
  } else {
    doc.rect(cx - 5.5, cy - 4.5, 11, 9).stroke();
    doc.circle(cx - 2.2, cy, 1.6).stroke();
    doc.moveTo(cx + 0.8, cy - 1.5).lineTo(cx + 4, cy - 1.5).stroke();
    doc.moveTo(cx + 0.8, cy + 1.2).lineTo(cx + 4, cy + 1.2).stroke();
  }
  doc.restore();
}

export interface RenderNinInfoSummaryCardParams {
  template: DocumentTemplateRecord;
  application?: AffidavitApplicationRecord | null;
  service?: AffidavitServiceRecord | null;
  uploadRootDir?: string;
  isPreviewSample?: boolean;
  rawDocumentsWithPaths?: AffidavitDocumentRecord[];
  ninTaxIdOverride?: string | null;
  ninNumberOverride?: string | null;
  issueDateOverride?: string | null;
  backSectionNotesOverride?: string | null;
  passportPhotoBufferOverride?: Buffer | null;
  portalUrl?: string;
  supportEmail?: string;
  supportPhone?: string;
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
    application,
    uploadRootDir,
    isPreviewSample = false,
    rawDocumentsWithPaths = [],
    ninTaxIdOverride,
    ninNumberOverride,
    issueDateOverride,
    backSectionNotesOverride,
    passportPhotoBufferOverride,
    portalUrl = 'www.menmexnetwork.site',
    supportEmail = 'support@menmexnetwork.site',
    supportPhone = '+234 000 000 0000'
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

  const taxIdOrRef =
    cleanPdfStr(ninTaxIdOverride) ||
    cleanPdfStr(ansMap.get('tax_id_ref')) ||
    (isPreviewSample ? 'MNX-TAX-2026-001' : refNumber);

  const ninVal =
    cleanPdfStr(ninNumberOverride) ||
    cleanPdfStr(ansMap.get('nin_number')) ||
    (isPreviewSample ? '00000000000 (SAMPLE)' : 'Pending Verification');

  const issueDateStr = formatCardDate(
    cleanPdfStr(issueDateOverride) ||
      cleanPdfStr(ansMap.get('issue_date')) ||
      submittedIso
  );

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
      ? 'FEMALE (F)'
      : /^male$/i.test(rawGender)
      ? 'MALE (M)'
      : rawGender.toUpperCase();

  const addressLine = cleanPdfStr(
    snap.residentialAddress,
    isPreviewSample ? 'NO 21 LABOUR ROAD ADANKOLO' : 'Not Provided'
  ).toUpperCase();
  const lgaText = cleanPdfStr(snap.lga, isPreviewSample ? 'LOKOJA' : '').toUpperCase();
  const stateText = cleanPdfStr(snap.stateOfOrigin, isPreviewSample ? 'KOGI STATE' : '').toUpperCase();

  const phoneVal = cleanPdfStr(
    snap.phoneNumber || application?.userPhone,
    isPreviewSample ? '+234 801 234 5678' : '-'
  );
  const emailVal = cleanPdfStr(
    snap.email || application?.userEmail,
    isPreviewSample ? 'applicant@example.com' : '-'
  );
  const dobVal = cleanPdfStr(
    snap.dateOfBirth ? formatCardDate(snap.dateOfBirth) : '',
    isPreviewSample ? '12 Apr 1995' : '-'
  );
  const stateLgaOrigin = [cleanPdfStr(snap.stateOfOrigin), cleanPdfStr(snap.lga)]
    .filter(Boolean)
    .join(' / ') || (isPreviewSample ? 'Kogi / Lokoja' : '-');

  const backNotes =
    cleanPdfStr(backSectionNotesOverride) ||
    cleanPdfStr(ansMap.get('additional_notes')) ||
    cleanPdfStr(application?.adminNotes) ||
    (isPreviewSample
      ? 'Customer-submitted supplementary remarks or administrative verification notes appear cleanly inside this Back Section.'
      : 'No additional customer remarks or special processing notes provided.');

  const passportPhotoBuffer = resolvePassportPhotoBytes(
    application,
    rawDocumentsWithPaths,
    uploadRootDir,
    passportPhotoBufferOverride
  );

  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0,
    info: {
      Title: `NIN INFORMATION SUMMARY - ${refNumber}`,
      Author: 'MenMex Digital Solution Team',
      Subject: 'Unofficial Customer Information Preview'
    }
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const donePromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const pageW = doc.page.width; // 841.89
  const pageH = doc.page.height; // 595.28
  doc.rect(0, 0, pageW, pageH).fill('#FFFFFF');

  const marginX = 42;
  const cardW = pageW - marginX * 2; // 757.89

  // ==================== UPPER PANEL: HORIZONTAL INFORMATION CARD ====================
  const frontY = 28;
  const headerH = 54;
  const tableH = 124;
  const noteH = 38;
  const contactH = 32;
  const frontH = headerH + tableH + noteH + contactH; // 248

  doc.lineWidth(1.0).rect(marginX, frontY, cardW, frontH).fillAndStroke('#FFFFFF', '#111111');

  // Left logo (MenMex Digital Solution Team)
  const logoPath = path.resolve(process.cwd(), 'public', 'logo.png');
  if (fs.existsSync(logoPath)) {
    try {
      doc.image(logoPath, marginX + 14, frontY + 7, { fit: [40, 40], align: 'center', valign: 'center' });
    } catch {
      // ignore invalid logo
    }
  }

  // Right compact MenMex identification tag (no official NIMC logos/seals)
  const rightTagW = 128;
  const rightTagX = marginX + cardW - rightTagW - 10;
  doc.lineWidth(0.7).rect(rightTagX, frontY + 8, rightTagW, 38).stroke('#111111');
  doc
    .font('Helvetica-Bold')
    .fontSize(7)
    .fillColor('#111111')
    .text('MENMEX DIGITAL', rightTagX + 6, frontY + 12, { width: rightTagW - 12, align: 'center', lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(6.8)
    .fillColor('#222222')
    .text(`REF: ${refNumber}`, rightTagX + 6, frontY + 23, {
      width: rightTagW - 12,
      align: 'center',
      lineBreak: false,
      ellipsis: true
    });
  doc
    .font('Helvetica')
    .fontSize(6.5)
    .fillColor('#444444')
    .text(`STATUS: ${cleanPdfStr(application?.status, 'PREVIEW').toUpperCase()}`, rightTagX + 6, frontY + 34, {
      width: rightTagW - 12,
      align: 'center',
      lineBreak: false,
      ellipsis: true
    });

  // Document Heading (centered cleanly between logo & right badge)
  const headCenterX = marginX + 64;
  const headCenterW = cardW - 64 - rightTagW - 22;
  doc
    .font('Helvetica-Bold')
    .fontSize(10.5)
    .fillColor('#111111')
    .text('MenMex Digital Solution Team', headCenterX, frontY + 6, {
      width: headCenterW,
      align: 'center',
      lineBreak: false
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(14)
    .fillColor('#111111')
    .text('NIN INFORMATION SUMMARY', headCenterX, frontY + 20, {
      width: headCenterW,
      align: 'center',
      lineBreak: false
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor('#222222')
    .text('Unofficial Customer Information Preview', headCenterX, frontY + 37, {
      width: headCenterW,
      align: 'center',
      lineBreak: false
    });

  // Divider below header
  const tableY = frontY + headerH;
  doc.lineWidth(0.8).moveTo(marginX, tableY).lineTo(marginX + cardW, tableY).stroke('#111111');

  // Middle Table Geometry (4 columns matching reference proportions)
  const col1W = 196;
  const col2W = 212;
  const col3W = 224;
  const col4W = cardW - col1W - col2W - col3W; // ~125.89

  const col1X = marginX;
  const col2X = col1X + col1W;
  const col3X = col2X + col2W;
  const col4X = col3X + col3W;

  doc.lineWidth(0.75);
  doc.moveTo(col2X, tableY).lineTo(col2X, tableY + tableH).stroke('#111111');
  doc.moveTo(col3X, tableY).lineTo(col3X, tableY + tableH).stroke('#111111');
  doc.moveTo(col4X, tableY).lineTo(col4X, tableY + tableH).stroke('#111111');

  // Column 1 (3 rows: Tax ID / Ref, NIN, Issue Date)
  const col1Split = 82;
  const col1RowH = tableH / 3; // 41.33
  doc.moveTo(col1X + col1Split, tableY).lineTo(col1X + col1Split, tableY + tableH).stroke('#111111');
  const col1Rows: [string, string][] = [
    ['Tax ID / Ref:', taxIdOrRef],
    ['NIN:', ninVal],
    ['Issue Date:', issueDateStr]
  ];
  col1Rows.forEach(([label, val], idx) => {
    const ry = tableY + idx * col1RowH;
    if (idx > 0) doc.moveTo(col1X, ry).lineTo(col2X, ry).stroke('#111111');
    drawCellText(doc, label, col1X, ry, col1Split, col1RowH, { font: 'Helvetica-Bold', size: 7.5 });
    drawCellText(doc, val, col1X + col1Split, ry, col1W - col1Split, col1RowH, {
      font: idx === 1 ? 'Helvetica-Bold' : 'Helvetica',
      size: 7.8
    });
  });

  // Column 2 (4 rows: Surname, First Name, Middle Name, Gender)
  const col2Split = 78;
  const col2RowH = tableH / 4; // 31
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
    drawCellText(doc, label, col2X, ry, col2Split, col2RowH, { font: 'Helvetica-Bold', size: 7.5 });
    drawCellText(doc, val, col2X + col2Split, ry, col2W - col2Split, col2RowH, {
      font: 'Helvetica-Bold',
      size: 7.8
    });
  });

  // Column 3 (Residential Address block with LGA / State lines at lower section matching reference card)
  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor('#111111')
    .text('Residential Address:', col3X + 6, tableY + 5, { width: col3W - 12, lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(7.8)
    .fillColor('#111111')
    .text(addressLine, col3X + 6, tableY + 20, {
      width: col3W - 12,
      height: tableH - 58,
      ellipsis: true
    });
  const locBottomText = [lgaText, stateText].filter(Boolean).join('\n');
  if (locBottomText) {
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor('#111111')
      .text(locBottomText, col3X + 6, tableY + tableH - 28, {
        width: col3W - 12,
        height: 24,
        ellipsis: true
      });
  }

  // Column 4 (Dedicated Right Rectangular Passport Photograph Area)
  const photoPad = 6;
  const px = col4X + photoPad;
  const py = tableY + photoPad;
  const pw = col4W - photoPad * 2;
  const ph = tableH - photoPad * 2;
  doc.lineWidth(0.75).rect(px, py, pw, ph).stroke('#111111');

  let drawnPhoto = false;
  if (passportPhotoBuffer && passportPhotoBuffer.length > 0) {
    try {
      doc.image(passportPhotoBuffer, px + 2, py + 2, {
        fit: [pw - 4, ph - 4],
        align: 'center',
        valign: 'center'
      });
      drawnPhoto = true;
    } catch {
      drawnPhoto = false;
    }
  }
  if (!drawnPhoto) {
    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor('#555555')
      .text('PASSPORT\nPHOTOGRAPH', px + 4, py + ph / 2 - 10, {
        width: pw - 8,
        align: 'center'
      });
  }

  // Note Section below table
  const noteY = tableY + tableH;
  doc.lineWidth(0.8).moveTo(marginX, noteY).lineTo(marginX + cardW, noteY).stroke('#111111');
  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor('#111111')
    .text('Note:', marginX + 8, noteY + 6, { continued: true })
    .font('Helvetica')
    .text(
      '  This NIN Information Summary is an Unofficial Customer Information Preview generated by MenMex Digital Solution Team from the applicant submission.',
      { width: cardW - 16 }
    );
  doc
    .font('Helvetica')
    .fontSize(7.2)
    .fillColor('#222222')
    .text(
      'Please verify personal entries against official source records. This summary card does not replace an official government-issued NIN slip.',
      marginX + 8,
      noteY + 21,
      { width: cardW - 16, lineBreak: false, ellipsis: true }
    );

  // 4-Column Bottom Contact Strip (matching exact layout proportion of reference image)
  const contactY = noteY + noteH;
  doc.lineWidth(0.8).moveTo(marginX, contactY).lineTo(marginX + cardW, contactY).stroke('#111111');
  const contactColW = cardW / 4;
  const contactItems: { kind: 'mail' | 'globe' | 'phone' | 'brand'; text: string }[] = [
    { kind: 'mail', text: cleanPdfStr(supportEmail, 'support@menmexnetwork.site') },
    {
      kind: 'globe',
      text: cleanPdfStr(portalUrl, 'www.menmexnetwork.site').replace(/^https?:\/\//i, '')
    },
    { kind: 'phone', text: cleanPdfStr(supportPhone, 'MenMex Customer Desk') },
    { kind: 'brand', text: 'MenMex Digital Solution Team' }
  ];
  contactItems.forEach((item, idx) => {
    const cx = marginX + idx * contactColW;
    if (idx > 0) {
      doc.lineWidth(0.75).moveTo(cx, contactY).lineTo(cx, contactY + contactH).stroke('#111111');
    }
    drawVectorContactIcon(doc, item.kind, cx + contactColW / 2, contactY + 9);
    doc
      .font('Helvetica')
      .fontSize(6.8)
      .fillColor('#111111')
      .text(item.text, cx + 6, contactY + 18.5, {
        width: contactColW - 12,
        align: 'center',
        lineBreak: false,
        ellipsis: true
      });
  });

  // ==================== LOWER PANEL: BACK SECTION RECTANGULAR CARD ====================
  const backY = frontY + frontH + 20; // 296
  const backH = 256;
  doc.lineWidth(1.0).rect(marginX, backY, cardW, backH).fillAndStroke('#FFFFFF', '#111111');

  // Back section header bar
  const backHeaderH = 26;
  doc.lineWidth(0.75).moveTo(marginX, backY + backHeaderH).lineTo(marginX + cardW, backY + backHeaderH).stroke('#111111');
  doc
    .font('Helvetica-Bold')
    .fontSize(8.2)
    .fillColor('#111111')
    .text('ADDITIONAL CUSTOMER INFORMATION & PROCESSING NOTES (BACK SECTION)', marginX + 10, backY + 8, {
      width: cardW - 180,
      lineBreak: false
    });
  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor('#222222')
    .text(`Processing Ref: ${refNumber}`, marginX + cardW - 170, backY + 8.5, {
      width: 160,
      align: 'right',
      lineBreak: false
    });

  // Back section 2-row supplementary customer table
  const metaY = backY + backHeaderH;
  const metaRowH = 24;
  const halfW = cardW / 2;
  const metaMidX = marginX + halfW;
  const metaSplitLeft = 104;
  const metaSplitRight = 114;

  doc.moveTo(metaMidX, metaY).lineTo(metaMidX, metaY + metaRowH * 2).stroke('#111111');
  doc.moveTo(marginX, metaY + metaRowH).lineTo(marginX + cardW, metaY + metaRowH).stroke('#111111');
  doc.moveTo(marginX, metaY + metaRowH * 2).lineTo(marginX + cardW, metaY + metaRowH * 2).stroke('#111111');
  doc.moveTo(marginX + metaSplitLeft, metaY).lineTo(marginX + metaSplitLeft, metaY + metaRowH * 2).stroke('#111111');
  doc.moveTo(metaMidX + metaSplitRight, metaY).lineTo(metaMidX + metaSplitRight, metaY + metaRowH * 2).stroke('#111111');

  drawCellText(doc, 'Phone Number:', marginX, metaY, metaSplitLeft, metaRowH, { font: 'Helvetica-Bold', size: 7.5 });
  drawCellText(doc, phoneVal, marginX + metaSplitLeft, metaY, halfW - metaSplitLeft, metaRowH, { size: 7.8 });
  drawCellText(doc, 'Date of Birth:', metaMidX, metaY, metaSplitRight, metaRowH, { font: 'Helvetica-Bold', size: 7.5 });
  drawCellText(doc, dobVal, metaMidX + metaSplitRight, metaY, halfW - metaSplitRight, metaRowH, { size: 7.8 });

  drawCellText(doc, 'Email Address:', marginX, metaY + metaRowH, metaSplitLeft, metaRowH, {
    font: 'Helvetica-Bold',
    size: 7.5
  });
  drawCellText(doc, emailVal, marginX + metaSplitLeft, metaY + metaRowH, halfW - metaSplitLeft, metaRowH, {
    size: 7.8
  });
  drawCellText(doc, 'State / LGA Origin:', metaMidX, metaY + metaRowH, metaSplitRight, metaRowH, {
    font: 'Helvetica-Bold',
    size: 7.5
  });
  drawCellText(doc, stateLgaOrigin, metaMidX + metaSplitRight, metaY + metaRowH, halfW - metaSplitRight, metaRowH, {
    size: 7.8
  });

  // Back section body: Customer Information / Processing Notes + subtle MenMex footer seal text
  const notesAreaY = metaY + metaRowH * 2;
  doc
    .font('Helvetica-Bold')
    .fontSize(7.8)
    .fillColor('#111111')
    .text('Customer Remarks & Administrative Processing Notes:', marginX + 10, notesAreaY + 10, {
      width: cardW - 20,
      lineBreak: false
    });
  doc
    .font('Helvetica')
    .fontSize(8.2)
    .fillColor('#1F2937')
    .text(backNotes, marginX + 10, notesAreaY + 24, {
      width: cardW - 20,
      height: backH - backHeaderH - metaRowH * 2 - 58,
      lineGap: 3,
      ellipsis: true
    });

  // Clean bottom MenMex attribution inside Back Section (non-official, clean typography only)
  const backFooterY = backY + backH - 26;
  doc.lineWidth(0.5).moveTo(marginX + 10, backFooterY).lineTo(marginX + cardW - 10, backFooterY).stroke('#D1D5DB');
  doc
    .font('Helvetica-Bold')
    .fontSize(7.2)
    .fillColor('#374151')
    .text('MENMEX DIGITAL SOLUTION TEAM', marginX + 12, backFooterY + 8, {
      width: cardW - 24,
      align: 'left',
      lineBreak: false
    });
  doc
    .font('Helvetica')
    .fontSize(7)
    .fillColor('#4B5563')
    .text(
      `NIN INFORMATION SUMMARY (Unofficial Customer Information Preview) · Generated ${issueDateStr}`,
      marginX + 12,
      backFooterY + 8,
      {
        width: cardW - 24,
        align: 'right',
        lineBreak: false
      }
    );

  doc.end();
  const buffer = await donePromise;
  return { buffer, submittedDateUsed: submittedIso };
}
