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

const BLACK = '#000000';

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

export function getClosingDesignation(relationship: RelationshipType): '(Parent)' | '(Guardian)' {
  return relationship === 'Guardian' ? '(Guardian)' : '(Parent)';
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
  alignRightEdge?: number,
  boldPrefix: boolean = false
) {
  doc.font(boldPrefix ? 'Times-Bold' : 'Times-Roman').fontSize(fontSize).fillColor(BLACK);
  const prefixW = prefix ? doc.widthOfString(prefix) : 0;

  doc.font('Times-Roman').fontSize(fontSize);
  const dayW = doc.widthOfString(parts.day);
  doc.fontSize(fontSize * 0.65);
  const suffixW = doc.widthOfString(parts.suffix);
  doc.fontSize(fontSize);
  const restW = doc.widthOfString(parts.rest);

  const totalW = prefixW + dayW + suffixW + restW;
  let cursorX = alignRightEdge !== undefined ? alignRightEdge - totalW : x;

  if (prefix) {
    doc
      .font(boldPrefix ? 'Times-Bold' : 'Times-Roman')
      .fontSize(fontSize)
      .fillColor(BLACK)
      .text(prefix, cursorX, y, { lineBreak: false });
    cursorX += prefixW;
  }

  doc.font('Times-Roman').fontSize(fontSize).fillColor(BLACK).text(parts.day, cursorX, y, { lineBreak: false });
  cursorX += dayW;

  doc
    .font('Times-Roman')
    .fontSize(fontSize * 0.65)
    .fillColor(BLACK)
    .text(parts.suffix, cursorX, y - fontSize * 0.16, { lineBreak: false });
  cursorX += suffixW;

  doc.font('Times-Roman').fontSize(fontSize).fillColor(BLACK).text(parts.rest, cursorX, y, { lineBreak: false });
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

function drawNumberedJustifiedParagraph(
  doc: PDFKit.PDFDocument,
  itemNumber: string,
  runs: TextRun[],
  x: number,
  startY: number,
  maxWidth: number,
  fontSize: number,
  lineHeight: number
): number {
  const numberIndent = 20;
  doc
    .font('Times-Roman')
    .fontSize(fontSize)
    .fillColor(BLACK)
    .text(itemNumber, x, startY, { lineBreak: false });

  return drawJustifiedRuns(
    doc,
    runs,
    x + numberIndent,
    startY,
    maxWidth - numberIndent,
    fontSize,
    lineHeight
  );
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
      margins: { top: 44, bottom: 36, left: 54, right: 54 },
      info: {
        Title: `Letter of Parent/Guardian Attestation - ${app.referenceNumber}`,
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
    const marginLeft = 54;
    const marginRight = 54;
    const contentWidth = pageWidth - marginLeft - marginRight; // 487.28pt
    const rightEdge = pageWidth - marginRight;

    // Strictly use saved application submission date (fallback only for unsubmitted drafts)
    const rawSubmissionDate = app.submittedAt || options.generatedAt || app.createdAt;
    const parsedDate = rawSubmissionDate ? new Date(rawSubmissionDate) : new Date();
    const issueDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const dateParts = formatOrdinalDateParts(issueDate);

    let y = 46;

    // 1. TOP HEADING: Centered, bold, uppercase, underlined — nothing above it
    doc
      .font('Times-Bold')
      .fontSize(15)
      .fillColor(BLACK)
      .text('LETTER OF PARENT/GUARDIAN ATTESTATION', marginLeft, y, {
        width: contentWidth,
        align: 'center',
        underline: true
      });

    y = doc.y + 18;

    // 2. DATE TOWARDS UPPER-RIGHT SIDE (Submission Date)
    drawDateWithOrdinal(doc, 'Date: ', dateParts, marginLeft, y, 12, rightEdge, false);

    y += 22;

    // 3. RECIPIENT BLOCK (LEFT SIDE)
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

    doc.font('Times-Bold').fontSize(12).fillColor(BLACK);
    for (const line of recipientLines) {
      doc.text(line, marginLeft, y, { width: contentWidth * 0.78 });
      y = doc.y + 2;
    }

    y += 14;

    // 4. SALUTATION
    doc
      .font('Times-Roman')
      .fontSize(12)
      .fillColor(BLACK)
      .text('Dear Sir/Madam,', marginLeft, y);

    y = doc.y + 16;

    // 5. THREE NUMBERED, JUSTIFIED PARAGRAPHS (EXACT REQUIRED WORDING)
    const bodyFontSize = 12;
    const bodyLineHeight = 17.5;
    const relationshipPhrase = getRelationshipPhrase(app.relationshipType);
    const closingDesignation = getClosingDesignation(app.relationshipType);

    const para1Runs: TextRun[] = [
      { text: 'I, ' },
      { text: `${app.parentFullName.trim()},`, bold: true },
      { text: ` being the ${relationshipPhrase} of ` },
      { text: `${app.studentFullName.trim()},`, bold: true },
      { text: ' with Registration Number ' },
      { text: `${app.registrationNumber.trim().toUpperCase()},`, bold: true },
      {
        text: ' hereby solemnly attest that the information on my personal particulars provided by my child based on the institution are true, accurate and correct to the best of my knowledge and belief.'
      }
    ];

    y = drawNumberedJustifiedParagraph(
      doc,
      '1.',
      para1Runs,
      marginLeft,
      y,
      contentWidth,
      bodyFontSize,
      bodyLineHeight
    );
    y += 11;

    const para2Runs: TextRun[] = [
      {
        text: 'I further affirm that I acknowledge and accept responsibility for the authenticity of the document supplied and undertake to provide any accessory clarification or supporting documentation if required by the institution.'
      }
    ];
    y = drawNumberedJustifiedParagraph(
      doc,
      '2.',
      para2Runs,
      marginLeft,
      y,
      contentWidth,
      bodyFontSize,
      bodyLineHeight
    );
    y += 11;

    const para3Runs: TextRun[] = [
      {
        text: 'I made this attestation voluntarily and in good faith for official documentation and administrative purposes.'
      }
    ];
    y = drawNumberedJustifiedParagraph(
      doc,
      '3.',
      para3Runs,
      marginLeft,
      y,
      contentWidth,
      bodyFontSize,
      bodyLineHeight
    );
    y += 14;

    // 6. CLOSING SECTION
    doc
      .font('Times-Roman')
      .fontSize(12)
      .fillColor(BLACK)
      .text('Thank you for your consideration.', marginLeft, y);

    y = doc.y + 16;

    doc
      .font('Times-Roman')
      .fontSize(12)
      .fillColor(BLACK)
      .text('Yours faithfully,', marginLeft, y);

    // Physical signing space before parent/guardian printed name
    y = doc.y + 28;

    doc
      .font('Times-Bold')
      .fontSize(12)
      .fillColor(BLACK)
      .text(app.parentFullName.trim().toUpperCase(), marginLeft, y);

    y = doc.y + 2;

    doc
      .font('Times-Roman')
      .fontSize(12)
      .fillColor(BLACK)
      .text(closingDesignation, marginLeft, y);

    y = doc.y + 20;

    // 7. CONTACT INFORMATION (LEFT ALIGNED BELOW CLOSING)
    const labelX = marginLeft;
    const colonX = marginLeft + 126;
    const valueX = marginLeft + 138;
    const valueWidth = rightEdge - valueX;

    doc.font('Times-Bold').fontSize(11.8).fillColor(BLACK).text('Phone Number', labelX, y, { lineBreak: false });
    doc.font('Times-Bold').fontSize(11.8).text(':', colonX, y, { lineBreak: false });
    doc.font('Times-Roman').fontSize(11.8).text(app.parentPhone.trim(), valueX, y, { width: valueWidth });

    y = doc.y + 6;

    doc.font('Times-Bold').fontSize(11.8).text('Residential Address', labelX, y, { lineBreak: false });
    doc.font('Times-Bold').fontSize(11.8).text(':', colonX, y, { lineBreak: false });
    doc.font('Times-Roman').fontSize(11.8).text(app.parentAddress.trim(), valueX, y, {
      width: valueWidth,
      lineGap: 2
    });

    // 8. PHYSICAL SIGNATURE SECTION (LOWER-RIGHT SIDE)
    const sigSectionX = rightEdge - 210;
    const sigStartY = Math.max(doc.y + 42, 660);

    // Empty horizontal physical signature line (never insert artificial signature image)
    doc
      .save()
      .moveTo(sigSectionX, sigStartY)
      .lineTo(rightEdge, sigStartY)
      .lineWidth(1.0)
      .strokeColor(BLACK)
      .stroke()
      .restore();

    doc
      .font('Times-Bold')
      .fontSize(11.8)
      .fillColor(BLACK)
      .text('Signature', sigSectionX, sigStartY + 5, { lineBreak: false });

    drawDateWithOrdinal(
      doc,
      'Date: ',
      dateParts,
      sigSectionX,
      sigStartY + 24,
      11.8,
      undefined,
      true
    );

    doc.end();
  });
}
