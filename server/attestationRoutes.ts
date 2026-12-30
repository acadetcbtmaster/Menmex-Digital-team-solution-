import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import { AttestationRepository } from './attestationDb.ts';
import {
  AuthenticatedRequest,
  clearSessionCookie,
  hashPassword,
  requireAdmin,
  requireAuth,
  requirePermission,
  requireStudent,
  setSessionCookie,
  signSessionToken,
  verifyPassword
} from './attestationAuth.ts';
import { generateAttestationPdfBuffer } from './pdfGenerator.ts';
import type { PasswordResetStore } from './passwordResetStore.ts';
import {
  getResolvedEmailBranding,
  sendAttestationApprovedPdfEmail,
  sendPasswordResetEmail,
  sendVerificationEmail
} from './emailService.ts';
import { formatWhatsAppForStorage, isValidWhatsAppNumber } from '../src/utils/whatsapp.ts';
import {
  AttestationApplicationRecord,
  DocumentAvailabilityStatus,
  RelationshipType,
  ValidationCheckItem,
  ValidationReport
} from '../src/types/attestation.ts';

function sanitizeText(val: unknown, maxLen = 250): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/[^0-9]/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function isSafeProfilePhoto(url: string): boolean {
  if (!url) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    return url.length <= 2_500_000;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function stripSensitiveUser(user: any) {
  const { passwordHash: _pw, emailVerificationToken: _tok, ...safe } = user;
  return safe;
}

export function validateAttestationSubmission(
  app: {
    institutionName: string;
    recipientDesignation: string;
    institutionAddress: string;
    institutionCity: string;
    institutionState: string;
    studentFullName: string;
    registrationNumber: string;
    parentFullName: string;
    relationshipType: string;
    parentPhone: string;
    parentAddress: string;
    declarationConfirmed: boolean;
  },
  paymentVerified: boolean
): ValidationReport {
  const checks: ValidationCheckItem[] = [];

  checks.push({
    field: 'payment',
    label: 'Server-side payment verification',
    passed: paymentVerified,
    message: paymentVerified
      ? 'Payment confirmed and verified against gateway records.'
      : 'Payment has not been verified on the server.'
  });

  const requiredFields: { key: keyof typeof app; label: string }[] = [
    { key: 'institutionName', label: 'Institution name' },
    { key: 'recipientDesignation', label: 'Recipient designation' },
    { key: 'institutionAddress', label: 'Institution address' },
    { key: 'institutionCity', label: 'Institution city' },
    { key: 'institutionState', label: 'Institution state' },
    { key: 'studentFullName', label: 'Student full name' },
    { key: 'registrationNumber', label: 'Registration number' },
    { key: 'parentFullName', label: 'Parent/Guardian full name' },
    { key: 'parentPhone', label: 'Parent/Guardian phone number' },
    { key: 'parentAddress', label: 'Parent/Guardian residential address' }
  ];

  const missing = requiredFields.filter(f => !String(app[f.key] || '').trim());
  checks.push({
    field: 'requiredFields',
    label: 'Required application fields',
    passed: missing.length === 0,
    message:
      missing.length === 0
        ? 'All required institution, student, and parent/guardian fields are complete.'
        : `Missing required fields: ${missing.map(m => m.label).join(', ')}.`
  });

  const validPhone = isValidPhone(app.parentPhone);
  checks.push({
    field: 'parentPhone',
    label: 'Parent/Guardian phone number format',
    passed: validPhone,
    message: validPhone
      ? 'Phone number format verified (10–15 digits).'
      : 'Enter a valid phone number containing 10 to 15 digits.'
  });

  const regValid = /^[A-Za-z0-9/\-]{4,35}$/.test(app.registrationNumber.trim());
  checks.push({
    field: 'registrationNumber',
    label: 'Registration number consistency',
    passed: regValid,
    message: regValid
      ? 'Registration number structure is valid.'
      : 'Registration number must be 4–35 alphanumeric characters.'
  });

  const validRel = ['Biological Father', 'Biological Mother', 'Guardian'].includes(app.relationshipType);
  checks.push({
    field: 'relationshipType',
    label: 'Relationship wording validation',
    passed: validRel,
    message: validRel
      ? `Relationship confirmed as "${app.relationshipType}".`
      : 'Select Biological Father, Biological Mother, or Guardian.'
  });

  const namesDistinctCheck = app.parentFullName.trim().length >= 3 && app.studentFullName.trim().length >= 3;
  checks.push({
    field: 'consistency',
    label: 'Name & declaration consistency',
    passed: namesDistinctCheck && Boolean(app.declarationConfirmed),
    message:
      namesDistinctCheck && app.declarationConfirmed
        ? 'Student and parent/guardian names and attestation declaration confirmed.'
        : 'Confirm accuracy and ensure both student and parent/guardian full names are complete.'
  });

  const isValid = checks.every(c => c.passed);
  return {
    isValid,
    checkedAt: new Date().toISOString(),
    checks,
    summary: isValid
      ? 'Automatic validation passed. Application queued for processing.'
      : 'Automatic validation found items requiring attention before review.'
  };
}

function getBaseUrl(req: Request): string {
  if (process.env.APP_URL && /^https?:\/\//.test(process.env.APP_URL)) {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

// Lightweight per-IP rate limit for forgot-password / resend-verification (prevents bot abuse)
const authEmailRateMap = new Map<string, number[]>();
function isAuthEmailRateLimited(ipKey: string, maxRequests = 12, windowMs = 5 * 60 * 1000): boolean {
  const now = Date.now();
  const prev = (authEmailRateMap.get(ipKey) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    authEmailRateMap.set(ipKey, prev);
    return true;
  }
  prev.push(now);
  authEmailRateMap.set(ipKey, prev);
  if (authEmailRateMap.size > 2000) {
    const oldestKey = authEmailRateMap.keys().next().value;
    if (oldestKey) authEmailRateMap.delete(oldestKey);
  }
  return false;
}

export function registerAttestationRoutes(
  app: Express,
  repo: AttestationRepository,
  notifyAdminHook?: (
    subject: string,
    fullName: string,
    phone: string,
    email: string,
    message: string,
    meta?: {
      dedupeKey?: string;
      referenceNumber?: string;
      serviceTitle?: string;
      categoryName?: string;
      submittedAt?: string;
    }
  ) => Promise<void>,
  onExtraPaystackSuccess?: (reference: string, eventData: any) => Promise<void>,
  passwordResetStore?: PasswordResetStore
) {
  let isProcessingAutoApprove = false;

  const approveAndDeliverAttestation = async (
    appRecord: AttestationApplicationRecord,
    options: {
      reviewerId: string;
      reviewerName: string;
      reviewerRole?: string;
      reviewerCode?: string;
      notes?: string;
      autoApproved?: boolean;
      sendEmail?: boolean;
      portalBaseUrl?: string;
    }
  ) => {
    const now = new Date().toISOString();
    const isAuto = Boolean(options.autoApproved);
    const shouldSendEmail = Boolean(options.sendEmail);
    const completedRole = options.reviewerRole || (isAuto ? 'Automated System' : 'Admin');
    const completedCode = options.reviewerCode || (isAuto ? 'SYSTEM-AUTO' : '');
    const hasStarter = Boolean(appRecord.startedByAdminId || appRecord.startedByAdminName);

    // Clear autoApproveDueAt immediately so concurrent ticks never double-approve
    const approvedApp = await repo.updateApplication(appRecord.id, {
      status: 'Approved',
      reviewedAt: now,
      approvedAt: now,
      autoApproveDueAt: null,
      autoApproved: isAuto,
      correctionNote: null,
      rejectionReason: null,
      ...(hasStarter
        ? {}
        : isAuto
        ? {}
        : {
            startedByAdminId: options.reviewerId,
            startedByAdminName: options.reviewerName,
            startedByAdminRole: completedRole,
            startedByAdminCode: completedCode,
            startedAt: now
          }),
      completedByAdminId: options.reviewerId,
      completedByAdminName: options.reviewerName,
      completedByAdminRole: completedRole,
      completedByAdminCode: completedCode,
      completedAt: now,
      ...(shouldSendEmail ? { autoEmailStatus: 'pending', autoEmailError: null } : {})
    });

    const version = await repo.getNextDocumentVersion(appRecord.id);
    const docReference = `DOC-${appRecord.referenceNumber}-V${version}`;
    const { buffer, sha256Checksum } = await generateAttestationPdfBuffer(approvedApp || appRecord, {
      documentReference: docReference,
      version
    });

    const fileName = `${appRecord.referenceNumber}-Attestation-v${version}.pdf`;
    const docSummary = await repo.saveGeneratedDocument({
      id: `doc-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      applicationId: appRecord.id,
      documentReference: docReference,
      version,
      fileName,
      mimeType: 'application/pdf',
      pdfBase64: buffer.toString('base64'),
      sha256Checksum,
      generatedBy: options.reviewerName,
      createdAt: now
    });

    let emailUpdate: Partial<AttestationApplicationRecord> = {};
    let emailMessage = '';

    if (shouldSendEmail) {
      const recipientEmail = (approvedApp?.studentEmail || appRecord.studentEmail || '').trim();
      const branding = getResolvedEmailBranding(options.portalBaseUrl);
      const portalUrl = `${branding.publicAppUrl.replace(/\/$/, '')}/?view=student-portal`;

      if (recipientEmail && isValidEmail(recipientEmail)) {
        try {
          const emailRes = await sendAttestationApprovedPdfEmail({
            to: recipientEmail,
            studentName: approvedApp?.studentFullName || appRecord.studentFullName,
            institutionName: approvedApp?.institutionName || appRecord.institutionName,
            referenceNumber: appRecord.referenceNumber,
            documentReference: docReference,
            fileName,
            portalUrl,
            pdfBuffer: buffer
          });
          emailUpdate = {
            autoEmailStatus: emailRes.status,
            autoEmailRecipient: recipientEmail,
            autoEmailSentAt: emailRes.status === 'sent' ? new Date().toISOString() : null,
            autoEmailError: emailRes.status === 'sent' ? null : (emailRes.error || emailRes.message || null)
          };
          emailMessage = emailRes.message || '';
        } catch (err: any) {
          emailUpdate = {
            autoEmailStatus: 'failed',
            autoEmailRecipient: recipientEmail,
            autoEmailSentAt: null,
            autoEmailError: String(err?.message || 'Email delivery failed').slice(0, 300)
          };
          emailMessage = emailUpdate.autoEmailError || 'Email delivery failed';
        }
      } else {
        emailUpdate = {
          autoEmailStatus: 'failed',
          autoEmailRecipient: recipientEmail || null,
          autoEmailSentAt: null,
          autoEmailError: 'No valid student email address available for delivery.'
        };
        emailMessage = 'No valid student email address available for delivery.';
      }
    }

    const finalApp = await repo.updateApplication(appRecord.id, {
      status: 'Document Ready',
      autoApproveDueAt: null,
      ...emailUpdate
    });

    await repo.addReview({
      id: `rev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      applicationId: appRecord.id,
      reviewerId: options.reviewerId,
      reviewerName: options.reviewerName,
      action: 'approved',
      reason: isAuto
        ? 'Automatically approved and scheduled for email delivery'
        : 'Approved for official document generation',
      notes:
        options.notes ||
        (isAuto
          ? `Auto-approved after configured delay.${emailMessage ? ` ${emailMessage}` : ''}`
          : 'Verified and approved.'),
      createdAt: now
    });

    await repo.addAuditLog({
      id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      applicationId: appRecord.id,
      userId: isAuto ? appRecord.userId : options.reviewerId,
      actorRole: isAuto ? 'system' : 'admin',
      action: isAuto ? 'application_auto_approved_pdf_emailed' : 'application_approved_pdf_generated',
      details: {
        documentReference: docReference,
        version,
        sha256Checksum,
        autoApproved: isAuto,
        ...(shouldSendEmail
          ? {
              emailStatus: emailUpdate.autoEmailStatus,
              emailRecipient: emailUpdate.autoEmailRecipient,
              emailError: emailUpdate.autoEmailError || null
            }
          : {})
      },
      createdAt: now
    });

    return { finalApp, docSummary, version, docReference, emailStatus: emailUpdate.autoEmailStatus || null, emailMessage };
  };

  const runDueAutoApproveSweep = async () => {
    if (isProcessingAutoApprove) return;
    isProcessingAutoApprove = true;
    try {
      const dueApps = await repo.listDueAutoApproveApplications(new Date().toISOString());
      for (const dueApp of dueApps) {
        try {
          console.log(`[ATTESTATION AUTO-DELIVERY] Approving & emailing ${dueApp.referenceNumber}...`);
          await approveAndDeliverAttestation(dueApp, {
            reviewerId: 'system-auto-delivery',
            reviewerName: 'Auto-Approval Scheduler',
            reviewerRole: 'Automated System',
            reviewerCode: 'SYSTEM-AUTO',
            autoApproved: true,
            sendEmail: true
          });
        } catch (err: any) {
          console.error(`[ATTESTATION AUTO-DELIVERY] Failed for ${dueApp.referenceNumber}:`, err?.message || err);
        }
      }
    } catch (err: any) {
      console.warn('[ATTESTATION AUTO-DELIVERY] Sweep error:', err?.message || err);
    } finally {
      isProcessingAutoApprove = false;
    }
  };

  // Persistent background sweep (survives restarts because due timestamps live in DB)
  const autoApproveTimer = setInterval(() => {
    void runDueAutoApproveSweep();
  }, 15_000);
  if (typeof autoApproveTimer.unref === 'function') {
    autoApproveTimer.unref();
  }

  // Run an initial sweep shortly after boot to catch anything that became due during a restart
  const bootSweepTimer = setTimeout(() => {
    void runDueAutoApproveSweep();
  }, 5_000);
  if (typeof bootSweepTimer.unref === 'function') {
    bootSweepTimer.unref();
  }

  // ==================== PUBLIC SERVICE CONFIG ====================

  app.get('/api/attestation/service', async (_req, res) => {
    try {
      const service = await repo.getAttestationService();
      const paystackConfigured = Boolean(
        process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_SECRET_KEY.trim().length > 8
      );
      res.json({
        success: true,
        service,
        gateway: {
          provider: 'paystack',
          name: 'Paystack (Nigeria)',
          configured: paystackConfigured,
          publicKey: process.env.PAYSTACK_PUBLIC_KEY || ''
        }
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Unable to load service configuration.' });
    }
  });

  app.get('/api/document-services/catalog', async (_req, res) => {
    try {
      const [categories, services] = await Promise.all([
        repo.listDocumentCategories(false),
        repo.listDocumentServices(false)
      ]);
      const paystackConfigured = Boolean(
        process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_SECRET_KEY.trim().length > 8
      );
      res.json({
        success: true,
        categories,
        services,
        gateway: {
          provider: 'paystack',
          name: 'Paystack (Nigeria)',
          configured: paystackConfigured,
          publicKey: process.env.PAYSTACK_PUBLIC_KEY || ''
        }
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Unable to load document catalog.' });
    }
  });

  // ==================== STUDENT AUTH & PROFILE ====================

  app.post('/api/student/register', async (req: Request, res: Response) => {
    try {
      const fullName = sanitizeText(req.body?.fullName, 120);
      const email = sanitizeText(req.body?.email, 160).toLowerCase();
      const phoneNumber = sanitizeText(req.body?.phoneNumber, 30);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const passwordConfirmation = typeof req.body?.passwordConfirmation === 'string' ? req.body.passwordConfirmation : '';

      if (!fullName || fullName.length < 3) {
        return res.status(400).json({ success: false, message: 'Please provide your full name.' });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
      }
      if (!isValidPhone(phoneNumber)) {
        return res.status(400).json({ success: false, message: 'Please provide a valid phone number (10–15 digits).' });
      }
      if (password.length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
      }
      if (password !== passwordConfirmation) {
        return res.status(400).json({ success: false, message: 'Password and password confirmation do not match.' });
      }

      const existing = await repo.findUserByEmail(email);
      if (existing) {
        return res.status(409).json({ success: false, message: 'An account with this email address already exists.' });
      }

      const now = new Date().toISOString();
      const verifyToken = crypto.randomBytes(24).toString('hex');
      const userId = `usr-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

      const created = await repo.createUser({
        id: userId,
        fullName,
        email,
        phoneNumber,
        passwordHash: hashPassword(password),
        emailVerified: false,
        emailVerificationToken: verifyToken,
        profilePhotoUrl: '',
        role: 'student',
        createdAt: now,
        updatedAt: now
      });

      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: created.id,
        actorRole: 'student',
        action: 'student_registered',
        details: { email: created.email },
        createdAt: now
      });

      const token = signSessionToken({
        userId: created.id,
        role: 'student',
        name: created.fullName,
        email: created.email
      });
      setSessionCookie(res, token);

      // Automatically send branded email verification link (non-blocking if mail server is unconfigured)
      const reqOrigin = getBaseUrl(req);
      const branding = getResolvedEmailBranding(reqOrigin);
      const verifyBase = branding.publicAppUrl || reqOrigin;
      const verifyUrl = `${verifyBase}/?verify_email_token=${encodeURIComponent(verifyToken)}`;
      const verifyEmailRes = await sendVerificationEmail({
        to: created.email,
        fullName: created.fullName,
        verifyUrl,
        overridePublicUrl: reqOrigin
      }).catch((err) => {
        console.error('[REGISTER_VERIFY_EMAIL_ERR]', err?.message || err);
        return { status: 'failed' as const, sentTo: created.email, message: 'Email send failed.' };
      });

      res.status(201).json({
        success: true,
        message:
          verifyEmailRes.status === 'sent'
            ? 'Account created! A verification link has been sent to your email address.'
            : 'Student account created successfully.',
        token,
        verificationRequired: true,
        verificationToken: verifyToken,
        verificationEmailStatus: verifyEmailRes.status,
        user: stripSensitiveUser(created)
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Registration failed.' });
    }
  });

  app.post('/api/student/login', async (req: Request, res: Response) => {
    try {
      const email = sanitizeText(req.body?.email, 160).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        return res.status(400).json({ success: false, message: 'Email and password are required.' });
      }

      const user = await repo.findUserByEmail(email);
      if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ success: false, message: 'Invalid email address or password.' });
      }

      const token = signSessionToken({
        userId: user.id,
        role: user.role,
        name: user.fullName,
        email: user.email
      });
      setSessionCookie(res, token);

      res.json({
        success: true,
        token,
        user: stripSensitiveUser(user)
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Sign in failed.' });
    }
  });

  app.post('/api/student/logout', (_req: Request, res: Response) => {
    clearSessionCookie(res);
    res.json({ success: true, message: 'Signed out.' });
  });

  app.post('/api/student/forgot-password', async (req: Request, res: Response) => {
    let stage = 'validate';
    try {
      const clientIp =
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.socket?.remoteAddress ||
        'unknown';
      if (isAuthEmailRateLimited(`fp:${clientIp}`, 12, 5 * 60 * 1000)) {
        return res.status(429).json({
          success: false,
          code: 'RATE_LIMITED',
          message: 'Too many reset attempts. Please wait a few minutes and try again.'
        });
      }

      const email = sanitizeText(req.body?.email, 160).toLowerCase();
      if (!email || !isValidEmail(email)) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_EMAIL',
          message: 'Please enter a valid email address.'
        });
      }
      if (!passwordResetStore) {
        return res.status(503).json({
          success: false,
          code: 'SERVICE_UNAVAILABLE',
          message: 'Password reset service is temporarily unavailable.'
        });
      }

      // Immediately verify that this email is registered in the database BEFORE creating a token or sending mail
      stage = 'lookup_user';
      const user = await repo.findUserByEmail(email);
      if (!user) {
        return res.status(404).json({
          success: false,
          code: 'EMAIL_NOT_FOUND',
          message: 'Incorrect email. This email address is not registered.'
        });
      }

      stage = 'create_token';
      const reqOrigin = getBaseUrl(req);
      const branding = getResolvedEmailBranding(reqOrigin);
      const { rawToken, expiresMinutes } = await passwordResetStore.createToken({
        userId: user.id,
        email: user.email,
        ttlMinutes: branding.resetLinkExpiryMinutes
      });
      const baseUrl = branding.publicAppUrl || reqOrigin;
      const resetUrl = `${baseUrl}/?reset_token=${encodeURIComponent(rawToken)}`;

      stage = 'send_email';
      const emailRes = await sendPasswordResetEmail({
        to: user.email,
        fullName: user.fullName,
        resetUrl,
        expiresMinutes,
        overridePublicUrl: reqOrigin
      });

      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: user.id,
        actorRole: 'student',
        action: 'password_reset_requested',
        details: { email: user.email, deliveryStatus: emailRes.status },
        createdAt: new Date().toISOString()
      }).catch(() => {});

      if (emailRes.status === 'sent') {
        return res.json({
          success: true,
          status: 'sent',
          message: `A password reset link has been sent to ${user.email}. Please check your inbox and spam folder.`
        });
      }

      if (emailRes.status === 'logged') {
        return res.status(503).json({
          success: false,
          status: 'not_configured',
          code: 'EMAIL_NOT_CONFIGURED',
          message:
            'Email delivery is not configured on the server yet. The administrator must add RESEND_API_KEY and EMAIL_FROM in Render Environment Variables to send reset emails.'
        });
      }

      return res.status(502).json({
        success: false,
        status: 'failed',
        code: 'EMAIL_SEND_FAILED',
        message:
          'We found your account, but the email server could not send the reset link right now. Please try again shortly or contact support.'
      });
    } catch (err: any) {
      const errCode = err?.code ? ` (${err.code})` : '';
      console.error(`[FORGOT_PASSWORD_ERR][stage=${stage}]${errCode}`, err?.message || err);
      return res.status(500).json({
        success: false,
        stage,
        message:
          stage === 'create_token'
            ? 'Could not create a password reset link right now. Please try again in a moment.'
            : 'Unable to process password reset request right now. Please try again.'
      });
    }
  });

  app.post('/api/student/resend-verification', requireStudent, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const clientIp =
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.socket?.remoteAddress ||
        'unknown';
      if (isAuthEmailRateLimited(`rv:${clientIp}:${req.auth?.userId || ''}`, 6, 5 * 60 * 1000)) {
        return res.status(429).json({
          success: false,
          message: 'Please wait a few minutes before requesting another verification email.'
        });
      }

      const user = await repo.ensureCustomerUser(req.auth!);
      if (!user) {
        return res.status(404).json({ success: false, message: 'Account not found.' });
      }
      if (user.emailVerified) {
        return res.json({ success: true, status: 'already_verified', message: 'Your email address is already verified.' });
      }

      const verifyToken = crypto.randomBytes(24).toString('hex');
      await repo.updateUserProfile(user.id, { emailVerificationToken: verifyToken });

      const reqOrigin = getBaseUrl(req);
      const branding = getResolvedEmailBranding(reqOrigin);
      const verifyBase = branding.publicAppUrl || reqOrigin;
      const verifyUrl = `${verifyBase}/?verify_email_token=${encodeURIComponent(verifyToken)}`;

      const emailRes = await sendVerificationEmail({
        to: user.email,
        fullName: user.fullName,
        verifyUrl,
        overridePublicUrl: reqOrigin
      });

      if (emailRes.status === 'sent') {
        return res.json({
          success: true,
          status: 'sent',
          message: `Verification email sent to ${user.email}. Please check your inbox and spam folder.`
        });
      }
      if (emailRes.status === 'logged') {
        return res.status(503).json({
          success: false,
          status: 'not_configured',
          message:
            'Email delivery is not configured on the server yet (RESEND_API_KEY and EMAIL_FROM are required on Render).'
        });
      }
      return res.status(502).json({
        success: false,
        status: 'failed',
        message: 'Could not send verification email right now. Please try again shortly.'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Unable to send verification email.' });
    }
  });

  app.post('/api/student/reset-password', async (req: Request, res: Response) => {
    try {
      const token = sanitizeText(req.body?.token, 200);
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      const confirmPassword =
        typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : newPassword;

      if (!token) {
        return res.status(400).json({ success: false, message: 'Reset token is missing or invalid.' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
      }
      if (newPassword !== confirmPassword) {
        return res.status(400).json({ success: false, message: 'Passwords do not match.' });
      }
      if (!passwordResetStore) {
        return res.status(503).json({ success: false, message: 'Password reset service is temporarily unavailable.' });
      }

      const consumed = await passwordResetStore.consumeValidToken(token);
      if (!consumed) {
        return res.status(400).json({
          success: false,
          message: 'This password reset link is invalid or has expired. Please request a new one.'
        });
      }

      const updated = await repo.updateUserPassword(consumed.userId, hashPassword(newPassword));
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Account not found.' });
      }

      await passwordResetStore.invalidateOpenTokensForUser(consumed.userId);
      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: consumed.userId,
        actorRole: 'student',
        action: 'password_reset_completed',
        details: { email: consumed.email },
        createdAt: new Date().toISOString()
      });

      return res.json({
        success: true,
        message: 'Your password has been updated successfully. You can now sign in with your new password.'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Unable to reset password.' });
    }
  });

  app.post('/api/student/verify-email', async (req: Request, res: Response) => {
    try {
      const token = sanitizeText(req.body?.token, 128);
      if (!token) {
        return res.status(400).json({ success: false, message: 'Verification token is required.' });
      }
      const user = await repo.findUserByVerificationToken(token);
      if (!user) {
        return res.status(404).json({ success: false, message: 'Verification token is invalid or expired.' });
      }
      const updated = await repo.updateUserProfile(user.id, {
        emailVerified: true,
        emailVerificationToken: null
      });
      res.json({
        success: true,
        message: 'Email address verified.',
        user: updated ? stripSensitiveUser(updated) : null
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Verification failed.' });
    }
  });

  app.get('/api/student/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (req.auth?.role === 'admin' && req.auth.userId === 'admin') {
        return res.json({
          success: true,
          user: {
            id: 'admin',
            fullName: req.auth.name,
            email: req.auth.email,
            phoneNumber: '07053157243',
            emailVerified: true,
            role: 'admin'
          }
        });
      }
      const user = await repo.ensureCustomerUser(req.auth!);
      if (!user) {
        return res.status(404).json({ success: false, code: 'SESSION_EXPIRED', message: 'Profile not found.' });
      }
      res.json({ success: true, user: stripSensitiveUser(user) });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Unable to load profile.' });
    }
  });

  app.put('/api/student/profile', requireStudent, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const fullName = sanitizeText(req.body?.fullName, 120);
      const phoneNumber = sanitizeText(req.body?.phoneNumber, 30);
      const profilePhotoUrl = typeof req.body?.profilePhotoUrl === 'string' ? req.body.profilePhotoUrl.trim() : undefined;

      if (fullName && fullName.length < 3) {
        return res.status(400).json({ success: false, message: 'Full name must be at least 3 characters.' });
      }
      if (phoneNumber && !isValidPhone(phoneNumber)) {
        return res.status(400).json({ success: false, message: 'Phone number must be 10–15 digits.' });
      }
      if (profilePhotoUrl !== undefined && !isSafeProfilePhoto(profilePhotoUrl)) {
        return res.status(400).json({ success: false, message: 'Invalid or oversized profile photo format.' });
      }

      const updated = await repo.updateUserProfile(req.auth!.userId, {
        ...(fullName ? { fullName } : {}),
        ...(phoneNumber ? { phoneNumber } : {}),
        ...(profilePhotoUrl !== undefined ? { profilePhotoUrl } : {})
      });
      if (!updated) {
        return res.status(404).json({ success: false, message: 'User profile not found.' });
      }

      res.json({
        success: true,
        message: 'Profile updated successfully.',
        user: stripSensitiveUser(updated)
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to update profile.' });
    }
  });

  // ==================== PAYSTACK PAYMENTS ====================

  app.post('/api/attestation/payments/initialize', requireStudent, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
      if (!secretKey) {
        return res.status(503).json({
          success: false,
          code: 'GATEWAY_NOT_CONFIGURED',
          message:
            'Paystack payment gateway keys (PAYSTACK_SECRET_KEY and PAYSTACK_PUBLIC_KEY) are not configured on the server yet. Please configure them in Render Environment Variables.'
        });
      }

      const user = await repo.ensureCustomerUser(req.auth!);
      if (!user) {
        return res.status(401).json({
          success: false,
          code: 'SESSION_EXPIRED',
          message: 'Student session expired or profile not found. Please sign out and sign in again.'
        });
      }

      const service = await repo.getAttestationService();
      if (!service.isActive) {
        return res.status(400).json({ success: false, message: 'Attestation service is currently paused by administrator.' });
      }

      const paystackEmail =
        user.email && !user.email.endsWith('.internal')
          ? user.email
          : (req.auth!.email && req.auth!.email.includes('@') ? req.auth!.email : 'payments@menmexdigital.com');

      const amountNgn = Math.max(100, Number(service.feeNgn || 5000));
      const amountKobo = amountNgn * 100;
      const reference = `PAY-ATT-${new Date().getFullYear()}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const paymentId = `pay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const now = new Date().toISOString();

      await repo.createPayment({
        id: paymentId,
        userId: user.id,
        serviceId: service.id,
        reference,
        gateway: 'paystack',
        amountKobo,
        amountNgn,
        currency: 'NGN',
        status: 'pending',
        gatewayResponse: null,
        verifiedAt: null,
        createdAt: now
      });

      const callbackUrl = `${getBaseUrl(req)}/?attestation_payment_ref=${encodeURIComponent(reference)}`;

      const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: paystackEmail,
          amount: amountKobo,
          currency: 'NGN',
          reference,
          callback_url: callbackUrl,
          metadata: {
            userId: user.id,
            serviceId: service.id,
            serviceTitle: service.title,
            studentName: user.fullName
          }
        })
      });

      const paystackJson = (await paystackRes.json()) as any;
      if (!paystackRes.ok || !paystackJson?.status || !paystackJson?.data?.authorization_url) {
        await repo.updatePaymentStatus(paymentId, 'failed', paystackJson || { error: 'Initialize failed' });
        return res.status(502).json({
          success: false,
          message: paystackJson?.message || 'Unable to initialize Paystack transaction.'
        });
      }

      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: user.id,
        actorRole: 'student',
        action: 'payment_initialized',
        details: { reference, amountNgn, gateway: 'paystack' },
        createdAt: now
      });

      res.json({
        success: true,
        reference,
        amountNgn,
        amountKobo,
        authorizationUrl: paystackJson.data.authorization_url,
        accessCode: paystackJson.data.access_code,
        publicKey: process.env.PAYSTACK_PUBLIC_KEY || ''
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Payment initialization failed.' });
    }
  });

  app.post('/api/attestation/payments/verify', requireStudent, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
      if (!secretKey) {
        return res.status(503).json({
          success: false,
          message: 'Paystack verification secret key is not configured on the server.'
        });
      }

      const reference = sanitizeText(req.body?.reference, 100);
      if (!reference) {
        return res.status(400).json({ success: false, message: 'Payment reference is required.' });
      }

      const payment = await repo.findPaymentByReference(reference);
      if (!payment) {
        return res.status(404).json({ success: false, message: 'Payment reference not found in our records.' });
      }
      if (payment.userId !== req.auth!.userId && req.auth!.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'You are not authorized to verify this payment.' });
      }

      // Idempotent guard: if already verified, return the existing unlocked application (never create duplicates)
      if (payment.status === 'verified') {
        const existingApp = await repo.findApplicationByPaymentId(payment.id);
        return res.json({
          success: true,
          message: 'Payment already verified.',
          payment,
          application: existingApp
        });
      }

      const verifyRes = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secretKey}`
          }
        }
      );

      const verifyJson = (await verifyRes.json()) as any;
      const txData = verifyJson?.data;
      const gatewayStatus = String(txData?.status || '').toLowerCase();

      if (verifyRes.ok && verifyJson?.status === true && gatewayStatus === 'success') {
        const amountValid = Number(txData?.amount || 0) >= payment.amountKobo;
        const currencyValid = String(txData?.currency || '').toUpperCase() === 'NGN';
        const refMatches = txData?.reference === payment.reference;

        if (!amountValid || !currencyValid || !refMatches) {
          await repo.updatePaymentStatus(payment.id, 'failed', {
            verificationMethod: 'paystack_api',
            mismatch: true,
            gatewayStatus,
            gatewayResponse: 'Amount, currency, or reference mismatch.'
          });
          return res.status(400).json({
            success: false,
            message: 'Transaction amount or currency mismatch detected during Paystack verification.'
          });
        }

        const updatedPayment = await repo.updatePaymentStatus(payment.id, 'verified', {
          verificationMethod: 'paystack_api',
          paystackId: txData.id,
          channel: txData.channel,
          paidAt: txData.paid_at,
          gatewayStatus: txData.status,
          gatewayResponse: txData.gateway_response
        });

        const unlockedApp = await ensureApplicationCreatedForPayment(repo, payment.id, payment.userId, payment.serviceId);

        return res.json({
          success: true,
          message: 'Payment verified successfully. Attestation application form unlocked.',
          payment: updatedPayment,
          application: unlockedApp
        });
      }

      const explicitlyFailed = gatewayStatus === 'failed' || gatewayStatus === 'reversed';
      if (explicitlyFailed) {
        const failedPayment = await repo.updatePaymentStatus(payment.id, 'failed', {
          verificationMethod: 'paystack_api',
          gatewayStatus,
          gatewayResponse: txData?.gateway_response || verifyJson?.message || 'Transaction failed on Paystack.'
        });
        return res.status(400).json({
          success: false,
          payment: failedPayment,
          message: txData?.gateway_response || verifyJson?.message || 'Payment failed on Paystack.'
        });
      }

      // Preserve pending status for abandoned / ongoing / processing / awaiting transfer settlement
      const pendingPayment = await repo.updatePaymentStatus(payment.id, 'pending', {
        verificationMethod: 'paystack_api',
        gatewayStatus: gatewayStatus || 'pending',
        gatewayResponse:
          txData?.gateway_response ||
          verifyJson?.message ||
          'Transaction is awaiting payment completion or settlement on Paystack.'
      });
      return res.status(202).json({
        success: false,
        pending: true,
        gatewayStatus: gatewayStatus || 'pending',
        payment: pendingPayment,
        message:
          gatewayStatus === 'abandoned'
            ? 'Checkout was not completed yet. Complete payment via Paystack or wait a moment if you transferred, then click Verify Payment again.'
            : txData?.gateway_response ||
              'Payment is still awaiting confirmation on Paystack (bank transfers can take 10–30 seconds). Please click Verify Payment again shortly.'
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Server-side payment verification error.' });
    }
  });

  app.post('/api/webhooks/paystack', async (req: Request, res: Response) => {
    try {
      const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
      if (!secretKey) return res.status(503).send('Gateway unconfigured');

      const signature = req.headers['x-paystack-signature'] as string | undefined;
      const rawBody = (req as any).rawBody || JSON.stringify(req.body);
      const expected = crypto.createHmac('sha512', secretKey).update(rawBody).digest('hex');

      if (!signature || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
        return res.status(401).send('Invalid signature');
      }

      const event = req.body;
      if (event?.event === 'charge.success' && event?.data?.reference) {
        const ref = String(event.data.reference);
        const payment = await repo.findPaymentByReference(ref);
        if (payment && payment.status !== 'verified' && Number(event.data.amount || 0) >= payment.amountKobo) {
          await repo.updatePaymentStatus(payment.id, 'verified', event.data);
          await ensureApplicationCreatedForPayment(repo, payment.id, payment.userId, payment.serviceId);
        } else if (onExtraPaystackSuccess) {
          await onExtraPaystackSuccess(ref, event.data);
        }
      }
      res.status(200).json({ received: true });
    } catch (err) {
      console.error('[PAYSTACK WEBHOOK] Error:', err);
      res.status(500).send('Webhook error');
    }
  });

  app.get('/api/student/payments', requireStudent, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const payments = await repo.listPaymentsByUser(req.auth!.userId);
      res.json({ success: true, payments });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to fetch payments.' });
    }
  });

  // ==================== STUDENT APPLICATIONS & PDF DOWNLOAD ====================

  app.get('/api/student/applications', requireStudent, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const applications = await repo.listApplicationsByUser(req.auth!.userId);
      res.json({ success: true, applications });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to fetch applications.' });
    }
  });

  app.get('/api/student/applications/:id', requireStudent, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const appRecord = await repo.findApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      if (appRecord.userId !== req.auth!.userId && req.auth!.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
      const reviews = await repo.listReviewsByApplication(appRecord.id);
      const documents = await repo.listDocumentVersions(appRecord.id);
      res.json({ success: true, application: appRecord, reviews, documents });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to load application.' });
    }
  });

  app.put('/api/student/applications/:id', requireStudent, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const existing = await repo.findApplicationById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      if (existing.userId !== req.auth!.userId) {
        return res.status(403).json({ success: false, message: 'You can only edit your own applications.' });
      }

      const payment = await repo.findPaymentById(existing.paymentId);
      if (!payment || payment.status !== 'verified') {
        return res.status(403).json({
          success: false,
          message: 'Application form unlocks only after server-side payment verification.'
        });
      }

      const editableStatuses = ['Payment Confirmed', 'Form Incomplete', 'Correction Required'];
      if (!editableStatuses.includes(existing.status)) {
        return res.status(400).json({
          success: false,
          message: `Application cannot be modified while status is "${existing.status}".`
        });
      }

      const action: 'save_draft' | 'submit' = req.body?.action === 'submit' ? 'submit' : 'save_draft';
      const relRaw = sanitizeText(req.body?.relationshipType, 40);
      const relationshipType: RelationshipType =
        relRaw === 'Biological Father' || relRaw === 'Biological Mother' || relRaw === 'Guardian'
          ? relRaw
          : existing.relationshipType;

      const serviceConfig = await repo.getAttestationService();
      const waEnabled = serviceConfig.whatsappContactEnabled !== false;
      const waRequired = waEnabled && Boolean(serviceConfig.whatsappContactRequired);
      const rawWaInput = sanitizeText(req.body?.whatsappNumber, 40);
      const formattedWa = rawWaInput ? formatWhatsAppForStorage(rawWaInput) : '';

      const updatedFields = {
        institutionName: sanitizeText(req.body?.institutionName, 180),
        recipientDesignation: sanitizeText(req.body?.recipientDesignation, 120) || 'The Registrar',
        institutionAddress: sanitizeText(req.body?.institutionAddress, 240),
        institutionCity: sanitizeText(req.body?.institutionCity, 100),
        institutionState: sanitizeText(req.body?.institutionState, 100),
        studentFullName: sanitizeText(req.body?.studentFullName, 140),
        registrationNumber: sanitizeText(req.body?.registrationNumber, 40).toUpperCase(),
        parentFullName: sanitizeText(req.body?.parentFullName, 140),
        relationshipType,
        parentPhone: sanitizeText(req.body?.parentPhone, 30),
        whatsappNumber: formattedWa,
        parentAddress: sanitizeText(req.body?.parentAddress, 240),
        declarationConfirmed: Boolean(req.body?.declarationConfirmed)
      };

      if (action === 'save_draft') {
        const nextStatus = existing.status === 'Correction Required' ? 'Correction Required' : 'Form Incomplete';
        const updated = await repo.updateApplication(existing.id, {
          ...updatedFields,
          status: nextStatus
        });
        return res.json({
          success: true,
          message: 'Application draft saved.',
          application: updated
        });
      }

      // Action = submit -> Run automatic validation (including optional/required WhatsApp number)
      const validationReport = validateAttestationSubmission(updatedFields, payment.status === 'verified');
      if (waEnabled) {
        if (waRequired && !rawWaInput) {
          validationReport.checks.push({
            field: 'whatsappNumber',
            label: 'WhatsApp Number',
            passed: false,
            message: 'Please provide your active WhatsApp number.'
          });
          validationReport.isValid = false;
          validationReport.summary = 'Automatic validation found items requiring attention before review.';
        } else if (rawWaInput && !isValidWhatsAppNumber(rawWaInput)) {
          validationReport.checks.push({
            field: 'whatsappNumber',
            label: 'WhatsApp Number',
            passed: false,
            message: 'Enter a valid WhatsApp number with country code (e.g., +2348012345678).'
          });
          validationReport.isValid = false;
          validationReport.summary = 'Automatic validation found items requiring attention before review.';
        } else if (rawWaInput) {
          validationReport.checks.push({
            field: 'whatsappNumber',
            label: 'WhatsApp Number',
            passed: true,
            message: `WhatsApp number verified (${formattedWa}).`
          });
        }
      }

      if (!validationReport.isValid) {
        const saved = await repo.updateApplication(existing.id, {
          ...updatedFields,
          status: existing.status === 'Correction Required' ? 'Correction Required' : 'Form Incomplete',
          validationReport
        });
        return res.status(400).json({
          success: false,
          message: 'Automatic validation failed. Please review the highlighted checks.',
          validationReport,
          application: saved
        });
      }

      const now = new Date().toISOString();
      const autoEnabled = Boolean(serviceConfig.autoApproveEnabled);
      const delayMinutes = Math.max(0, Math.min(1440, Math.round(Number(serviceConfig.autoApproveDelayMinutes ?? 2))));
      const autoApproveDueAt = autoEnabled
        ? new Date(Date.now() + delayMinutes * 60_000).toISOString()
        : null;

      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: existing.id,
        userId: req.auth!.userId,
        actorRole: 'student',
        action: 'application_submitted',
        details: {
          referenceNumber: existing.referenceNumber,
          autoApproveEnabled: autoEnabled,
          ...(autoEnabled ? { autoApproveDelayMinutes: delayMinutes, autoApproveDueAt } : {})
        },
        createdAt: now
      });

      await repo.addAuditLog({
        id: `log-${Date.now() + 1}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: existing.id,
        userId: req.auth!.userId,
        actorRole: 'system',
        action: 'automatic_validation_passed',
        details: { summary: validationReport.summary },
        createdAt: now
      });

      const finalSubmitted = await repo.updateApplication(existing.id, {
        ...updatedFields,
        validationReport,
        correctionNote: null,
        status: 'Under Review',
        submittedAt: existing.submittedAt || now,
        autoApproveDueAt,
        autoApproved: false,
        autoEmailStatus: autoEnabled ? 'pending' : null,
        autoEmailError: null
      });

      if (autoEnabled && delayMinutes === 0) {
        setTimeout(() => {
          void runDueAutoApproveSweep();
        }, 500);
      }

      if (notifyAdminHook) {
        notifyAdminHook(
          `Attestation Submitted (${existing.referenceNumber})`,
          updatedFields.studentFullName,
          updatedFields.whatsappNumber || updatedFields.parentPhone,
          existing.studentEmail || '',
          `Parent/Guardian Attestation for ${updatedFields.studentFullName} (${updatedFields.institutionName}) passed automatic validation.${
            autoEnabled ? ` Auto-approval & email delivery scheduled in ${delayMinutes} min(s).` : ' Awaiting Administrator Approval.'
          }`,
          {
            dedupeKey: `attestation:${existing.id}`,
            referenceNumber: existing.referenceNumber,
            serviceTitle: 'Parent/Guardian Attestation Letter',
            categoryName: 'Affidavits & Attestations',
            submittedAt: finalSubmitted?.submittedAt || existing.submittedAt || now
          }
        ).catch(err => console.error('[ATTESTATION NOTIFY]', err));
      }

      res.json({
        success: true,
        message: autoEnabled
          ? delayMinutes === 0
            ? 'Application submitted! Your official Attestation PDF is being approved and emailed to your registered email right now.'
            : `Application submitted and passed automatic validation! Your official Attestation PDF will be automatically approved and delivered to your registered email in approximately ${delayMinutes} minute${delayMinutes === 1 ? '' : 's'}.`
          : 'Application submitted and passed automatic validation! Estimated review time is approximately 5 minutes. An administrator will review and approve your document shortly.',
        validationReport,
        application: finalSubmitted
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to submit application.' });
    }
  });

  // Protected Official Document Download (Student Owner or Admin, Approved/Document Ready only)
  app.get('/api/attestation/applications/:id/document', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const appRecord = await repo.findApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      if (req.auth!.role !== 'admin' && appRecord.userId !== req.auth!.userId) {
        return res.status(403).json({ success: false, message: 'You are not authorized to download this document.' });
      }
      if (appRecord.status !== 'Approved' && appRecord.status !== 'Document Ready') {
        return res.status(403).json({
          success: false,
          message: 'Official PDF is only available after administrator approval.'
        });
      }

      let docRecord = await repo.getLatestDocumentWithData(appRecord.id);
      if (!docRecord) {
        // Fallback regenerate if needed cleanly
        const version = await repo.getNextDocumentVersion(appRecord.id);
        const docRef = `DOC-${appRecord.referenceNumber}-V${version}`;
        const { buffer, sha256Checksum } = await generateAttestationPdfBuffer(appRecord, {
          documentReference: docRef,
          version
        });
        await repo.saveGeneratedDocument({
          id: `doc-${Date.now()}`,
          applicationId: appRecord.id,
          documentReference: docRef,
          version,
          fileName: `${appRecord.referenceNumber}-Attestation-v${version}.pdf`,
          mimeType: 'application/pdf',
          pdfBase64: buffer.toString('base64'),
          sha256Checksum,
          generatedBy: 'system',
          createdAt: new Date().toISOString()
        });
        docRecord = await repo.getLatestDocumentWithData(appRecord.id);
      }

      if (!docRecord) {
        return res.status(404).json({ success: false, message: 'Generated PDF not found.' });
      }

      const pdfBuffer = Buffer.from(docRecord.pdfBase64, 'base64');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${docRecord.fileName}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      res.send(pdfBuffer);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Unable to serve PDF document.' });
    }
  });

  // ==================== ADMINISTRATOR ATTESTATION ENDPOINTS ====================

  app.get('/api/admin/attestation/applications', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const search = sanitizeText(req.query.search, 100);
      const status = sanitizeText(req.query.status, 40);
      const applications = await repo.listAllApplications({ search, status });
      res.json({ success: true, applications });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to load applications.' });
    }
  });

  app.get('/api/admin/attestation/applications/:id', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      let application = await repo.findApplicationById(req.params.id);
      if (!application) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      if (req.auth?.userId && !application.startedByAdminId && !application.startedByAdminName) {
        const isSuper = req.auth.adminRole === 'super_admin';
        const updated = await repo.recordApplicationStartedByAdmin(application.id, {
          id: req.auth.userId,
          name: req.auth.name || (isSuper ? 'Isaiah' : 'Administrator'),
          role: req.auth.roleLabel || (isSuper ? 'Super Admin (Founder & CEO)' : 'Admin'),
          code: req.auth.adminCode || (isSuper ? 'SA-001' : '')
        });
        if (updated) application = updated;
      }
      const reviews = await repo.listReviewsByApplication(application.id);
      const documents = await repo.listDocumentVersions(application.id);
      const auditLogs = await repo.listAuditLogsByApplication(application.id);
      res.json({ success: true, application, reviews, documents, auditLogs });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to inspect application.' });
    }
  });

  app.get('/api/admin/attestation/applications/:id/preview-pdf', requirePermission(['manage_applications', 'manage_documents']), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const appRecord = await repo.findApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const { buffer } = await generateAttestationPdfBuffer(appRecord, {
        documentReference: `PREVIEW-${appRecord.referenceNumber}`,
        version: 0
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${appRecord.referenceNumber}-PREVIEW.pdf"`);
      res.send(buffer);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to render PDF preview.' });
    }
  });

  app.post('/api/admin/attestation/applications/:id/approve', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const appRecord = await repo.findApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const notes = sanitizeText(req.body?.notes, 500);
      const sendEmail = req.body?.sendEmail === true;
      const isSuper = req.auth?.adminRole === 'super_admin';
      const result = await approveAndDeliverAttestation(appRecord, {
        reviewerId: req.auth!.userId,
        reviewerName: req.auth!.name || (isSuper ? 'Isaiah' : 'Administrator'),
        reviewerRole: req.auth!.roleLabel || (isSuper ? 'Super Admin (Founder & CEO)' : 'Admin'),
        reviewerCode: req.auth!.adminCode || (isSuper ? 'SA-001' : ''),
        notes: notes || 'Verified and approved.',
        autoApproved: false,
        sendEmail,
        portalBaseUrl: getBaseUrl(req)
      });

      res.json({
        success: true,
        message: `Application ${appRecord.referenceNumber} approved and official PDF (v${result.version}) generated.${
          sendEmail && result.emailMessage ? ` ${result.emailMessage}` : ''
        }`,
        application: result.finalApp,
        document: result.docSummary
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Approval and PDF generation failed.' });
    }
  });

  app.post('/api/admin/attestation/applications/:id/request-correction', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const appRecord = await repo.findApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const reason = sanitizeText(req.body?.reason, 500);
      if (!reason) {
        return res.status(400).json({ success: false, message: 'Please provide correction instructions for the student.' });
      }

      const now = new Date().toISOString();
      const updated = await repo.updateApplication(appRecord.id, {
        status: 'Correction Required',
        correctionNote: reason,
        reviewedAt: now,
        autoApproveDueAt: null
      });

      await repo.addReview({
        id: `rev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: appRecord.id,
        reviewerId: req.auth!.userId,
        reviewerName: req.auth!.name || 'Administrator',
        action: 'correction_requested',
        reason,
        notes: reason,
        createdAt: now
      });

      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: appRecord.id,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'correction_requested',
        details: { reason },
        createdAt: now
      });

      res.json({
        success: true,
        message: 'Correction request sent to student.',
        application: updated
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to request correction.' });
    }
  });

  app.post('/api/admin/attestation/applications/:id/reject', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const appRecord = await repo.findApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const reason = sanitizeText(req.body?.reason, 500);
      if (!reason) {
        return res.status(400).json({ success: false, message: 'Please provide a rejection reason.' });
      }

      const now = new Date().toISOString();
      const updated = await repo.updateApplication(appRecord.id, {
        status: 'Rejected',
        rejectionReason: reason,
        reviewedAt: now,
        autoApproveDueAt: null
      });

      await repo.addReview({
        id: `rev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: appRecord.id,
        reviewerId: req.auth!.userId,
        reviewerName: req.auth!.name || 'Administrator',
        action: 'rejected',
        reason,
        notes: reason,
        createdAt: now
      });

      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: appRecord.id,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'application_rejected',
        details: { reason },
        createdAt: now
      });

      res.json({
        success: true,
        message: 'Application rejected with reason recorded.',
        application: updated
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to reject application.' });
    }
  });

  app.delete('/api/admin/attestation/applications/:id', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await repo.deleteApplication(req.params.id);
      if (!result.deleted) {
        return res.status(404).json({ success: false, message: result.message });
      }
      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'application_deleted',
        details: { deletedApplicationId: req.params.id, referenceNumber: result.referenceNumber },
        createdAt: new Date().toISOString()
      });
      res.json({ success: true, message: result.message });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to delete attestation application.' });
    }
  });

  app.put('/api/admin/attestation/service', requirePermission('manage_services'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const feeRaw = Number(req.body?.feeNgn);
      const estimatedRaw = req.body?.estimatedMinutes !== undefined ? Number(req.body.estimatedMinutes) : undefined;
      const autoDelayRaw =
        req.body?.autoApproveDelayMinutes !== undefined ? Number(req.body.autoApproveDelayMinutes) : undefined;
      if (isNaN(feeRaw) || feeRaw < 0) {
        return res.status(400).json({ success: false, message: 'Service fee must be a valid non-negative NGN amount.' });
      }
      if (autoDelayRaw !== undefined && (isNaN(autoDelayRaw) || autoDelayRaw < 0 || autoDelayRaw > 1440)) {
        return res.status(400).json({
          success: false,
          message: 'Auto-delivery delay must be between 0 and 1440 minutes.'
        });
      }

      const updated = await repo.updateAttestationService({
        feeNgn: Math.round(feeRaw),
        ...(req.body?.description ? { description: sanitizeText(req.body.description, 1000) } : {}),
        ...(req.body?.processingInfo ? { processingInfo: sanitizeText(req.body.processingInfo, 1000) } : {}),
        ...(estimatedRaw !== undefined && !isNaN(estimatedRaw) && estimatedRaw >= 1
          ? { estimatedMinutes: Math.round(estimatedRaw) }
          : {}),
        ...(typeof req.body?.isActive === 'boolean' ? { isActive: req.body.isActive } : {}),
        ...(typeof req.body?.whatsappContactEnabled === 'boolean'
          ? { whatsappContactEnabled: req.body.whatsappContactEnabled }
          : {}),
        ...(typeof req.body?.whatsappContactRequired === 'boolean'
          ? { whatsappContactRequired: req.body.whatsappContactRequired }
          : {}),
        ...(typeof req.body?.autoApproveEnabled === 'boolean'
          ? { autoApproveEnabled: req.body.autoApproveEnabled }
          : {}),
        ...(autoDelayRaw !== undefined
          ? { autoApproveDelayMinutes: Math.round(autoDelayRaw) }
          : {})
      });

      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'service_fee_updated',
        details: {
          feeNgn: updated.feeNgn,
          isActive: updated.isActive,
          whatsappContactEnabled: updated.whatsappContactEnabled,
          whatsappContactRequired: updated.whatsappContactRequired,
          autoApproveEnabled: updated.autoApproveEnabled,
          autoApproveDelayMinutes: updated.autoApproveDelayMinutes
        },
        createdAt: new Date().toISOString()
      });

      res.json({ success: true, service: updated, message: 'Service fee & configuration updated.' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to update service settings.' });
    }
  });

  app.get('/api/admin/attestation/payments', requirePermission('manage_payments'), async (_req, res) => {
    try {
      const payments = await repo.listAllPayments();
      res.json({ success: true, payments });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to load payment records.' });
    }
  });

  app.get('/api/admin/attestation/users', requirePermission('manage_users'), async (_req, res) => {
    try {
      const users = await repo.listUsers();
      res.json({ success: true, users: users.map(stripSensitiveUser) });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to load registered users.' });
    }
  });

  // ==================== ADMIN DOCUMENT CATEGORIES & SERVICES CATALOG ====================

  app.get('/api/admin/document-services/catalog', requirePermission(['manage_services', 'manage_documents']), async (_req, res) => {
    try {
      const [categories, services] = await Promise.all([
        repo.listDocumentCategories(true),
        repo.listDocumentServices(true)
      ]);
      res.json({ success: true, categories, services });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to load document catalog.' });
    }
  });

  app.post('/api/admin/document-categories', requirePermission('manage_services'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const title = sanitizeText(req.body?.title, 120);
      const description = sanitizeText(req.body?.description, 500);
      const iconName = sanitizeText(req.body?.iconName, 40) || 'FileCheck2';
      const sortOrder = Number(req.body?.sortOrder ?? 10);

      if (!title || title.length < 2) {
        return res.status(400).json({ success: false, message: 'Category title is required.' });
      }
      if (!description) {
        return res.status(400).json({ success: false, message: 'Category description is required.' });
      }

      const baseSlug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '');
      const slug = `${baseSlug || 'category'}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();

      const created = await repo.createDocumentCategory({
        id: `cat-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        slug,
        title,
        description,
        iconName,
        sortOrder: isNaN(sortOrder) ? 10 : Math.max(1, Math.round(sortOrder)),
        isActive: req.body?.isActive !== false,
        createdAt: now,
        updatedAt: now
      });

      res.status(201).json({ success: true, category: created, message: 'Document category created.' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to create document category.' });
    }
  });

  app.put('/api/admin/document-categories/:id', requirePermission('manage_services'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const updates: Record<string, unknown> = {};
      if (typeof req.body?.title === 'string' && sanitizeText(req.body.title, 120)) {
        updates.title = sanitizeText(req.body.title, 120);
      }
      if (typeof req.body?.description === 'string') {
        updates.description = sanitizeText(req.body.description, 500);
      }
      if (typeof req.body?.iconName === 'string' && sanitizeText(req.body.iconName, 40)) {
        updates.iconName = sanitizeText(req.body.iconName, 40);
      }
      if (req.body?.sortOrder !== undefined && !isNaN(Number(req.body.sortOrder))) {
        updates.sortOrder = Math.max(1, Math.round(Number(req.body.sortOrder)));
      }
      if (typeof req.body?.isActive === 'boolean') {
        updates.isActive = req.body.isActive;
      }

      const updated = await repo.updateDocumentCategory(req.params.id, updates as any);
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Document category not found.' });
      }
      res.json({ success: true, category: updated, message: 'Document category updated.' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to update document category.' });
    }
  });

  app.post('/api/admin/document-services', requirePermission('manage_services'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const title = sanitizeText(req.body?.title, 140);
      const description = sanitizeText(req.body?.description, 800);
      const categoryId = sanitizeText(req.body?.categoryId, 80) || 'cat-affidavits-attestations';
      const iconName = sanitizeText(req.body?.iconName, 40) || 'FileText';
      const rawAvail = sanitizeText(req.body?.availabilityStatus, 30);
      const availabilityStatus: DocumentAvailabilityStatus =
        rawAvail === 'available' || rawAvail === 'coming_soon' || rawAvail === 'unavailable'
          ? rawAvail
          : 'coming_soon';
      const feeNgn = Math.max(0, Math.round(Number(req.body?.feeNgn ?? 0) || 0));
      const estimatedMinutes = Math.max(1, Math.round(Number(req.body?.estimatedMinutes ?? 5) || 5));
      const sortOrder = Math.max(1, Math.round(Number(req.body?.sortOrder ?? 10) || 10));

      if (!title || title.length < 2) {
        return res.status(400).json({ success: false, message: 'Document service name is required.' });
      }
      if (!description) {
        return res.status(400).json({ success: false, message: 'Short description is required.' });
      }

      const baseSlug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '');
      const slug = `${baseSlug || 'document'}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();

      const created = await repo.createDocumentService({
        id: `svc-doc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        slug,
        categoryId,
        title,
        description,
        requirements: Array.isArray(req.body?.requirements) ? req.body.requirements : [],
        processingInfo: sanitizeText(req.body?.processingInfo, 800) || 'Configured by MenMex Administrator.',
        estimatedMinutes,
        feeNgn,
        currency: 'NGN',
        iconName,
        availabilityStatus,
        sortOrder,
        isActive: req.body?.isActive !== false,
        updatedAt: now
      });

      res.status(201).json({ success: true, service: created, message: 'Document service added.' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to create document service.' });
    }
  });

  app.put('/api/admin/document-services/:id', requirePermission('manage_services'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const updates: Record<string, unknown> = {};
      if (typeof req.body?.title === 'string' && sanitizeText(req.body.title, 140)) {
        updates.title = sanitizeText(req.body.title, 140);
      }
      if (typeof req.body?.categoryId === 'string' && sanitizeText(req.body.categoryId, 80)) {
        updates.categoryId = sanitizeText(req.body.categoryId, 80);
      }
      if (typeof req.body?.description === 'string') {
        updates.description = sanitizeText(req.body.description, 800);
      }
      if (typeof req.body?.processingInfo === 'string') {
        updates.processingInfo = sanitizeText(req.body.processingInfo, 800);
      }
      if (typeof req.body?.iconName === 'string' && sanitizeText(req.body.iconName, 40)) {
        updates.iconName = sanitizeText(req.body.iconName, 40);
      }
      if (req.body?.feeNgn !== undefined && !isNaN(Number(req.body.feeNgn))) {
        updates.feeNgn = Math.max(0, Math.round(Number(req.body.feeNgn)));
      }
      if (req.body?.estimatedMinutes !== undefined && !isNaN(Number(req.body.estimatedMinutes))) {
        updates.estimatedMinutes = Math.max(1, Math.round(Number(req.body.estimatedMinutes)));
      }
      if (req.body?.sortOrder !== undefined && !isNaN(Number(req.body.sortOrder))) {
        updates.sortOrder = Math.max(1, Math.round(Number(req.body.sortOrder)));
      }
      if (typeof req.body?.availabilityStatus === 'string') {
        const av = req.body.availabilityStatus;
        if (av === 'available' || av === 'coming_soon' || av === 'unavailable') {
          updates.availabilityStatus = av;
        }
      }
      if (typeof req.body?.isActive === 'boolean') {
        updates.isActive = req.body.isActive;
      }

      const updated = await repo.updateDocumentService(req.params.id, updates as any);
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Document service not found.' });
      }
      res.json({ success: true, service: updated, message: 'Document service updated.' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to update document service.' });
    }
  });

  app.delete('/api/admin/document-categories/:id', requirePermission('manage_services'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await repo.deleteDocumentCategory(req.params.id);
      if (!result.deleted) {
        const status = result.code === 'NOT_FOUND' ? 404 : result.code === 'IN_USE' ? 409 : 400;
        return res.status(status).json({ success: false, message: result.message });
      }
      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'document_category_deleted',
        details: { categoryId: req.params.id, deletedServicesCount: result.deletedServicesCount || 0 },
        createdAt: new Date().toISOString()
      });
      res.json({ success: true, message: result.message });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to delete document category.' });
    }
  });

  app.delete('/api/admin/document-services/:id', requirePermission('manage_services'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await repo.deleteDocumentService(req.params.id);
      if (!result.deleted) {
        const status = result.code === 'NOT_FOUND' ? 404 : result.code === 'IN_USE' ? 409 : 400;
        return res.status(status).json({ success: false, message: result.message });
      }
      await repo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'document_service_deleted',
        details: { serviceId: req.params.id },
        createdAt: new Date().toISOString()
      });
      res.json({ success: true, message: result.message });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to delete document service.' });
    }
  });
}

