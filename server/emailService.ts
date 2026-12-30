import nodemailer from 'nodemailer';
import {
  DEFAULT_EMAIL_BRANDING,
  escapeEmailHtml,
  renderBrandedEmailHtml,
  type EmailBrandingConfig
} from './emailTemplate.ts';

export interface ManualDeliveryEmailResult {
  status: 'sent' | 'logged' | 'failed';
  sentTo: string | null;
  message: string;
  error?: string;
}

type EmailBrandingResolver = () => Partial<EmailBrandingConfig>;
let brandingResolver: EmailBrandingResolver | null = null;

export function setEmailBrandingResolver(fn: EmailBrandingResolver): void {
  brandingResolver = fn;
}

function normalizeHttpBaseUrl(raw: string | undefined | null): string {
  const val = String(raw || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^\s/]+/i.test(val)) return val;
  return '';
}

function extractEmailFromHeader(raw: string): string {
  const match = String(raw || '').match(/<([^>]+)>/);
  return (match ? match[1] : String(raw || '')).trim();
}

export function getResolvedEmailBranding(overridePublicUrl?: string): EmailBrandingConfig {
  const custom = brandingResolver ? brandingResolver() : {};
  const envUrl =
    normalizeHttpBaseUrl(process.env.APP_URL) ||
    normalizeHttpBaseUrl(process.env.RENDER_EXTERNAL_URL) ||
    normalizeHttpBaseUrl(process.env.PUBLIC_APP_URL);
  const publicAppUrl =
    normalizeHttpBaseUrl(custom.publicAppUrl) ||
    envUrl ||
    normalizeHttpBaseUrl(overridePublicUrl) ||
    DEFAULT_EMAIL_BRANDING.publicAppUrl;

  const envFrom = process.env.EMAIL_FROM?.trim() || process.env.SMTP_FROM?.trim() || '';
  const senderEmail =
    (custom.senderEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(custom.senderEmail.trim())
      ? custom.senderEmail.trim()
      : '') ||
    (envFrom ? extractEmailFromHeader(envFrom) : '');

  const senderName =
    String(custom.senderName || '').trim() ||
    DEFAULT_EMAIL_BRANDING.senderName;

  const replyToEmail =
    custom.replyToEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(custom.replyToEmail.trim())
      ? custom.replyToEmail.trim()
      : '';

  const rawLogo = String(custom.logoUrl || '').trim();
  const logoUrl =
    rawLogo && /^https?:\/\//i.test(rawLogo)
      ? rawLogo
      : `${publicAppUrl}/api/brand/logo`;

  const resetLinkExpiryMinutes = Math.max(
    10,
    Math.min(120, Number(custom.resetLinkExpiryMinutes || DEFAULT_EMAIL_BRANDING.resetLinkExpiryMinutes) || 30)
  );

  return {
    brandName: String(custom.brandName || '').trim() || DEFAULT_EMAIL_BRANDING.brandName,
    brandSlogan: String(custom.brandSlogan || '').trim() || DEFAULT_EMAIL_BRANDING.brandSlogan,
    senderName,
    senderEmail,
    replyToEmail,
    supportEmail: String(custom.supportEmail || '').trim() || DEFAULT_EMAIL_BRANDING.supportEmail,
    supportPhone: String(custom.supportPhone || '').trim(),
    address: String(custom.address || '').trim() || DEFAULT_EMAIL_BRANDING.address,
    publicAppUrl,
    logoUrl,
    resetLinkExpiryMinutes
  };
}

