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

function getEmailConfig(): {
  provider: 'resend' | 'smtp' | 'none';
  fromAddress: string;
  resendKey: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
} {
  const resendKey = process.env.RESEND_API_KEY?.trim() || '';
  const smtpHost = process.env.SMTP_HOST?.trim() || '';
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = process.env.SMTP_USER?.trim() || '';
  const smtpPass = process.env.SMTP_PASS?.trim() || '';
  const customFrom = process.env.EMAIL_FROM?.trim() || process.env.SMTP_FROM?.trim() || '';

  if (resendKey) {
    return {
      provider: 'resend',
      fromAddress: customFrom || 'MenMex Digital Solution Team <onboarding@resend.dev>',
      resendKey,
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPass
    };
  }
  if (smtpHost && smtpUser && smtpPass) {
    return {
      provider: 'smtp',
      fromAddress: customFrom || `MenMex Digital Solution Team <${smtpUser}>`,
      resendKey,
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPass
    };
  }
  return {
    provider: 'none',
    fromAddress: customFrom || 'MenMex Digital Solution Team <noreply@menmexdigital.com>',
    resendKey,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass
  };
}

async function sendEmailMessage(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
  logTag: string;
}): Promise<ManualDeliveryEmailResult> {
  const recipient = String(params.to || '').trim();
  if (!recipient || !recipient.includes('@') || recipient.endsWith('.internal')) {
    return {
      status: 'failed',
      sentTo: recipient || null,
      message: 'Customer does not have a valid external email address.',
      error: 'Missing valid email address'
    };
  }

  const cfg = getEmailConfig();

  if (cfg.provider === 'resend') {
    try {
      const payload: Record<string, unknown> = {
        from: cfg.fromAddress,
        to: [recipient],
        subject: params.subject,
        html: params.html,
        text: params.text
      };
      if (params.attachments && params.attachments.length > 0) {
        payload.attachments = params.attachments.map((att) => ({
          filename: att.filename,
          content: att.content.toString('base64')
        }));
      }
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Resend HTTP ${res.status}: ${errBody.slice(0, 220)}`);
      }
      return {
        status: 'sent',
        sentTo: recipient,
        message: `Email sent successfully to ${recipient}.`
      };
    } catch (err: any) {
      console.error(`[${params.logTag}_RESEND_ERROR]`, err?.message || err);
      return {
        status: 'failed',
        sentTo: recipient,
        message: `Failed to send email to ${recipient}: ${err?.message || 'Resend error'}`,
        error: err?.message || 'Resend delivery error'
      };
    }
  }

  if (cfg.provider === 'smtp') {
    try {
      const transporter = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: cfg.smtpPort,
        secure: cfg.smtpPort === 465,
        auth: {
          user: cfg.smtpUser,
          pass: cfg.smtpPass
        }
      });

      await transporter.sendMail({
        from: cfg.fromAddress,
        to: recipient,
        subject: params.subject,
        text: params.text,
        html: params.html,
        ...(params.attachments && params.attachments.length > 0 ? { attachments: params.attachments } : {})
      });

      return {
        status: 'sent',
        sentTo: recipient,
        message: `Email sent successfully to ${recipient}.`
      };
    } catch (err: any) {
      console.error(`[${params.logTag}_SMTP_ERROR]`, err);
      return {
        status: 'failed',
        sentTo: recipient,
        message: `Failed to send email to ${recipient}: ${err?.message || 'SMTP error'}`,
        error: err?.message || 'SMTP delivery error'
      };
    }
  }

  console.log(
    `[${params.logTag}_LOG] To: ${recipient} | Subject: ${params.subject} (Configure RESEND_API_KEY + EMAIL_FROM or SMTP_HOST/SMTP_USER/SMTP_PASS to send live emails)`
  );
  return {
    status: 'logged',
    sentTo: recipient,
    message: `Email logged for ${recipient} (RESEND_API_KEY or SMTP credentials not configured yet).`
  };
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
            <a href="${escapeHtml(params.portalUrl)}" style="display: inline-block; background: #0284c7; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 20px; border-radius: 8px;">Open Customer Portal &amp; Downloads</a>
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

  const res = await sendEmailMessage({
    to: String(params.to || ''),
    subject: `MenMex Delivery Ready: ${params.serviceTitle} (${params.referenceNumber})`,
    text,
    html,
    attachments: [
      {
        filename: params.pdfFileName,
        content: params.pdfBuffer,
        contentType: 'application/pdf'
      }
    ],
    logTag: 'MANUAL_EMAIL'
  });

  if (res.status === 'sent') {
    return { ...res, message: `Official PDF card sent successfully to ${res.sentTo}.` };
  }
  return res;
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
  const expiryText = `${params.expiresInDays ?? 7} days`;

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

  const res = await sendEmailMessage({
    to: String(params.to || ''),
    subject: `MenMex Certificate Ready: ${params.serviceTitle} (${params.referenceNumber})`,
    text,
    html,
    logTag: 'CERT_EMAIL'
  });

  if (res.status === 'sent') {
    return { ...res, message: `Certificate release notification and secure download link sent to ${res.sentTo}.` };
  }
  return res;
}

export async function sendPasswordResetEmail(params: {
  to: string;
  fullName: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<ManualDeliveryEmailResult> {
  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 600px; margin: 0 auto; background: #eff6ff; padding: 24px;">
      <div style="background: #ffffff; border: 1px solid #bfdbfe; border-radius: 14px; overflow: hidden;">
        <div style="background: #1e3a8a; color: #ffffff; padding: 20px 24px;">
          <div style="font-size: 11px; letter-spacing: 1px; color: #93c5fd; font-weight: bold;">MENMEX DIGITAL SOLUTION TEAM</div>
          <h2 style="margin: 6px 0 0 0; font-size: 19px; color: #ffffff;">Reset Your Password</h2>
        </div>
        <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
          <p style="margin-top: 0;">Hello <strong>${escapeHtml(params.fullName || 'Customer')}</strong>,</p>
          <p>We received a request to reset the password for your MenMex Digital Solution Team account. Click the button below to choose a new password:</p>
          <p style="margin: 22px 0;">
            <a href="${escapeHtml(params.resetUrl)}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 22px; border-radius: 10px;">Reset My Password</a>
          </p>
          <p style="font-size: 12px; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px;">
            This single-use link expires in <strong>${escapeHtml(params.expiresMinutes)} minutes</strong>. If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.
          </p>
          <p style="font-size: 11px; color: #64748b; word-break: break-all;">Or copy this link into your browser: ${escapeHtml(params.resetUrl)}</p>
        </div>
      </div>
    </div>
  `;

  const text = [
    `MENMEX DIGITAL SOLUTION TEAM — Password Reset`,
    ``,
    `Hello ${params.fullName || 'Customer'},`,
    `Use the link below to reset your password (expires in ${params.expiresMinutes} minutes):`,
    params.resetUrl,
    ``,
    `If you did not request this, simply ignore this message.`
  ].join('\n');

  return sendEmailMessage({
    to: params.to,
    subject: 'Reset your MenMex account password',
    text,
    html,
    logTag: 'RESET_EMAIL'
  });
}
