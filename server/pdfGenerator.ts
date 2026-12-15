import PDFDocument from 'pdfkit';
import crypto from 'crypto';
import { AttestationApplicationRecord, RelationshipType } from '../src/types/attestation.ts';

interface TextRun {
  text: string;
  bold?: boolean;
}

interface WordToken {
  word: string;
  bold: boolean;
  width: number;
}

const NAVY_BLUE = '#092B5C';
const BLACK = '#000000';
const MUTED_GRAY = '#64748B';

export function getRelationshipPhrase(relationship: RelationshipType): string {
  switch (relationship) {
    case 'Biological Father':
      return 'biological father';
    case 'Biological Mother':
      return 'biological mother';
    case 'Guardian':
      return 'guardian';
    default:
      return 'parent/guardian';
  }
}

export function formatOrdinalDateParts(date: Date): { day: string; suffix: string; rest: string } {
  const dayNum = date.getDate();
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
  const month = months[date.getMonth()];
  const year = date.getFullYear();

  let suffix = 'th';
  if (dayNum % 100 < 11 || dayNum % 100 > 13) {
    if (dayNum % 10 === 1) suffix = 'st';
    else if (dayNum % 10 === 2) suffix = 'nd';
    else if (dayNum % 10 === 3) suffix = 'rd';
  }

  return {
    day: String(dayNum),
    suffix,
    rest: ` ${month}, ${year}`
  };
}

function drawDateWithOrdinal(
  doc: PDFKit.PDFDocument,
  prefix: string,
  parts: { day: string; suffix: string; rest: string },
  x: number,
  y: number,
  fontSize: number,
  alignRightEdge?: number
) {
  doc.font('Times-Roman').fontSize(fontSize).fillColor(BLACK);
  const prefixW = prefix ? doc.widthOfString(prefix) : 0;
  const dayW = doc.widthOfString(parts.day);
  doc.fontSize(fontSize * 0.65);
  const suffixW = doc.widthOfString(parts.suffix);
  doc.fontSize(fontSize);
  const restW = doc.widthOfString(parts.rest);

  const totalW = prefixW + dayW + suffixW + restW;
  let cursorX = alignRightEdge !== undefined ? alignRightEdge - totalW : x;

  if (prefix) {
    doc.font('Times-Roman').fontSize(fontSize).text(prefix, cursorX, y, { lineBreak: false });
    cursorX += prefixW;
  }
  doc.font('Times-Roman').fontSize(fontSize).text(parts.day, cursorX, y, { lineBreak: false });
  cursorX += dayW;

  doc
    .font('Times-Roman')
    .fontSize(fontSize * 0.65)
    .text(parts.suffix, cursorX, y - fontSize * 0.16, { lineBreak: false });
  cursorX += suffixW;

  doc.font('Times-Roman').fontSize(fontSize).text(parts.rest, cursorX, y, { lineBreak: false });
}

