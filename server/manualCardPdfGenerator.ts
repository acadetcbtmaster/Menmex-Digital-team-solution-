import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import type {
  AffidavitApplicationRecord,
  AffidavitServiceRecord,
  DeliveryFieldConfig
} from '../src/types/affidavit.ts';

function sanitizeText(input: unknown, preserveNewlines = false): string {
  if (input === null || input === undefined) return '';
  const raw = String(input);
  if (preserveNewlines) {
    return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n/g, '\n').trim();
  }
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatDateDisplay(iso?: string | null): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return sanitizeText(iso);
  return dt.toLocaleString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Africa/Lagos'
  });
}

function formatAnswerVal(val: string): string {
  const trimmed = String(val || '').trim();
  if (!trimmed) return '—';
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String).join(', ');
    } catch {
      // ignore
    }
  }
  return sanitizeText(trimmed);
}

export interface GenerateManualCardPdfParams {
  application: AffidavitApplicationRecord;
  service: AffidavitServiceRecord;
  deliveryValues: Record<string, string>;
  instructions?: string;
  approvedByName?: string | null;
  approvedAt?: string | null;
  isPreview?: boolean;
  portalUrl?: string;
}

export async function generateManualCardPdfBuffer(params: GenerateManualCardPdfParams): Promise<Buffer> {
  const {
    application,
    service,
    deliveryValues,
    instructions,
    approvedByName,
    approvedAt,
    isPreview = false,
    portalUrl
  } = params;

  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0,
    info: {
      Title: `${sanitizeText(service.title)} - ${sanitizeText(application.referenceNumber)}`,
      Author: 'MenMex Digital Solution Team',
      Subject: 'Official Digital Delivery & Verification Card'
    }
  });

  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));

  const pdfPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  // A4 Landscape dimensions: 841.89 x 595.28 pt
  const pageW = doc.page.width;
  const pageH = doc.page.height;

  // Outer canvas background (soft ice sky tint)
  doc.rect(0, 0, pageW, pageH).fill('#F0F9FF');

  // Subtle corner corporate geometry bands
  doc.rect(0, 0, pageW, 10).fill('#0F172A');
  doc.rect(0, 10, pageW, 4).fill('#0284C7');
  doc.rect(0, pageH - 6, pageW, 6).fill('#0F172A');

  // Main Card Container
  const cardX = 28;
  const cardY = 26;
  const cardW = pageW - 56;
  const cardH = pageH - 46;

  // Card drop-shadow layer + white card body
  doc.roundedRect(cardX + 3, cardY + 3, cardW, cardH, 12).fill('#BAE6FD');
  doc.roundedRect(cardX, cardY, cardW, cardH, 12).fillAndStroke('#FFFFFF', '#38BDF8');

  // Top Header Area inside Card
  const headerH = 82;
  doc.save();
  doc.roundedRect(cardX, cardY, cardW, headerH, 12).clip();
  doc.rect(cardX, cardY, cardW, headerH).fill('#F8FAFC');
  doc.rect(cardX, cardY + headerH - 2, cardW, 2).fill('#E0F2FE');
  doc.restore();

  // Logo + Brand Block (Left of Header)
  const logoPath = path.resolve(process.cwd(), 'public', 'logo.png');
  let textStartX = cardX + 20;
  if (fs.existsSync(logoPath)) {
    try {
      doc.image(logoPath, cardX + 18, cardY + 14, { fit: [54, 54], align: 'center', valign: 'center' });
      textStartX = cardX + 82;
    } catch {
      // ignore invalid image
    }
  }

  doc
    .font('Helvetica-Bold')
    .fontSize(14)
    .fillColor('#0F172A')
    .text('MENMEX DIGITAL SOLUTION TEAM', textStartX, cardY + 16, { width: 350, lineBreak: false });

  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor('#0284C7')
    .text('OFFICIAL DIGITAL PROCESSING & DELIVERY CARD', textStartX, cardY + 35, { width: 350, lineBreak: false });

  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#475569')
    .text(
      `Category: ${sanitizeText(application.categoryNameSnapshot || service.categoryGroup || 'Document & Digital Services')}`,
      textStartX,
      cardY + 50,
      { width: 350, lineBreak: false }
    );

  // Service Title & Reference Pill (Right of Header)
  const rightHdrX = cardX + cardW - 325;
  doc.roundedRect(rightHdrX, cardY + 13, 305, 56, 8).fillAndStroke('#EFF6FF', '#93C5FD');

  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor('#0F172A')
    .text(sanitizeText(service.title).toUpperCase(), rightHdrX + 12, cardY + 19, {
      width: 281,
      height: 15,
      ellipsis: true,
      lineBreak: false
    });

  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor('#1D4ED8')
    .text(`REF: ${sanitizeText(application.referenceNumber)}`, rightHdrX + 12, cardY + 37, {
      width: 175,
      lineBreak: false
    });

  const statusBadgeText = isPreview ? 'ADMIN DRAFT PREVIEW' : 'VERIFIED & APPROVED';
  const badgeBg = isPreview ? '#FEF3C7' : '#DCFCE7';
  const badgeStroke = isPreview ? '#F59E0B' : '#22C55E';
  const badgeFg = isPreview ? '#92400E' : '#166534';

  doc.roundedRect(rightHdrX + 188, cardY + 35, 107, 16, 4).fillAndStroke(badgeBg, badgeStroke);
  doc
    .font('Helvetica-Bold')
    .fontSize(7)
    .fillColor(badgeFg)
    .text(statusBadgeText, rightHdrX + 188, cardY + 39.5, { width: 107, align: 'center', lineBreak: false });

  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor('#475569')
    .text(
      `Submitted: ${formatDateDisplay(application.submittedAt || application.createdAt)}`,
      rightHdrX + 12,
      cardY + 53,
      { width: 281, lineBreak: false }
    );

  // ==================== TWO-COLUMN BODY ====================
  const bodyY = cardY + headerH + 14;
  const bodyBottomLimit = cardY + cardH - 96; // Reserve bottom area for instructions & footer
  const colGap = 18;
  const innerPadX = 20;
  const colW = (cardW - innerPadX * 2 - colGap) / 2;
  const leftX = cardX + innerPadX;
  const rightX = leftX + colW + colGap;

  const snap = application.customerInfoSnapshot || {};
  const customerName =
    sanitizeText(
      [snap.firstName, snap.middleName, snap.surname].filter(Boolean).join(' ') ||
        application.userFullName ||
        'Valued Customer'
    );
  const customerEmail = sanitizeText(snap.email || application.userEmail || '—');
  const customerPhone = sanitizeText(snap.phoneNumber || application.userPhone || '—');
  const payRef = sanitizeText(application.paymentReference || 'Verified / Waived');

  // --- LEFT COLUMN: Customer Info + Submitted Answers + Left Delivery Fields ---
  let ly = bodyY;

  // Section Box 1: Customer Summary
  doc.roundedRect(leftX, ly, colW, 102, 8).fillAndStroke('#F8FAFC', '#CBD5E1');
  doc.rect(leftX, ly, colW, 22).fill('#0F172A');
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor('#FFFFFF')
    .text('CUSTOMER & APPLICATION SUMMARY', leftX + 10, ly + 6.5, { width: colW - 20, lineBreak: false });

  const infoRows: [string, string][] = [
    ['Customer Name', customerName],
    ['Email Address', customerEmail],
    ['Phone Number', customerPhone],
    ['Payment Ref', payRef]
  ];
  let infoY = ly + 30;
  for (const [label, value] of infoRows) {
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#475569').text(`${label}:`, leftX + 10, infoY, {
      width: 92,
      lineBreak: false
    });
    doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A').text(value || '—', leftX + 104, infoY, {
      width: colW - 114,
      ellipsis: true,
      lineBreak: false
    });
    infoY += 16.5;
  }

  ly += 112;

  // Partition configured delivery fields by placement
  const configuredFields: DeliveryFieldConfig[] = Array.isArray(service.deliveryFields)
    ? [...service.deliveryFields].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    : [];
  const configuredKeys = new Set(configuredFields.map((f) => f.fieldKey));
  const leftDeliveryFields = configuredFields.filter((f) => f.placement === 'left');
  const footerDeliveryFields = configuredFields.filter((f) => f.placement === 'footer');
  const rightDeliveryFields = configuredFields.filter((f) => f.placement !== 'left' && f.placement !== 'footer');

  // Extra unconfigured keys in deliveryValues go to right column
  const extraDeliveryEntries = Object.entries(deliveryValues || {})
    .filter(([k, v]) => !configuredKeys.has(k) && sanitizeText(v) !== '')
    .map(([k, v]) => ({
      id: `extra-${k}`,
      fieldKey: k,
      label: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      fieldType: 'text' as const,
      isRequired: false,
      isSensitive: /pin|token|code|serial|password|key/i.test(k),
      placement: 'right' as const,
      sortOrder: 999,
      value: sanitizeText(v)
    }));

  // Non-file submitted answers
  const submittedAnswers = (application.answers || [])
    .filter((a) => !/^aff-doc-/i.test(String(a.fieldValue || '').trim()))
    .map((a) => ({
      label: sanitizeText(a.fieldLabel || a.fieldKey),
      value: formatAnswerVal(a.fieldValue)
    }));

  const leftItems: { label: string; value: string; highlight?: boolean }[] = [
    ...leftDeliveryFields
      .map((f) => ({
        label: f.label,
        value: sanitizeText(deliveryValues?.[f.fieldKey] || '—', true),
        highlight: true
      })),
    ...submittedAnswers.map((a) => ({ ...a, highlight: false }))
  ];

  const remainingLeftH = Math.max(80, bodyBottomLimit - ly);
  doc.roundedRect(leftX, ly, colW, remainingLeftH, 8).fillAndStroke('#FFFFFF', '#CBD5E1');
  doc.rect(leftX, ly, colW, 22).fill('#0284C7');
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor('#FFFFFF')
    .text('SUBMITTED & SERVICE DETAILS', leftX + 10, ly + 6.5, { width: colW - 20, lineBreak: false });

  let rowY = ly + 30;
  if (leftItems.length === 0) {
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#64748B')
      .text('Verified service request attached to customer profile.', leftX + 12, rowY, { width: colW - 24 });
  } else {
    for (const item of leftItems) {
      if (rowY > ly + remainingLeftH - 22) break;
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor(item.highlight ? '#0369A1' : '#475569')
        .text(`${item.label}:`, leftX + 10, rowY, {
          width: 125,
          ellipsis: true,
          lineBreak: false
        });
      doc
        .font(item.highlight ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8.5)
        .fillColor('#0F172A')
        .text(item.value || '—', leftX + 138, rowY, {
          width: colW - 148,
          ellipsis: true,
          lineBreak: false
        });
      doc
        .moveTo(leftX + 10, rowY + 14)
        .lineTo(leftX + colW - 10, rowY + 14)
        .lineWidth(0.4)
        .stroke('#E2E8F0');
      rowY += 18;
    }
  }

  // --- RIGHT COLUMN: Highlighted Official Delivery Credentials Box ---
  const rightBoxH = bodyBottomLimit - bodyY;
  doc.roundedRect(rightX, bodyY, colW, rightBoxH, 10).fillAndStroke('#F0F9FF', '#0284C7');
  doc.rect(rightX, bodyY, colW, 28).fill('#0369A1');
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor('#FFFFFF')
    .text('OFFICIAL DELIVERY CREDENTIALS & OUTPUT', rightX + 12, bodyY + 8.5, {
      width: colW - 24,
      lineBreak: false
    });

  const rightEntries = [
    ...rightDeliveryFields.map((f) => ({
      label: f.label,
      value: sanitizeText(deliveryValues?.[f.fieldKey] || '—', f.fieldType === 'textarea'),
      isSensitive: f.isSensitive || /pin|token|serial|code|voucher/i.test(f.fieldKey),
      isLong: f.fieldType === 'textarea' || String(deliveryValues?.[f.fieldKey] || '').length > 42
    })),
    ...extraDeliveryEntries.map((e) => ({
      label: e.label,
      value: e.value,
      isSensitive: e.isSensitive,
      isLong: e.value.length > 42
    }))
  ];

  let ry = bodyY + 38;
  if (rightEntries.length === 0) {
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#475569')
      .text('No delivery credentials entered yet.', rightX + 14, ry, { width: colW - 28 });
  } else {
    for (const entry of rightEntries) {
      if (ry > bodyY + rightBoxH - 34) break;
      const boxH = entry.isSensitive ? 44 : entry.isLong ? 46 : 36;
      const actualH = Math.min(boxH, bodyY + rightBoxH - ry - 8);
      if (actualH < 28) break;

      doc
        .roundedRect(rightX + 12, ry, colW - 24, actualH, 6)
        .fillAndStroke('#FFFFFF', entry.isSensitive ? '#0284C7' : '#BAE6FD');

      if (entry.isSensitive) {
        doc.rect(rightX + 12, ry, 4, actualH).fill('#0284C7');
      }

      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor('#0369A1')
        .text(entry.label.toUpperCase(), rightX + 22, ry + 6, {
          width: colW - 44,
          lineBreak: false
        });

      doc
        .font(entry.isSensitive ? 'Courier-Bold' : 'Helvetica-Bold')
        .fontSize(entry.isSensitive ? 12.5 : 10)
        .fillColor('#0F172A')
        .text(entry.value || '—', rightX + 22, ry + 18, {
          width: colW - 44,
          height: actualH - 22,
          ellipsis: true
        });

      ry += actualH + 8;
    }
  }

  // ==================== BOTTOM INSTRUCTIONS & VERIFICATION FOOTER ====================
  const footerBoxY = bodyBottomLimit + 10;
  const footerBoxH = 74;
  doc.roundedRect(leftX, footerBoxY, cardW - innerPadX * 2, footerBoxH, 8).fillAndStroke('#F8FAFC', '#CBD5E1');

  const footerCustomText = footerDeliveryFields
    .map((f) => {
      const val = sanitizeText(deliveryValues?.[f.fieldKey] || '');
      return val ? `${f.label}: ${val}` : '';
    })
    .filter(Boolean)
    .join('  |  ');

  const instructionText = sanitizeText(
    instructions ||
      'Keep these official credentials secure. Sign in to your MenMex customer portal anytime to verify or re-download this document.',
    true
  );

  const combinedInstructions = [footerCustomText, instructionText].filter(Boolean).join('\n');

  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor('#0369A1')
    .text('USAGE INSTRUCTIONS & VERIFICATION NOTES:', leftX + 12, footerBoxY + 8, {
      width: cardW - innerPadX * 2 - 24,
      lineBreak: false
    });

  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#334155')
    .text(combinedInstructions, leftX + 12, footerBoxY + 19, {
      width: cardW - innerPadX * 2 - 24,
      height: 28,
      ellipsis: true
    });

  // Footer Stamp Divider
  doc
    .moveTo(leftX + 12, footerBoxY + 51)
    .lineTo(cardX + cardW - innerPadX - 12, footerBoxY + 51)
    .lineWidth(0.5)
    .stroke('#CBD5E1');

  const approvalStamp = isPreview
    ? 'DRAFT PREVIEW — NOT RELEASED TO CUSTOMER'
    : `Approved by: ${sanitizeText(approvedByName || 'MenMex Administrator')}  |  Released: ${formatDateDisplay(approvedAt)}`;

  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor(isPreview ? '#B45309' : '#0F172A')
    .text(approvalStamp, leftX + 12, footerBoxY + 56.5, { width: 420, lineBreak: false });

  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor('#0284C7')
    .text(
      portalUrl ? `Verified Digital Portal: ${sanitizeText(portalUrl)}` : 'MenMex Digital Solution Team · Verified Digital Delivery',
      cardX + cardW - innerPadX - 310,
      footerBoxY + 56.5,
      { width: 298, align: 'right', ellipsis: true, lineBreak: false }
    );

  // Admin Preview Watermark (Only when previewing pre-approval)
  if (isPreview) {
    doc.save();
    doc.fillOpacity(0.14);
    doc.rotate(-22, { origin: [pageW / 2, pageH / 2] });
    doc
      .font('Helvetica-Bold')
      .fontSize(42)
      .fillColor('#DC2626')
      .text('ADMIN PREVIEW - NOT RELEASED', 60, pageH / 2 - 20, {
        width: pageW - 120,
        align: 'center',
        lineBreak: false
      });
    doc.restore();
  }

  doc.end();
  return await pdfPromise;
}
