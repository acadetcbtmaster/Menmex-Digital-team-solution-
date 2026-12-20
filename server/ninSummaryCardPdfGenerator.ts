import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import type {
  AffidavitApplicationRecord,
  AffidavitServiceRecord
} from '../src/types/affidavit.ts';

function cleanText(input: unknown, fallback = ''): string {
  if (input === null || input === undefined) return fallback;
  const normalized = String(input)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return normalized || fallback;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return cleanText(iso);
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Lagos'
  });
}

function drawCenteredCellText(
  doc: PDFKit.PDFDocument,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  options: {
    font?: string;
    size?: number;
    color?: string;
    align?: 'left' | 'center' | 'right';
    padX?: number;
  } = {}
): void {
  const font = options.font || 'Helvetica';
  const size = options.size || 8;
  const color = options.color || '#111111';
  const align = options.align || 'left';
  const padX = options.padX ?? 6;
  const innerW = Math.max(10, w - padX * 2);

  doc.font(font).fontSize(size).fillColor(color);
  const measuredH = doc.heightOfString(text, { width: innerW, align });
  const drawY = Math.max(y + 3, y + (h - Math.min(measuredH, h - 6)) / 2);
  doc.text(text, x + padX, drawY, {
    width: innerW,
    height: Math.max(10, h - 6),
    align,
    ellipsis: true
  });
}

export interface GenerateNinSummaryPdfParams {
  application: AffidavitApplicationRecord;
  service: AffidavitServiceRecord | null;
  passportPhotoBuffer: Buffer | null;
  portalUrl?: string;
  supportEmail?: string;
  supportPhone?: string;
}