function drawJustifiedRuns(
  doc: PDFKit.PDFDocument,
  runs: TextRun[],
  x: number,
  startY: number,
  maxWidth: number,
  fontSize: number,
  lineHeight: number
): number {
  const tokens: WordToken[] = [];

  for (const run of runs) {
    const fontName = run.bold ? 'Times-Bold' : 'Times-Roman';
    doc.font(fontName).fontSize(fontSize);
    const words = run.text.split(/\s+/).filter(Boolean);
    for (const w of words) {
      tokens.push({
        word: w,
        bold: Boolean(run.bold),
        width: doc.widthOfString(w)
      });
    }
  }

  doc.font('Times-Roman').fontSize(fontSize);
  const spaceWidth = doc.widthOfString(' ');

  const lines: WordToken[][] = [];
  let currentLine: WordToken[] = [];
  let currentWidth = 0;

  for (const token of tokens) {
    const needed = currentLine.length === 0 ? token.width : currentWidth + spaceWidth + token.width;
    if (needed > maxWidth && currentLine.length > 0) {
      lines.push(currentLine);
      currentLine = [token];
      currentWidth = token.width;
    } else {
      currentLine.push(token);
      currentWidth = needed;
    }
  }
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }

  let y = startY;
  lines.forEach((line, lineIdx) => {
    const isLastLine = lineIdx === lines.length - 1;
    const wordsWidth = line.reduce((sum, t) => sum + t.width, 0);
    const gaps = line.length - 1;
    const gapWidth =
      !isLastLine && gaps > 0
        ? Math.min((maxWidth - wordsWidth) / gaps, spaceWidth * 3.2)
        : spaceWidth;

    let cursorX = x;
    for (let i = 0; i < line.length; i++) {
      const tok = line[i];
      doc
        .font(tok.bold ? 'Times-Bold' : 'Times-Roman')
        .fontSize(fontSize)
        .fillColor(BLACK)
        .text(tok.word, cursorX, y, { lineBreak: false });
      cursorX += tok.width + (i < line.length - 1 ? gapWidth : 0);
    }
    y += lineHeight;
  });

  return y;
}

