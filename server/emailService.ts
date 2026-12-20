import nodemailer from 'nodemailer';

export interface ManualDeliveryEmailResult {
  status: 'sent' | 'logged' | 'failed';
  sentTo: string | null;
  message: string;
  error?: string;
}

function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendManualDeliveryEmail(params: {
  to: string | null | undefined;
  customerName: string;
  serviceTitle: string;
  referenceNumber: string;
  deliverySummaryFields: { label: string; value: string; isSensitive?: boolean }[];
  instructions?: string;
  portalUrl: string;
  pdfBuffer: Buffer;
  pdfFileName: string;
}): Promise<ManualDeliveryEmailResult> {
  const recipient = String(params.to || '').trim();
  if (!recipient || !recipient.includes('@') || recipient.endsWith('.internal')) {
    return {
      status: 'failed',
      sentTo: recipient || null,
      message: 'Customer does not have a valid external email address.',
      error: 'Missing valid customer email address'
    };
  }

  const smtpHost = process.env.SMTP_HOST?.trim() || '';
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = process.env.SMTP_USER?.trim() || '';
  const smtpPass = process.env.SMTP_PASS?.trim() || '';
  const smtpFrom =
    process.env.SMTP_FROM?.trim() ||
    (smtpUser ? `MenMex Digital Solution Team <${smtpUser}>` : 'MenMex Digital Solution Team <noreply@menmexdigital.com>');

  if (!smtpHost || !smtpUser || !smtpPass) {
    console.log(
      `[MANUAL_EMAIL_LOG] Delivery ready for ${recipient} | Service: ${params.serviceTitle} | Ref: ${params.referenceNumber} (Configure SMTP_HOST, SMTP_USER, SMTP_PASS to send live email)`
    );
    return {
      status: 'logged',
      sentTo: recipient,
      message: `Email delivery logged for ${recipient} (SMTP credentials not configured in environment yet).`
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    });

    const summaryRowsHtml = params.deliverySummaryFields
      .map(
        (item) => `
          <tr>
            <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 600; font-size: 13px;">${escapeHtml(item.label)}</td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #0f172a; font-weight: 700; font-size: 14px; font-family: ${item.isSensitive ? 'monospace' : 'inherit'};">${escapeHtml(item.value)}</td>
          </tr>
        `
      )
      .join('');

    const html = `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 640px; margin: 0 auto; background: #f0f9ff; padding: 24px;">
        <div style="background: #ffffff; border: 1px solid #bae6fd; border-radius: 12px; overflow: hidden;">
          <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
            <div style="font-size: 11px; letter-spacing: 1px; color: #38bdf8; font-weight: bold;">MENMEX DIGITAL SOLUTION TEAM</div>
            <h2 style="margin: 6px 0 0 0; font-size: 18px; color: #ffffff;">Your ${escapeHtml(params.serviceTitle)} is Ready</h2>
          </div>
          <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">Hello <strong>${escapeHtml(params.customerName)}</strong>,</p>
            <p>Your order (Reference: <strong>${escapeHtml(params.referenceNumber)}</strong>) has been processed, approved, and completed. Your official MenMex Digital Delivery Card PDF is attached to this email and also saved in your customer portal.</p>
            ${
              summaryRowsHtml
                ? `<table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px;">${summaryRowsHtml}</table>`
                : ''
            }
            ${
              params.instructions
                ? `<div style="background: #eff6ff; border-left: 4px solid #0284c7; padding: 12px 14px; margin: 16px 0; font-size: 13px;"><strong>Instructions:</strong><br/>${escapeHtml(params.instructions).replace(/\n/g, '<br/>')}</div>`
                : ''
            }
            <p style="margin: 20px 0;">
              <a href="${escapeHtml(params.portalUrl)}" style="display: inline-block; background: #0284c7; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 20px; border-radius: 8px;">Open Customer Portal & Downloads</a>
            </p>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">MenMex Digital Solution Team · Verified Digital Delivery</p>
          </div>
        </div>
      </div>
    `;

    const text = [
      `MENMEX DIGITAL SOLUTION TEAM`,
      `Your ${params.serviceTitle} is ready (Ref: ${params.referenceNumber}).`,
      ``,
      ...params.deliverySummaryFields.map((f) => `${f.label}: ${f.value}`),
      ``,
      params.instructions ? `Instructions: ${params.instructions}` : '',
      `Customer Portal: ${params.portalUrl}`
    ]
      .filter(Boolean)
      .join('\n');

    await transporter.sendMail({
      from: smtpFrom,
      to: recipient,
      subject: `MenMex Delivery Ready: ${params.serviceTitle} (${params.referenceNumber})`,
      text,
      html,
      attachments: [
        {
          filename: params.pdfFileName,
          content: params.pdfBuffer,
          contentType: 'application/pdf'
        }
      ]
    });

    return {
      status: 'sent',
      sentTo: recipient,
      message: `Official PDF card sent successfully to ${recipient}.`
    };
  } catch (err: any) {
    console.error('[MANUAL_EMAIL_ERROR]', err);
    return {
      status: 'failed',
      sentTo: recipient,
      message: `Failed to send email to ${recipient}: ${err?.message || 'SMTP error'}`,
      error: err?.message || 'SMTP delivery error'
    };
  }
}

export async function sendOfficialCertificateReadyEmail(params: {
  to: string | null | undefined;
  customerName: string;
  serviceTitle: string;
  referenceNumber: string;
  fileName: string;
  portalUrl: string;
  secureDownloadUrl: string;
  expiresInDays?: number;
}): Promise<ManualDeliveryEmailResult> {
  const recipient = String(params.to || '').trim();
  if (!recipient || !recipient.includes('@') || recipient.endsWith('.internal')) {
    return {
      status: 'failed',
      sentTo: recipient || null,
      message: 'Customer does not have a valid external email address.',
      error: 'Missing valid customer email address'
    };
  }

  const smtpHost = process.env.SMTP_HOST?.trim() || '';
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = process.env.SMTP_USER?.trim() || '';
  const smtpPass = process.env.SMTP_PASS?.trim() || '';
  const smtpFrom =
    process.env.SMTP_FROM?.trim() ||
    (smtpUser ? `MenMex Digital Solution Team <${smtpUser}>` : 'MenMex Digital Solution Team <noreply@menmexdigital.com>');

  if (!smtpHost || !smtpUser || !smtpPass) {
    console.log(
      `[CERT_EMAIL_LOG] Approved document ready for ${recipient} | Service: ${params.serviceTitle} | Ref: ${params.referenceNumber} | File: ${params.fileName} (Configure SMTP_HOST, SMTP_USER, SMTP_PASS to send live email)`
    );
    return {
      status: 'logged',
      sentTo: recipient,
      message: `Release notification logged for ${recipient} (SMTP credentials not configured yet). Customer can download immediately from their dashboard.`
    };
  }

  const expiryText = `${params.expiresInDays ?? 7} days`;

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass }
    });

    const html = `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 640px; margin: 0 auto; background: #f0f9ff; padding: 24px;">
        <div style="background: #ffffff; border: 1px solid #bae6fd; border-radius: 12px; overflow: hidden;">
          <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
            <div style="font-size: 11px; letter-spacing: 1px; color: #38bdf8; font-weight: bold;">MENMEX DIGITAL SOLUTION TEAM</div>
            <h2 style="margin: 6px 0 0 0; font-size: 18px; color: #ffffff;">Your ${escapeHtml(params.serviceTitle)} is Ready</h2>
          </div>
          <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">Hello <strong>${escapeHtml(params.customerName)}</strong>,</p>
            <p>Your application (Reference: <strong>${escapeHtml(params.referenceNumber)}</strong>) has been completed, verified, approved, and released by our team.</p>
            <p>Your authorised document (<strong>${escapeHtml(params.fileName)}</strong>) is now available inside your MenMex Customer Dashboard and via the secure download link below:</p>
            <p style="margin: 22px 0;">
              <a href="${escapeHtml(params.secureDownloadUrl)}" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 20px; border-radius: 8px; margin-right: 10px;">Download Certificate</a>
              <a href="${escapeHtml(params.portalUrl)}" style="display: inline-block; background: #0284c7; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 20px; border-radius: 8px;">Open Dashboard</a>
            </p>
            <p style="font-size: 12px; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px;">
              For your privacy, this direct download link is tied exclusively to your application and expires in <strong>${escapeHtml(expiryText)}</strong>. You can always re-download your document after signing in to your MenMex account.
            </p>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">MenMex Digital Solution Team · Verified Digital Delivery</p>
          </div>
        </div>
      </div>
    `;

    const text = [
      `MENMEX DIGITAL SOLUTION TEAM`,
      `Your ${params.serviceTitle} is ready for download (Ref: ${params.referenceNumber}).`,
      `Document: ${params.fileName}`,
      ``,
      `Secure Download Link (valid for ${expiryText}): ${params.secureDownloadUrl}`,
      `Customer Dashboard: ${params.portalUrl}`
    ].join('\n');

    await transporter.sendMail({
      from: smtpFrom,
      to: recipient,
      subject: `MenMex Certificate Ready: ${params.serviceTitle} (${params.referenceNumber})`,
      text,
      html
    });

    return {
      status: 'sent',
      sentTo: recipient,
      message: `Certificate release notification and secure download link sent to ${recipient}.`
    };
  } catch (err: any) {
    console.error('[CERT_EMAIL_ERROR]', err);
    return {
      status: 'failed',
      sentTo: recipient,
      message: `Failed to email release notification to ${recipient}: ${err?.message || 'SMTP error'}`,
      error: err?.message || 'SMTP delivery error'
    };
  }
}