export function getEmailConfig(overridePublicUrl?: string): {
  provider: 'resend' | 'smtp' | 'none';
  fromAddress: string;
  replyTo?: string;
  resendKey: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  branding: EmailBrandingConfig;
} {
  const branding = getResolvedEmailBranding(overridePublicUrl);
  const resendKey = process.env.RESEND_API_KEY?.trim() || '';
  const smtpHost = process.env.SMTP_HOST?.trim() || '';
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = process.env.SMTP_USER?.trim() || '';
  const smtpPass = process.env.SMTP_PASS?.trim() || '';
  const envFrom = process.env.EMAIL_FROM?.trim() || process.env.SMTP_FROM?.trim() || '';

  const formattedAdminFrom = branding.senderEmail
    ? `${branding.senderName.replace(/[<>]/g, '')} <${branding.senderEmail}>`
    : '';

  if (resendKey) {
    return {
      provider: 'resend',
      fromAddress: formattedAdminFrom || envFrom || `${branding.senderName} <onboarding@resend.dev>`,
      ...(branding.replyToEmail ? { replyTo: branding.replyToEmail } : {}),
      resendKey,
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPass,
      branding
    };
  }
  if (smtpHost && smtpUser && smtpPass) {
    return {
      provider: 'smtp',
      fromAddress: formattedAdminFrom || envFrom || `${branding.senderName} <${smtpUser}>`,
      ...(branding.replyToEmail ? { replyTo: branding.replyToEmail } : {}),
      resendKey,
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPass,
      branding
    };
  }
  return {
    provider: 'none',
    fromAddress: formattedAdminFrom || envFrom || `${branding.senderName} <noreply@menmexnetwork.site>`,
    ...(branding.replyToEmail ? { replyTo: branding.replyToEmail } : {}),
    resendKey,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    branding
  };
}

/**
 * Returns non-secret setup readiness flags for the Admin Panel.
 * Never returns API keys, passwords, or raw secrets.
 */