export async function ensureApplicationCreatedForPayment(
  repo: AttestationRepository,
  paymentId: string,
  userId: string,
  serviceId: string
): Promise<AttestationApplicationRecord> {
  const existing = await repo.findApplicationByPaymentId(paymentId);
  if (existing) return existing;

  const user = await repo.findUserById(userId);
  const ref = await repo.generateNextApplicationReference();
  const now = new Date().toISOString();

  const created = await repo.createApplication({
    id: `att-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    referenceNumber: ref,
    userId,
    serviceId,
    paymentId,
    status: 'Payment Confirmed',
    institutionName: '',
    recipientDesignation: 'The Registrar',
    institutionAddress: '',
    institutionCity: '',
    institutionState: '',
    studentFullName: user?.fullName || '',
    registrationNumber: '',
    parentFullName: '',
    relationshipType: 'Biological Father',
    parentPhone: '',
    parentAddress: '',
    declarationConfirmed: false,
    validationReport: null,
    correctionNote: null,
    rejectionReason: null,
    submittedAt: null,
    reviewedAt: null,
    approvedAt: null,
    createdAt: now,
    updatedAt: now
  });

  await repo.addAuditLog({
    id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    applicationId: created.id,
    userId,
    actorRole: 'system',
    action: 'payment_verified_application_unlocked',
    details: { referenceNumber: created.referenceNumber, paymentId },
    createdAt: now
  });

  return created;
}