export async function generateNinApplicationSummaryPdfBuffer(
  params: GenerateNinSummaryPdfParams
): Promise<Buffer> {
  const {
    application,
    service,
    passportPhotoBuffer,
    portalUrl = 'www.menmexnetwork.site',
    supportEmail = 'support@menmexnetwork.site',
    supportPhone = ''
  } = params;

  const snap = application.customerInfoSnapshot || {};
  const answersMap = new Map<string, string>();
  for (const ans of application.answers || []) {
    if (ans.fieldKey) answersMap.set(ans.fieldKey, cleanText(ans.fieldValue));
  }

  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0,
    info: {
      Title: `MenMex Application Summary - ${cleanText(application.referenceNumber)}`,
      Author: 'MenMex Digital Solution Team',
      Subject: 'NIMC NIN Slip Processing - Internal Application Summary'
    }
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));

  const pdfPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  // Clean pure white page background matching compact identification summary layout
  const pageW = doc.page.width; // 841.89
  const pageH = doc.page.height; // 595.28
  doc.rect(0, 0, pageW, pageH).fill('#FFFFFF');

  // Horizontal rectangular identification summary card geometry
  const cardX = 36;
  const cardY = 44;
  const cardW = pageW - 72; // 769.89
  const headerH = 52;
  const gridH = 156;
  const noteH = 38;
  const footerH = 30;
  const cardH = headerH + gridH + noteH + footerH; // 276

  // Outer card background & crisp thin black border
  doc.rect(cardX, cardY, cardW, cardH).fillAndStroke('#FFFFFF', '#111111');
  doc.lineWidth(1.1);
  doc.rect(cardX, cardY, cardW, cardH).stroke('#111111');

  // ==================== 1. TOP HEADER INFORMATION SECTION ====================
  const logoPath = path.resolve(process.cwd(), 'public', 'logo.png');
  if (fs.existsSync(logoPath)) {
    try {
      doc.image(logoPath, cardX + 14, cardY + 7, { fit: [38, 38], align: 'center', valign: 'center' });
    } catch {
      // Ignore invalid logo asset
    }
  }

  // Right-side MenMex internal tracking badge box (no NIMC logo/seal, no Tax ID/NIN)
  const rightMetaW = 148;
  const rightMetaX = cardX + cardW - rightMetaW - 10;
  doc.lineWidth(0.7).rect(rightMetaX, cardY + 7, rightMetaW, 38).stroke('#111111');
  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor('#111111')
    .text(`REF: ${cleanText(application.referenceNumber)}`, rightMetaX + 6, cardY + 11, {
      width: rightMetaW - 12,
      lineBreak: false,
      ellipsis: true
    });
  doc
    .font('Helvetica')
    .fontSize(7)
    .fillColor('#111111')
    .text(`STATUS: ${cleanText(application.status).toUpperCase()}`, rightMetaX + 6, cardY + 22, {
      width: rightMetaW - 12,
      lineBreak: false,
      ellipsis: true
    });
  doc
    .font('Helvetica')
    .fontSize(7)
    .fillColor('#111111')
    .text(`SERVICE #${cleanText(service?.numberOrder ?? 44)}`, rightMetaX + 6, cardY + 32, {
      width: rightMetaW - 12,
      lineBreak: false,
      ellipsis: true
    });

  // Centered MenMex Header Titles
  const titleBoxX = cardX + 62;
  const titleBoxW = rightMetaX - titleBoxX - 10;
  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .fillColor('#111111')
    .text('MENMEX DIGITAL SOLUTION TEAM', titleBoxX, cardY + 8, {
      width: titleBoxW,
      align: 'center',
      lineBreak: false
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor('#111111')
    .text('CUSTOMER APPLICATION SUMMARY RECORD', titleBoxX, cardY + 24, {
      width: titleBoxW,
      align: 'center',
      lineBreak: false
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor('#111111')
    .text(cleanText(service?.title || application.affidavitTitleSnapshot || 'NIMC NIN Slip Processing'), titleBoxX, cardY + 36, {
      width: titleBoxW,
      align: 'center',
      lineBreak: false,
      ellipsis: true
    });

  // Header bottom divider
  const gridY = cardY + headerH;
  doc.lineWidth(0.8).moveTo(cardX, gridY).lineTo(cardX + cardW, gridY).stroke('#111111');

  // ==================== 2. MIDDLE TABLE-STYLE GRID + PASSPORT AREA ====================
  const col1W = 204;
  const col2W = 208;
  const col3W = 228;
  const col4W = cardW - col1W - col2W - col3W; // ~129.89

  const col1X = cardX;
  const col2X = col1X + col1W;
  const col3X = col2X + col2W;
  const col4X = col3X + col3W;

  // Vertical column dividers
  doc.lineWidth(0.75);
  doc.moveTo(col2X, gridY).lineTo(col2X, gridY + gridH).stroke('#111111');
  doc.moveTo(col3X, gridY).lineTo(col3X, gridY + gridH).stroke('#111111');
  doc.moveTo(col4X, gridY).lineTo(col4X, gridY + gridH).stroke('#111111');

  // Column 1 (4 compact rows, internal label divider at 76pt)
  const col1Split = 76;
  const col1Rows: [string, string][] = [
    ['App Ref:', cleanText(application.referenceNumber, '—')],
    ['Date of Birth:', cleanText(snap.dateOfBirth, '—')],
    ['Phone No:', cleanText(snap.phoneNumber || application.userPhone, '—')],
    ['Submitted:', formatShortDate(application.submittedAt || application.createdAt)]
  ];
  const rowH = gridH / 4; // 39pt
  doc.moveTo(col1X + col1Split, gridY).lineTo(col1X + col1Split, gridY + gridH).stroke('#111111');
  col1Rows.forEach(([label, val], idx) => {
    const ry = gridY + idx * rowH;
    if (idx > 0) {
      doc.moveTo(col1X, ry).lineTo(col2X, ry).stroke('#111111');
    }
    drawCenteredCellText(doc, label, col1X, ry, col1Split, rowH, { font: 'Helvetica-Bold', size: 7.5 });
    drawCenteredCellText(doc, val, col1X + col1Split, ry, col1W - col1Split, rowH, { font: 'Helvetica', size: 8 });
  });

  // Column 2 (4 compact rows, internal label divider at 78pt)
  const col2Split = 78;
  const col2Rows: [string, string][] = [
    ['Surname:', cleanText(snap.surname, '—').toUpperCase()],
    ['First Name:', cleanText(snap.firstName, '—').toUpperCase()],
    ['Middle Name:', cleanText(snap.middleName, '—').toUpperCase()],
    ['Gender:', cleanText(snap.gender, '—').toUpperCase()]
  ];
  doc.moveTo(col2X + col2Split, gridY).lineTo(col2X + col2Split, gridY + gridH).stroke('#111111');
  col2Rows.forEach(([label, val], idx) => {
    const ry = gridY + idx * rowH;
    if (idx > 0) {
      doc.moveTo(col2X, ry).lineTo(col3X, ry).stroke('#111111');
    }
    drawCenteredCellText(doc, label, col2X, ry, col2Split, rowH, { font: 'Helvetica-Bold', size: 7.5 });
    drawCenteredCellText(doc, val, col2X + col2Split, ry, col2W - col2Split, rowH, {
      font: 'Helvetica-Bold',
      size: 8
    });
  });

  // Column 3 (Top: Residential Address block, Middle: State / LGA, Bottom: Email)
  const addrH = 78; // matches top 2 rows
  const subRowH = (gridH - addrH) / 2; // 39pt each
  doc.moveTo(col3X, gridY + addrH).lineTo(col4X, gridY + addrH).stroke('#111111');
  doc.moveTo(col3X, gridY + addrH + subRowH).lineTo(col4X, gridY + addrH + subRowH).stroke('#111111');

  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor('#111111')
    .text('Residential Address:', col3X + 6, gridY + 6, { width: col3W - 12, lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#111111')
    .text(cleanText(snap.residentialAddress, '—'), col3X + 6, gridY + 19, {
      width: col3W - 12,
      height: addrH - 24,
      ellipsis: true
    });

  const col3Split = 64;
  doc
    .moveTo(col3X + col3Split, gridY + addrH)
    .lineTo(col3X + col3Split, gridY + gridH)
    .stroke('#111111');

  const stateLgaText = [cleanText(snap.stateOfOrigin), cleanText(snap.lga)].filter(Boolean).join(' / ') || '—';
  drawCenteredCellText(doc, 'State / LGA:', col3X, gridY + addrH, col3Split, subRowH, {
    font: 'Helvetica-Bold',
    size: 7.5
  });
  drawCenteredCellText(doc, stateLgaText, col3X + col3Split, gridY + addrH, col3W - col3Split, subRowH, {
    font: 'Helvetica',
    size: 7.5
  });

  const emailText = cleanText(snap.email || application.userEmail, '—');
  drawCenteredCellText(doc, 'Email:', col3X, gridY + addrH + subRowH, col3Split, subRowH, {
    font: 'Helvetica-Bold',
    size: 7.5
  });
  drawCenteredCellText(doc, emailText, col3X + col3Split, gridY + addrH + subRowH, col3W - col3Split, subRowH, {
    font: 'Helvetica',
    size: 7.5
  });

  // Column 4: Dedicated Passport Photograph Box
  const photoPadX = 8;
  const photoPadY = 7;
  const photoBoxX = col4X + photoPadX;
  const photoBoxY = gridY + photoPadY;
  const photoBoxW = col4W - photoPadX * 2;
  const photoBoxH = gridH - photoPadY * 2;
  doc.lineWidth(0.75).rect(photoBoxX, photoBoxY, photoBoxW, photoBoxH).stroke('#111111');

  let drawnPassport = false;
  if (passportPhotoBuffer && passportPhotoBuffer.length > 0) {
    try {
      doc.image(passportPhotoBuffer, photoBoxX + 2, photoBoxY + 2, {
        fit: [photoBoxW - 4, photoBoxH - 4],
        align: 'center',
        valign: 'center'
      });
      drawnPassport = true;
    } catch {
      drawnPassport = false;
    }
  }
  if (!drawnPassport) {
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor('#555555')
      .text('PASSPORT\nPHOTOGRAPH\nNOT PROVIDED', photoBoxX + 6, photoBoxY + photoBoxH / 2 - 14, {
        width: photoBoxW - 12,
        align: 'center'
      });
  }

  // ==================== 3. LOWER SEPARATED INFORMATION PANEL ====================
  const noteY = gridY + gridH;
  doc.lineWidth(0.8).moveTo(cardX, noteY).lineTo(cardX + cardW, noteY).stroke('#111111');

  const preferredFormat = answersMap.get('preferred_slip_format');
  const noteSuffix = preferredFormat ? `Requested Format: ${preferredFormat}. ` : '';

  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor('#111111')
    .text('Note:', cardX + 8, noteY + 6, { continued: true })
    .font('Helvetica')
    .text(
      ` This is a MenMex Digital Solution Team internal application summary generated strictly from submitted customer records. It is not an NIMC-issued slip.`
    );

  doc
    .font('Helvetica')
    .fontSize(7)
    .fillColor('#222222')
    .text(
      `${noteSuffix}The genuine NIMC-issued slip is uploaded and released separately after official administrative verification.`,
      cardX + 8,
      noteY + 22,
      { width: cardW - 16, lineBreak: false, ellipsis: true }
    );

  // ==================== 4. BOTTOM SEGMENTED INFORMATION STRIP ====================
  const footerY = noteY + noteH;
  doc.lineWidth(0.8).moveTo(cardX, footerY).lineTo(cardX + cardW, footerY).stroke('#111111');

  const normalizedHost = cleanText(portalUrl, 'www.menmexnetwork.site').replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  const segCount = 4;
  const segW = cardW / segCount;
  const footerSegments = [
    cleanText(supportEmail, 'support@menmexnetwork.site'),
    normalizedHost,
    supportPhone ? cleanText(supportPhone) : `Pay Ref: ${cleanText(application.paymentReference, 'Verified')}`,
    'MenMex Digital Solution Team'
  ];

  footerSegments.forEach((segText, idx) => {
    const sx = cardX + idx * segW;
    if (idx > 0) {
      doc.lineWidth(0.75).moveTo(sx, footerY).lineTo(sx, footerY + footerH).stroke('#111111');
    }
    drawCenteredCellText(doc, segText, sx, footerY, segW, footerH, {
      font: idx === 3 ? 'Helvetica-Bold' : 'Helvetica',
      size: 7.5,
      align: 'center'
    });
  });

  doc.end();
  return await pdfPromise;
}