export function getEmailSetupStatus(overridePublicUrl?: string) {
  const cfg = getEmailConfig(overridePublicUrl);
  const envFromConfigured = Boolean(process.env.EMAIL_FROM?.trim() || process.env.SMTP_FROM?.trim());
  const resendConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
  const smtpConfigured = Boolean(
    process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()
  );
  const appUrlConfigured = Boolean(
    normalizeHttpBaseUrl(process.env.APP_URL) ||
      normalizeHttpBaseUrl(process.env.RENDER_EXTERNAL_URL) ||
      normalizeHttpBaseUrl(process.env.PUBLIC_APP_URL)
  );
  const adminAppUrlConfigured = Boolean(
    brandingResolver && normalizeHttpBaseUrl(brandingResolver().publicAppUrl)
  );

  return {
    provider: cfg.provider,
    liveSendingReady: cfg.provider === 'resend' || cfg.provider === 'smtp',
    activeFromAddress: cfg.fromAddress,
    replyToEmail: cfg.branding.replyToEmail || null,
    publicAppUrl: cfg.branding.publicAppUrl,
    logoUrl: cfg.branding.logoUrl,
    resetLinkExpiryMinutes: cfg.branding.resetLinkExpiryMinutes,
    checklist: {
      RESEND_API_KEY: resendConfigured,
      EMAIL_FROM: envFromConfigured || Boolean(cfg.branding.senderEmail),
      APP_URL: appUrlConfigured || adminAppUrlConfigured,
      SMTP_HOST: Boolean(process.env.SMTP_HOST?.trim()),
      SMTP_USER: Boolean(process.env.SMTP_USER?.trim()),
      SMTP_PASS: Boolean(process.env.SMTP_PASS?.trim()),
      smtpReady: smtpConfigured
    }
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
      message: 'Recipient does not have a valid external email address.',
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
      if (cfg.replyTo) {
        payload.reply_to = cfg.replyTo;
      }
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
        ...(cfg.replyTo ? { replyTo: cfg.replyTo } : {}),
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
    `[${params.logTag}_LOG] To: ${recipient} | Subject: ${params.subject} (Configure RESEND_API_KEY + EMAIL_FROM or SMTP credentials on Render to send live emails)`
  );
  return {
    status: 'logged',
    sentTo: recipient,
    message: `Email logged for ${recipient} (add RESEND_API_KEY and EMAIL_FROM on Render to deliver live to inboxes).`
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
  const branding = getResolvedEmailBranding();

  const html = renderBrandedEmailHtml({
    branding,
    preheader: `Your ${params.serviceTitle} (${params.referenceNumber}) is ready for download.`,
    eyebrow: 'Verified Delivery',
    title: `Your ${params.serviceTitle} is Ready`,
    subtitle: `Reference: ${params.referenceNumber}`,
    badgeText: 'Order Completed',
    badgeTone: 'green',
    greetingName: params.customerName || 'Valued Customer',
    introParagraphs: [
      `Great news! Your order has been carefully processed, approved, and completed by our team.`,
      `Your official <strong>MenMex Digital Delivery Card PDF</strong> is attached directly to this email and permanently saved inside your Customer Portal.`
    ],
    detailRows: [
      { label: 'Reference Number', value: params.referenceNumber, highlight: true, monospace: true },
      { label: 'Service', value: params.serviceTitle },
      ...params.deliverySummaryFields.map((item) => ({
        label: item.label,
        value: item.value,
        monospace: Boolean(item.isSensitive)
      }))
    ],
    ...(params.instructions
      ? {
          callout: {
            title: 'Important Instructions',
            body: params.instructions
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/\n/g, '<br/>'),
            tone: 'blue' as const
          }
        }
      : {}),
    buttons: [
      { label: 'Open Customer Portal & Downloads', url: params.portalUrl, variant: 'primary' }
    ],
    fallbackUrl: {
      label: 'Direct Portal Link',
      url: params.portalUrl
    },
    footerReason: 'You received this email because you placed a service order with MenMex Digital Solution Team.'
  });

  const text = [
    branding.senderName.toUpperCase(),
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
  const branding = getResolvedEmailBranding();
  const expiryText = `${params.expiresInDays ?? 7} days`;

  const html = renderBrandedEmailHtml({
    branding,
    preheader: `Your authorised ${params.serviceTitle} (${params.referenceNumber}) has been released.`,
    eyebrow: 'Official Release',
    title: `Your Certificate is Ready`,
    subtitle: `${params.serviceTitle} · Ref: ${params.referenceNumber}`,
    badgeText: 'Approved & Released',
    badgeTone: 'green',
    greetingName: params.customerName || 'Valued Customer',
    introParagraphs: [
      `Your application has been verified, approved, and officially released by our team.`,
      `Your authorised document is now ready for download from your Customer Dashboard or using the secure link below.`
    ],
    detailRows: [
      { label: 'Reference Number', value: params.referenceNumber, highlight: true, monospace: true },
      { label: 'Service', value: params.serviceTitle },
      { label: 'Released Document', value: params.fileName },
      { label: 'Link Validity', value: expiryText }
    ],
    callout: {
      title: 'Privacy & Security Notice',
      body: `This direct download link is tied exclusively to your application and expires in <strong>${expiryText}</strong>. You can always re-download your document anytime by signing in to your MenMex account.`,
      tone: 'slate'
    },
    buttons: [
      { label: 'Download Certificate', url: params.secureDownloadUrl, variant: 'success' },
      { label: 'Open Dashboard', url: params.portalUrl, variant: 'primary' }
    ],
    fallbackUrl: {
      label: 'Direct Download Link',
      url: params.secureDownloadUrl
    },
    footerReason: 'You received this email because your certificate application was released on your MenMex account.'
  });

  const text = [
    branding.senderName.toUpperCase(),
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

export async function sendAttestationApprovedPdfEmail(params: {
  to: string | null | undefined;
  studentName: string;
  institutionName: string;
  referenceNumber: string;
  documentReference: string;
  fileName: string;
  portalUrl: string;
  pdfBuffer: Buffer;
}): Promise<ManualDeliveryEmailResult> {
  const branding = getResolvedEmailBranding();

  const html = renderBrandedEmailHtml({
    branding,
    preheader: `Your Parent/Guardian Attestation Letter (${params.referenceNumber}) is approved and attached.`,
    eyebrow: 'Official Approval & Delivery',
    title: 'Your Attestation Letter is Ready',
    subtitle: `Parent/Guardian Attestation · Ref: ${params.referenceNumber}`,
    badgeText: 'Approved & Delivered',
    badgeTone: 'green',
    greetingName: params.studentName || 'Valued Student',
    introParagraphs: [
      'Your Parent/Guardian Attestation Letter has been verified, approved, and generated in official A4 PDF format.',
      'Your official PDF document is attached directly to this email and saved inside your Student Portal for future downloads.'
    ],
    detailRows: [
      { label: 'Reference Number', value: params.referenceNumber, highlight: true, monospace: true },
      { label: 'Document Reference', value: params.documentReference, monospace: true },
      { label: 'Student Name', value: params.studentName || '—' },
      { label: 'Institution', value: params.institutionName || '—' },
      { label: 'Attached File', value: params.fileName }
    ],
    buttons: [
      { label: 'Open Student Portal', url: params.portalUrl, variant: 'primary' }
    ],
    fallbackUrl: {
      label: 'Direct Portal Link',
      url: params.portalUrl
    },
    footerReason: 'You received this email because your Parent/Guardian Attestation application was approved and delivered.'
  });

  const text = [
    branding.senderName.toUpperCase(),
    `Your Parent/Guardian Attestation Letter is approved and ready (Ref: ${params.referenceNumber}).`,
    `Document Reference: ${params.documentReference}`,
    `Institution: ${params.institutionName || '—'}`,
    `Attached File: ${params.fileName}`,
    '',
    `Student Portal: ${params.portalUrl}`
  ].join('\n');

  const res = await sendEmailMessage({
    to: String(params.to || ''),
    subject: `MenMex Attestation Approved & Ready (${params.referenceNumber})`,
    text,
    html,
    attachments: [
      {
        filename: params.fileName,
        content: params.pdfBuffer,
        contentType: 'application/pdf'
      }
    ],
    logTag: 'ATTESTATION_AUTO_EMAIL'
  });

  if (res.status === 'sent') {
    return { ...res, message: `Official attestation PDF delivered to ${res.sentTo}.` };
  }
  return res;
}

export async function sendGeneratedSummaryPdfEmail(params: {
  to: string | null | undefined;
  customerName: string;
  serviceTitle: string;
  referenceNumber: string;
  pdfBuffer: Buffer;
  pdfFileName: string;
  portalUrl: string;
  secureDownloadUrl: string;
  expiresInDays?: number;
}): Promise<ManualDeliveryEmailResult> {
  const branding = getResolvedEmailBranding();
  const expiryText = `${params.expiresInDays ?? 7} days`;

  const html = renderBrandedEmailHtml({
    branding,
    preheader: `Your ${params.serviceTitle} (${params.referenceNumber}) PDF is approved and ready.`,
    eyebrow: 'Approved & Generated',
    title: `Your ${params.serviceTitle} PDF is Ready`,
    subtitle: `Reference: ${params.referenceNumber}`,
    badgeText: 'Completed PDF',
    badgeTone: 'green',
    greetingName: params.customerName || 'Valued Customer',
    introParagraphs: [
      `Your application has been reviewed, approved, and generated by our team.`,
      `Your formatted <strong>${escapeEmailHtml(params.serviceTitle)}</strong> PDF is attached directly to this email and saved inside your Customer Dashboard for instant download.`
    ],
    detailRows: [
      { label: 'Reference Number', value: params.referenceNumber, highlight: true, monospace: true },
      { label: 'Service', value: params.serviceTitle },
      { label: 'PDF Attachment', value: params.pdfFileName },
      { label: 'Direct Link Validity', value: expiryText }
    ],
    callout: {
      title: 'Dashboard & Email Copy Included',
      body: `You can open the PDF directly from the email attachment or download it anytime from your MenMex Customer Dashboard. The direct link below remains valid for <strong>${expiryText}</strong>.`,
      tone: 'blue'
    },
    buttons: [
      { label: 'Download Approved PDF', url: params.secureDownloadUrl, variant: 'success' },
      { label: 'Open Customer Dashboard', url: params.portalUrl, variant: 'primary' }
    ],
    fallbackUrl: {
      label: 'Direct PDF Download Link',
      url: params.secureDownloadUrl
    },
    footerReason: 'You received this email because your application PDF was approved and generated on your MenMex account.'
  });

  const text = [
    branding.senderName.toUpperCase(),
    `Your ${params.serviceTitle} PDF is ready (Ref: ${params.referenceNumber}).`,
    `Attached PDF: ${params.pdfFileName}`,
    ``,
    `Direct Download Link (valid for ${expiryText}): ${params.secureDownloadUrl}`,
    `Customer Dashboard: ${params.portalUrl}`
  ].join('\n');

  const res = await sendEmailMessage({
    to: String(params.to || ''),
    subject: `MenMex Document Ready: ${params.serviceTitle} (${params.referenceNumber})`,
    text,
    html,
    attachments: [
      {
        filename: params.pdfFileName,
        content: params.pdfBuffer,
        contentType: 'application/pdf'
      }
    ],
    logTag: 'SUMMARY_PDF_EMAIL'
  });

  if (res.status === 'sent') {
    return { ...res, message: `Approved PDF sent via email attachment to ${res.sentTo}.` };
  }
  return res;
}

export function buildPasswordResetEmailHtml(params: {
  fullName: string;
  resetUrl: string;
  expiresMinutes: number;
  isTest?: boolean;
  overridePublicUrl?: string;
}): { html: string; text: string; branding: EmailBrandingConfig } {
  const branding = getResolvedEmailBranding(params.overridePublicUrl);

  const html = renderBrandedEmailHtml({
    branding,
    preheader: `Reset your ${branding.senderName} account password (link expires in ${params.expiresMinutes} minutes).`,
    eyebrow: params.isTest ? 'Template Test' : 'Account Security',
    title: params.isTest ? 'Test: Reset Your Password' : 'Reset Your Password',
    subtitle: 'Secure single-use password recovery link',
    badgeText: params.isTest ? 'Email Preview Test' : 'Action Required',
    badgeTone: 'blue',
    greetingName: params.fullName || 'Customer',
    introParagraphs: [
      params.isTest
        ? `This is a live test email from your <strong>${escapeEmailHtml(branding.senderName)}</strong> admin panel confirming that your branded password-reset design, logo, and email delivery settings are properly connected.`
        : `We received a request to reset the password for your <strong>${escapeEmailHtml(branding.senderName)}</strong> account.`,
      `Click the button below to choose a new, secure password:`
    ],
    callout: {
      title: 'Link Expires Soon',
      body: `For your protection, this single-use link expires in <strong>${params.expiresMinutes} minutes</strong>. Never share this link with anyone.`,
      tone: 'amber'
    },
    buttons: [
      { label: 'Reset My Password', url: params.resetUrl, variant: 'primary' }
    ],
    fallbackUrl: {
      label: 'If the button does not work, copy and paste this link into your browser:',
      url: params.resetUrl
    },
    securityNote:
      'If you did not request a password reset, no action is needed — you can safely ignore this email and your existing password will remain unchanged.',
    footerReason: params.isTest
      ? 'Sent as a test from your MenMex Digital Solution Team Admin Dashboard.'
      : 'You received this security email because a password reset was requested for your registered email address.'
  });

  const text = [
    `${branding.senderName.toUpperCase()} — Password Reset`,
    ``,
    `Hello ${params.fullName || 'Customer'},`,
    `Use the link below to reset your password (expires in ${params.expiresMinutes} minutes):`,
    params.resetUrl,
    ``,
    `If you did not request this, simply ignore this message.`
  ].join('\n');

  return { html, text, branding };
}

export async function sendPasswordResetEmail(params: {
  to: string;
  fullName: string;
  resetUrl: string;
  expiresMinutes: number;
  isTest?: boolean;
  overridePublicUrl?: string;
}): Promise<ManualDeliveryEmailResult> {
  const { html, text, branding } = buildPasswordResetEmailHtml(params);
  return sendEmailMessage({
    to: params.to,
    subject: params.isTest
      ? `[TEST] Reset your ${branding.senderName} account password`
      : `Reset your ${branding.senderName} account password`,
    text,
    html,
    logTag: params.isTest ? 'RESET_TEST_EMAIL' : 'RESET_EMAIL'
  });
}

export async function sendVerificationEmail(params: {
  to: string;
  fullName: string;
  verifyUrl: string;
  overridePublicUrl?: string;
}): Promise<ManualDeliveryEmailResult> {
  const branding = getResolvedEmailBranding(params.overridePublicUrl);

  const html = renderBrandedEmailHtml({
    branding,
    preheader: `Confirm your email address for your ${branding.senderName} account.`,
    eyebrow: 'Verify Email',
    title: 'Confirm Your Email Address',
    subtitle: 'Activate full alerts and document delivery notifications',
    badgeText: 'Welcome to MenMex',
    badgeTone: 'blue',
    greetingName: params.fullName || 'Customer',
    introParagraphs: [
      `Thank you for registering with <strong>${escapeEmailHtml(branding.senderName)}</strong>!`,
      `Please verify your email address below so you can receive instant application updates, official certificates, and password reset links without interruption.`
    ],
    buttons: [
      { label: 'Verify My Email', url: params.verifyUrl, variant: 'primary' }
    ],
    fallbackUrl: {
      label: 'If the button does not work, copy and paste this link into your browser:',
      url: params.verifyUrl
    },
    securityNote:
      'If you did not create this account, you can safely ignore this email.',
    footerReason: 'You received this email because an account was registered with this email address.'
  });

  const text = [
    `${branding.senderName.toUpperCase()} — Verify Your Email Address`,
    ``,
    `Hello ${params.fullName || 'Customer'},`,
    `Click the link below to verify your email address:`,
    params.verifyUrl,
    ``,
    `If you did not create this account, simply ignore this message.`
  ].join('\n');

  return sendEmailMessage({
    to: params.to,
    subject: `Verify your ${branding.senderName} email address`,
    text,
    html,
    logTag: 'VERIFY_EMAIL'
  });
}

export async function sendStatusUpdateEmail(params: {
  to: string;
  customerName?: string;
  serviceTitle?: string;
  referenceNumber?: string;
  statusLabel: string;
  subject: string;
  messageBody: string;
  badgeTone?: 'blue' | 'green' | 'amber' | 'navy';
  overridePublicUrl?: string;
}): Promise<ManualDeliveryEmailResult> {
  const branding = getResolvedEmailBranding(params.overridePublicUrl);
  const safeBodyLines = String(params.messageBody || '')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trimEnd());

  // Build paragraph blocks while preserving blank-line spacing
  const introParagraphs: string[] = [];
  let buffer: string[] = [];
  for (const line of safeBodyLines) {
    if (!line.trim()) {
      if (buffer.length > 0) {
        introParagraphs.push(buffer.map((l) => escapeEmailHtml(l)).join('<br />'));
        buffer = [];
      }
    } else {
      buffer.push(line);
    }
  }
  if (buffer.length > 0) {
    introParagraphs.push(buffer.map((l) => escapeEmailHtml(l)).join('<br />'));
  }

  const detailRows: { label: string; value: string; monospace?: boolean }[] = [];
  if (params.serviceTitle) detailRows.push({ label: 'Service', value: params.serviceTitle });
  if (params.referenceNumber) detailRows.push({ label: 'Reference', value: params.referenceNumber, monospace: true });
  detailRows.push({ label: 'Status', value: params.statusLabel });

  const portalUrl = `${branding.publicAppUrl.replace(/\/$/, '')}/?view=student-portal`;
  const cleanSubject = String(params.subject || '').trim() || `Application Update — ${params.statusLabel}`;

  const html = renderBrandedEmailHtml({
    branding,
    preheader: `${params.statusLabel}: ${params.serviceTitle || 'Your application update'}`,
    eyebrow: 'Application Update',
    title: params.statusLabel,
    subtitle: params.serviceTitle || 'MENMEX DIGITAL SOLUTION TEAM',
    badgeText: params.statusLabel,
    badgeTone: params.badgeTone || 'blue',
    greetingName: '',
    introParagraphs,
    detailRows,
    buttons: [{ label: 'Open My Portal', url: portalUrl, variant: 'primary' }],
    securityNote:
      'If you have any questions about this update, simply reply to this email or contact us on WhatsApp.',
    footerReason: 'You received this email because of an active application with MENMEX DIGITAL SOLUTION TEAM.'
  });

  return sendEmailMessage({
    to: params.to,
    subject: cleanSubject,
    text: params.messageBody,
    html,
    logTag: 'STATUS_UPDATE_EMAIL'
  });
}