export async function generateAttestationPdfBuffer(
  app: AttestationApplicationRecord,
  options: {
    documentReference?: string;
    version?: number;
    generatedAt?: Date;
  } = {}
): Promise<{ buffer: Buffer; sha256Checksum: string }> {
  return new Promise((resolve, reject) => {
    const version = options.version ?? 1;
    const docRef = options.documentReference || `DOC-${app.referenceNumber}-V${version}`;
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'portrait',
      margins: { top: 34, bottom: 18, left: 50, right: 50 },
      info: {
        Title: `Parent/Guardian Attestation Letter - ${app.referenceNumber}`,
        Author: 'Menmex Digital Solution team network',
        Subject: `Parent/Guardian Attestation Letter for ${app.studentFullName}`,
        Keywords: `Attestation, ${app.referenceNumber}, ${docRef}`
      }
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => {
      const buffer = Buffer.concat(chunks);
      const sha256Checksum = crypto.createHash('sha256').update(buffer).digest('hex');
      resolve({ buffer, sha256Checksum });
    });

    const pageWidth = 595.28;
    const marginLeft = 50;
    const marginRight = 50;
    const contentWidth = pageWidth - marginLeft - marginRight; // 495.28pt
    const rightEdge = pageWidth - marginRight;

    const issueDate = options.generatedAt || (app.approvedAt ? new Date(app.approvedAt) : new Date());
    const dateParts = formatOrdinalDateParts(issueDate);

    let y = 38;

    // 1. TOP HEADING BANNER: PARENT/GUARDIAN ATTESTATION LETTER
    const topBannerWidth = contentWidth * 0.86;
    const topBannerHeight = 29;
    const topBannerX = marginLeft + (contentWidth - topBannerWidth) / 2;

    doc
      .save()
      .roundedRect(topBannerX, y, topBannerWidth, topBannerHeight, 5.5)
      .fill(NAVY_BLUE)
      .restore();

    doc
      .font('Times-Bold')
      .fontSize(14.5)
      .fillColor('#FFFFFF')
      .text('PARENT/GUARDIAN ATTESTATION LETTER', topBannerX, y + 7.5, {
        width: topBannerWidth,
        align: 'center',
        lineBreak: false
      });

    y += topBannerHeight + 7;

    // 2. DOUBLE NAVY-BLUE HORIZONTAL LINES
    doc
      .save()
      .moveTo(marginLeft, y)
      .lineTo(rightEdge, y)
      .lineWidth(2.0)
      .strokeColor(NAVY_BLUE)
      .stroke()
      .restore();

    doc
      .save()
      .moveTo(marginLeft, y + 3.8)
      .lineTo(rightEdge, y + 3.8)
      .lineWidth(1.0)
      .strokeColor(NAVY_BLUE)
      .stroke()
      .restore();

    y += 16;

    // 3. DATE TOWARDS UPPER-RIGHT SIDE
    drawDateWithOrdinal(doc, 'Date: ', dateParts, marginLeft, y, 12.2, rightEdge);

    y += 20;

    // 4. RECIPIENT BLOCK (LEFT SIDE, BOLD SERIF)
    const recipientLines: string[] = ['To:'];
    const designation = (app.recipientDesignation || 'The Registrar').trim().replace(/,+$/, '');
    const instName = (app.institutionName || '').trim().replace(/,+$/, '');
    const instAddr = (app.institutionAddress || '').trim().replace(/[.,]+$/, '');
    const cityState = [app.institutionCity, app.institutionState]
      .map(s => (s || '').trim())
      .filter(Boolean)
      .join(', ');

    if (designation) recipientLines.push(`${designation},`);
    if (instName) recipientLines.push(`${instName},`);
    if (instAddr && cityState && instAddr.toLowerCase() !== cityState.toLowerCase()) {
      recipientLines.push(`${instAddr},`);
      recipientLines.push(`${cityState}.`);
    } else if (cityState) {
      recipientLines.push(`${cityState}.`);
    } else if (instAddr) {
      recipientLines.push(`${instAddr}.`);
    }

    doc.font('Times-Bold').fontSize(12.2).fillColor(BLACK);
    for (const line of recipientLines) {
      doc.text(line, marginLeft, y, { width: contentWidth * 0.78 });
      y = doc.y + 1.5;
    }

    y += 12;

    // 5. SALUTATION
    doc
      .font('Times-Roman')
      .fontSize(12.2)
      .fillColor(BLACK)
      .text('Dear Sir/Madam,', marginLeft, y);

    y += 22;

    // 6. SECOND HEADING BANNER: LETTER OF PARENT/GUARDIAN ATTESTATION
    const secondBannerWidth = contentWidth * 0.86;
    const secondBannerHeight = 27;
    const secondBannerX = marginLeft + (contentWidth - secondBannerWidth) / 2;

    doc
      .save()
      .roundedRect(secondBannerX, y, secondBannerWidth, secondBannerHeight, 5.5)
      .fill(NAVY_BLUE)
      .restore();

    doc
      .font('Times-Bold')
      .fontSize(13.5)
      .fillColor('#FFFFFF')
      .text('LETTER OF PARENT/GUARDIAN ATTESTATION', secondBannerX, y + 6.8, {
        width: secondBannerWidth,
        align: 'center',
        lineBreak: false
      });

    y += secondBannerHeight + 16;

    // 7. BODY PARAGRAPHS (JUSTIFIED, EXACT PRESERVED WORDING)
    const bodyFontSize = 12.1;
    const bodyLineHeight = 17.5;
    const relationshipPhrase = getRelationshipPhrase(app.relationshipType);

    const para1Runs: TextRun[] = [
      { text: 'I, ' },
      { text: `${app.parentFullName.trim()},`, bold: true },
      { text: ` being the ${relationshipPhrase} of ` },
      { text: `${app.studentFullName.trim()},`, bold: true },
      { text: ' with Registration Number ' },
      { text: `${app.registrationNumber.trim().toUpperCase()},`, bold: true },
      {
        text: ' hereby solemnly attest that the information and personal particulars provided by my child/ward to the institution are true, accurate and correct to the best of my knowledge and belief.'
      }
    ];

    y = drawJustifiedRuns(doc, para1Runs, marginLeft, y, contentWidth, bodyFontSize, bodyLineHeight);
    y += 11;

    const para2Runs: TextRun[] = [
      {
        text: 'I further affirm that I acknowledge and accept responsibility for the authenticity of the information supplied and undertake to provide any necessary clarification or supporting documentation if required by the institution.'
      }
    ];
    y = drawJustifiedRuns(doc, para2Runs, marginLeft, y, contentWidth, bodyFontSize, bodyLineHeight);
    y += 11;

    const para3Runs: TextRun[] = [
      {
        text: 'I make this attestation voluntarily and in good faith for official documentation and administrative purposes.'
      }
    ];
    y = drawJustifiedRuns(doc, para3Runs, marginLeft, y, contentWidth, bodyFontSize, bodyLineHeight);
    y += 12;

    // 8. CLOSING & PHYSICAL SIGNATURE SPACE
    doc
      .font('Times-Roman')
      .fontSize(12.2)
      .fillColor(BLACK)
      .text('Thank you for your consideration.', marginLeft, y);

    y += 22;

    doc
      .font('Times-Bold')
      .fontSize(12.2)
      .fillColor(BLACK)
      .text('Yours faithfully,', marginLeft, y);

    // Leave clean blank space for physical signature (no artificial/copied signature)
    y += 42;

    // Signature horizontal rule
    doc
      .save()
      .moveTo(marginLeft, y)
      .lineTo(marginLeft + 230, y)
      .lineWidth(1.0)
      .strokeColor(BLACK)
      .stroke()
      .restore();

    y += 5;

    // GUARDIAN FULL NAME IN BOLD UPPERCASE + (Parent/Guardian)
    doc
      .font('Times-Bold')
      .fontSize(11.8)
      .fillColor(BLACK)
      .text(app.parentFullName.trim().toUpperCase(), marginLeft, y);

    y = doc.y + 1;

    doc
      .font('Times-Bold')
      .fontSize(11.5)
      .fillColor(BLACK)
      .text('(Parent/Guardian)', marginLeft, y);

    y = doc.y + 18;

    // 9. BOTTOM DETAILS BLOCK WITH ALIGNED COLONS
    const labelX = marginLeft;
    const colonX = marginLeft + 128;
    const valueX = marginLeft + 140;
    const valueWidth = rightEdge - valueX;

    // Phone Number
    doc.font('Times-Bold').fontSize(11.8).fillColor(BLACK).text('Phone Number', labelX, y, { lineBreak: false });
    doc.font('Times-Bold').fontSize(11.8).text(':', colonX, y, { lineBreak: false });
    doc.font('Times-Bold').fontSize(11.8).text(app.parentPhone.trim(), valueX, y, { width: valueWidth });

    y = doc.y + 5;

    // Residential Address
    doc.font('Times-Bold').fontSize(11.8).text('Residential Address', labelX, y, { lineBreak: false });
    doc.font('Times-Bold').fontSize(11.8).text(':', colonX, y, { lineBreak: false });
    doc.font('Times-Roman').fontSize(11.8).text(app.parentAddress.trim(), valueX, y, {
      width: valueWidth,
      lineGap: 2
    });

    y = Math.max(doc.y + 14, y + 26);

    // Signature line
    doc.font('Times-Bold').fontSize(11.8).text('Signature', labelX, y, { lineBreak: false });
    doc.font('Times-Bold').fontSize(11.8).text(':', colonX, y, { lineBreak: false });
    doc
      .save()
      .moveTo(valueX, y + 11)
      .lineTo(valueX + 165, y + 11)
      .lineWidth(1.0)
      .strokeColor(BLACK)
      .stroke()
      .restore();

    y += 18;

    // Date line
    doc.font('Times-Bold').fontSize(11.8).text('Date', labelX, y, { lineBreak: false });
    doc.font('Times-Bold').fontSize(11.8).text(':', colonX, y, { lineBreak: false });
    drawDateWithOrdinal(doc, '', dateParts, valueX, y, 11.8);

    // Discreet single-line document reference footer inside page bottom margin
    const footerY = Math.min(800, Math.max(y + 22, 792));
    doc
      .font('Times-Roman')
      .fontSize(7.5)
      .fillColor(MUTED_GRAY)
      .text(
        `Document Ref: ${docRef}  |  Application Ref: ${app.referenceNumber}  |  Version v${version}`,
        marginLeft,
        footerY,
        { width: contentWidth, align: 'right', lineBreak: false }
      );

    doc.end();
  });
}
