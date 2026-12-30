import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Express } from 'express';
import {
  AuthenticatedRequest,
  requireAdmin,
  requireAuth,
  requirePermission,
  requireStudent,
  signDocumentDownloadToken,
  verifyDocumentDownloadToken
} from './attestationAuth.ts';
import type { AttestationRepository } from './attestationDb.ts';
import type { AffidavitRepository } from './affidavitDb.ts';
import { ensureApplicationCreatedForPayment } from './attestationRoutes.ts';
import { generateDynamicPdfBuffer, isNinInformationSummaryTemplate } from './dynamicPdfGenerator.ts';
import { generateManualCardPdfBuffer } from './manualCardPdfGenerator.ts';
import { generateNinApplicationSummaryPdfBuffer } from './ninSummaryCardPdfGenerator.ts';
import {
  getResolvedEmailBranding,
  sendGeneratedSummaryPdfEmail,
  sendManualDeliveryEmail,
  sendOfficialCertificateReadyEmail
} from './emailService.ts';
import {
  AFFIDAVIT_STATUSES,
  type AffidavitFieldConfig,
  type AffidavitServiceRecord,
  type AffidavitStatus,
  type ApplicationNoteExchange,
  type CustomerAffidavitProfile,
  type FulfilmentPayload
} from '../src/types/affidavit.ts';
import {
  getActiveDependentConfig,
  getEffectiveFieldOptions,
  hasConfiguredOptionMappings,
  isDependentFieldActive
} from '../src/utils/dependentFields.ts';
import {
  formatWhatsAppForStorage,
  isValidWhatsAppNumber
} from '../src/utils/whatsapp.ts';

function resolveResponseMime(mimeType?: string | null, fileName?: string | null): string {
  const clean = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  if (clean && clean !== 'application/octet-stream' && clean !== 'binary/octet-stream') return clean;
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.json')) return 'application/json';
  return clean || 'application/octet-stream';
}

const AFFIDAVIT_UPLOAD_ROOT = path.resolve(process.cwd(), 'data', 'uploads', 'affidavits');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

if (!fs.existsSync(AFFIDAVIT_UPLOAD_ROOT)) {
  fs.mkdirSync(AFFIDAVIT_UPLOAD_ROOT, { recursive: true });
}

interface VerifiedUploadFile {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  extension: '.jpg' | '.png' | '.pdf';
  sha256: string;
}

function inspectAndDecodeBase64File(rawBase64: string): VerifiedUploadFile | null {
  if (!rawBase64 || typeof rawBase64 !== 'string') return null;
  const cleaned = rawBase64.replace(/^data:[^;]+;base64,/i, '').trim();
  if (!cleaned) return null;

  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    return null;
  }

  let mimeType: VerifiedUploadFile['mimeType'] | null = null;
  let extension: VerifiedUploadFile['extension'] | null = null;

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    mimeType = 'image/jpeg';
    extension = '.jpg';
  } else if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    mimeType = 'image/png';
    extension = '.png';
  } else if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    mimeType = 'application/pdf';
    extension = '.pdf';
  }

  if (!mimeType || !extension) return null;

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return { buffer, mimeType, extension, sha256 };
}

interface VerifiedServiceImage {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  extension: '.jpg' | '.png' | '.webp';
  base64: string;
}

function inspectAndDecodeServiceImage(rawBase64: string): VerifiedServiceImage | null {
  if (!rawBase64 || typeof rawBase64 !== 'string') return null;
  const cleaned = rawBase64.replace(/^data:[^;]+;base64,/i, '').trim();
  if (!cleaned) return null;

  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    return null;
  }

  let mimeType: VerifiedServiceImage['mimeType'] | null = null;
  let extension: VerifiedServiceImage['extension'] | null = null;

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    mimeType = 'image/jpeg';
    extension = '.jpg';
  } else if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    mimeType = 'image/png';
    extension = '.png';
  } else if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    mimeType = 'image/webp';
    extension = '.webp';
  }

  if (!mimeType || !extension) return null;
  return { buffer, mimeType, extension, base64: buffer.toString('base64') };
}

function resolveConfinedPath(relativePath: string): string {
  const normalizedRel = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const resolved = path.resolve(AFFIDAVIT_UPLOAD_ROOT, normalizedRel);
  if (!resolved.startsWith(AFFIDAVIT_UPLOAD_ROOT + path.sep)) {
    throw new Error('Forbidden path traversal attempt.');
  }
  return resolved;
}

function getBaseUrl(req: import('express').Request): string {
  if (process.env.APP_URL && /^https?:\/\//.test(process.env.APP_URL)) {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

function getPaystackGatewayInfo() {
  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim() || '';
  const publicKey = process.env.PAYSTACK_PUBLIC_KEY?.trim() || '';
  return {
    provider: 'paystack',
    name: 'Paystack (Nigeria)',
    configured: secretKey.length > 8,
    publicKey
  };
}

const FILE_FIELD_TYPES = new Set(['file', 'image', 'document', 'signature']);

async function validateDynamicApplicationSubmission(params: {
  service: AffidavitServiceRecord;
  userId: string;
  customerInfo: Partial<CustomerAffidavitProfile>;
  submittedAnswers: any[];
  documentIds: string[];
  affidavitRepo: AffidavitRepository;
}): Promise<{ ok: true; linkedDocIds: string[] } | { ok: false; message: string }> {
  const { service, userId, customerInfo, submittedAnswers, documentIds, affidavitRepo } = params;

  const customerFieldLabels: Record<string, string> = {
    firstName: 'First Name',
    middleName: 'Middle Name',
    surname: 'Surname / Last Name',
    dateOfBirth: 'Date of Birth',
    gender: 'Gender',
    maritalStatus: 'Marital Status',
    occupation: 'Occupation',
    phoneNumber: 'Phone Number',
    email: 'Email Address',
    residentialAddress: 'Residential Address',
    nationality: 'Nationality',
    stateOfOrigin: 'State of Origin',
    lga: 'Local Government Area',
    townOfOrigin: 'Town of Origin',
    idType: 'Means of Identification',
    idNumber: 'Identification Number'
  };

  const optionalCustomerSet = new Set(service.optionalCustomerFields || []);
  const requiredFieldsList = [...(service.requiredCustomerFields || [])];
  if (service.requiresPassportPhoto && !requiredFieldsList.includes('passportPhoto')) {
    requiredFieldsList.push('passportPhoto');
  }
  if (service.requiresSignature && !requiredFieldsList.includes('signature')) {
    requiredFieldsList.push('signature');
  }

  for (const fieldKey of requiredFieldsList) {
    if (optionalCustomerSet.has(fieldKey)) {
      continue;
    }
    if (fieldKey === 'passportPhoto') {
      if (!customerInfo.passportPhotoDocId) {
        return { ok: false, message: 'Passport Photograph is required for this service.' };
      }
      const doc = await affidavitRepo.getDocumentById(String(customerInfo.passportPhotoDocId));
      if (!doc || doc.userId !== userId) {
        return { ok: false, message: 'Invalid or unauthorized passport photograph attachment.' };
      }
      continue;
    }
    if (fieldKey === 'signature') {
      if (!customerInfo.signatureDocId) {
        return { ok: false, message: 'Signature upload is required for this service.' };
      }
      const doc = await affidavitRepo.getDocumentById(String(customerInfo.signatureDocId));
      if (!doc || doc.userId !== userId) {
        return { ok: false, message: 'Invalid or unauthorized signature attachment.' };
      }
      continue;
    }
    const val = (customerInfo as any)?.[fieldKey];
    if (val === undefined || val === null || String(val).trim() === '') {
      return {
        ok: false,
        message: `Required profile field missing: ${customerFieldLabels[fieldKey] || fieldKey}`
      };
    }
  }

  // Dedicated global WhatsApp Contact system field validation
  const whatsappEnabled = service.whatsappContactEnabled ?? true;
  const whatsappRequired = Boolean(service.whatsappContactRequired);
  const rawWhatsapp = String(customerInfo?.whatsappNumber ?? '').trim();
  if (whatsappEnabled) {
    if (whatsappRequired && !rawWhatsapp) {
      return {
        ok: false,
        message: 'WhatsApp Number is required for this service.'
      };
    }
    if (rawWhatsapp && !isValidWhatsAppNumber(rawWhatsapp)) {
      return {
        ok: false,
        message: 'Please enter a valid WhatsApp Number including country code (e.g., +2348012345678).'
      };
    }
  }

  const answerLookup = new Map<string, string>();
  for (const item of submittedAnswers) {
    if (item && item.fieldKey) {
      answerLookup.set(String(item.fieldKey), String(item.fieldValue ?? '').trim());
    }
  }

  const extraAnswerDocIds: string[] = [];

  const allFields = service.fields || [];
  const answersRecord: Record<string, string> = {};
  for (const [k, v] of answerLookup.entries()) {
    answersRecord[k] = v;
  }

  for (const field of allFields) {
    const depCfg = getActiveDependentConfig(field);
    const isActive = isDependentFieldActive(field, allFields, answersRecord);
    if (depCfg && !isActive) {
      // Inactive dependent field (parent not selected or condition not met): skip required/option validation
      continue;
    }

    const rawVal = answerLookup.get(field.fieldKey) ?? '';
    const effectiveOptions = depCfg ? getEffectiveFieldOptions(field, allFields, answersRecord) : (field.options || []);
    const hasOptionRestrictions =
      depCfg && hasConfiguredOptionMappings(depCfg) && (field.fieldType === 'select' || field.fieldType === 'radio' || field.fieldType === 'checkbox_group');

    // If parent value has zero configured child options, don't block submission on an unanswerable dropdown
    if (hasOptionRestrictions && effectiveOptions.length === 0) {
      continue;
    }

    if (field.isRequired) {
      if (field.fieldType === 'checkbox_group') {
        let selected: string[] = [];
        try {
          const parsed = JSON.parse(rawVal);
          selected = Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
        } catch {
          selected = rawVal ? rawVal.split(',').map((s) => s.trim()).filter(Boolean) : [];
        }
        if (selected.length === 0) {
          return { ok: false, message: `Please select at least one option for: ${field.label}` };
        }
      } else if (!rawVal) {
        return { ok: false, message: `Required field missing: ${field.label}` };
      }
    }

    if (!rawVal) continue;

    if (field.fieldType === 'number') {
      const num = Number(rawVal);
      if (!Number.isFinite(num)) {
        return { ok: false, message: `${field.label} must be a valid number.` };
      }
      if (field.validationRules?.min !== undefined && num < Number(field.validationRules.min)) {
        return { ok: false, message: `${field.label} must be at least ${field.validationRules.min}.` };
      }
      if (field.validationRules?.max !== undefined && num > Number(field.validationRules.max)) {
        return { ok: false, message: `${field.label} cannot exceed ${field.validationRules.max}.` };
      }
    }

    if (field.fieldType === 'date') {
      if (Number.isNaN(Date.parse(rawVal))) {
        return { ok: false, message: `${field.label} must be a valid date.` };
      }
    }

    if (field.fieldType === 'yes_no') {
      if (rawVal !== 'Yes' && rawVal !== 'No') {
        return { ok: false, message: `${field.label} must be either Yes or No.` };
      }
    }

    if ((field.fieldType === 'select' || field.fieldType === 'radio') && Array.isArray(effectiveOptions) && effectiveOptions.length > 0) {
      if (!effectiveOptions.includes(rawVal)) {
        return { ok: false, message: `Invalid selection for ${field.label}.` };
      }
    }

    if (field.fieldType === 'checkbox_group' && hasOptionRestrictions && Array.isArray(effectiveOptions) && effectiveOptions.length > 0) {
      let selected: string[] = [];
      try {
        const parsed = JSON.parse(rawVal);
        selected = Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
      } catch {
        selected = rawVal ? rawVal.split(',').map((s) => s.trim()).filter(Boolean) : [];
      }
      const allowedSet = new Set(effectiveOptions);
      if (selected.some((item) => !allowedSet.has(item))) {
        return { ok: false, message: `One or more selected options for ${field.label} are not valid for the chosen parent value.` };
      }
    }

    if (field.fieldType === 'text' || field.fieldType === 'textarea' || field.fieldType === 'tel') {
      if (field.validationRules?.minLength && rawVal.length < Number(field.validationRules.minLength)) {
        return {
          ok: false,
          message: `${field.label} must be at least ${field.validationRules.minLength} characters.`
        };
      }
      if (field.validationRules?.maxLength && rawVal.length > Number(field.validationRules.maxLength)) {
        return {
          ok: false,
          message: `${field.label} cannot exceed ${field.validationRules.maxLength} characters.`
        };
      }
      if (field.validationRules?.pattern) {
        try {
          const rx = new RegExp(field.validationRules.pattern);
          if (!rx.test(rawVal)) {
            return {
              ok: false,
              message: field.validationRules.patternMessage || `${field.label} does not match the required format.`
            };
          }
        } catch {
          // ignore malformed regex pattern configured by admin
        }
      }
    }

    if (FILE_FIELD_TYPES.has(field.fieldType)) {
      const uploadedDoc = await affidavitRepo.getDocumentById(rawVal);
      if (!uploadedDoc || uploadedDoc.userId !== userId) {
        return { ok: false, message: `Please upload a valid file for "${field.label}".` };
      }
      if (field.fieldType === 'image' && uploadedDoc.mimeType === 'application/pdf') {
        return { ok: false, message: `"${field.label}" requires an image file (JPG or PNG).` };
      }
      extraAnswerDocIds.push(uploadedDoc.id);
    }
  }

  // Validate required document slots and ownership of all uploaded documentIds
  const normalizedDocIds = Array.from(
    new Set([
      ...(documentIds || []).filter(Boolean),
      ...(customerInfo.passportPhotoDocId ? [String(customerInfo.passportPhotoDocId)] : []),
      ...(customerInfo.signatureDocId ? [String(customerInfo.signatureDocId)] : []),
      ...extraAnswerDocIds
    ])
  );

  const attachedDocs = [];
  for (const docId of normalizedDocIds) {
    const d = await affidavitRepo.getDocumentById(docId);
    if (!d || d.userId !== userId) {
      return { ok: false, message: 'One or more uploaded documents could not be verified.' };
    }
    attachedDocs.push(d);
  }

  for (const reqDoc of service.requiredDocumentTypes || []) {
    const isConditionallyRequired = Boolean(
      reqDoc.requiredWhenFieldKey &&
        reqDoc.requiredWhenEquals !== undefined &&
        String(answerLookup.get(reqDoc.requiredWhenFieldKey) ?? '').trim().toLowerCase() ===
          String(reqDoc.requiredWhenEquals).trim().toLowerCase()
    );
    if (!reqDoc.required && !isConditionallyRequired) continue;
    const found = attachedDocs.some((d) => d.documentCategory === reqDoc.categoryKey);
    if (!found) {
      return {
        ok: false,
        message: isConditionallyRequired
          ? `Required supporting upload missing for "${reqDoc.requiredWhenEquals}": ${reqDoc.label}`
          : `Required supporting upload missing: ${reqDoc.label}`
      };
    }
  }

  return { ok: true, linkedDocIds: normalizedDocIds };
}

const activeSubmissionsInFlight = new Set<string>();

export function registerAffidavitRoutes(
  app: Express,
  affidavitRepo: AffidavitRepository,
  attestationRepo: AttestationRepository,
  notifyHook?: (
    subject: string,
    fullName: string,
    phone: string,
    email: string,
    message: string,
    meta?: {
      eventType?: 'new_application' | 'status_update';
      dedupeKey?: string;
      referenceNumber?: string;
      serviceTitle?: string;
      categoryName?: string;
      submittedAt?: string;
    }
  ) => Promise<void>
): void {
  // 1. Public & Customer Catalog (Universal Configurable Services + Search + Category Filter)
  app.get(['/api/affidavits/services', '/api/universal-services'], async (req, res) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const categoryGroup = String(req.query.category || '').trim();
      const categoryId = String(req.query.categoryId || '').trim();

      const [rawServices, categories] = await Promise.all([
        affidavitRepo.listServices(false),
        attestationRepo.listDocumentCategories(false)
      ]);

      // Only expose ready & complete services to customers
      let services = rawServices.filter((s) => s.isActive && s.isReady !== false);

      if (categoryId && categoryId !== 'All') {
        services = services.filter((s) => (s.categoryId || 'cat-affidavits-attestations') === categoryId);
      }
      if (categoryGroup && categoryGroup !== 'All') {
        services = services.filter((s) => s.categoryGroup === categoryGroup);
      }
      if (search) {
        services = services.filter(
          (s) =>
            s.title.toLowerCase().includes(search) ||
            s.description.toLowerCase().includes(search) ||
            s.categoryGroup.toLowerCase().includes(search) ||
            String(s.numberOrder).includes(search)
        );
      }
      res.json({
        success: true,
        total: services.length,
        services,
        categories,
        gateway: getPaystackGatewayInfo()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Unable to load service catalogue.' });
    }
  });

  app.get(['/api/affidavits/services/:idOrSlug', '/api/universal-services/:idOrSlug'], async (req, res) => {
    try {
      const service = await affidavitRepo.getServiceByIdOrSlug(req.params.idOrSlug);
      if (!service || !service.isActive) {
        return res.status(404).json({ success: false, message: 'Service not found or inactive.' });
      }
      if (service.isReady === false) {
        return res.status(400).json({
          success: false,
          message: service.readinessReason || 'This service is still being configured and is not yet open for applications.'
        });
      }
      res.json({ success: true, service, gateway: getPaystackGatewayInfo() });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Unable to load service details.' });
    }
  });

  // 1B. Affidavit Paystack Payments (Pay Before Form Access)
  app.get('/api/affidavits/payments', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const customerUser = await attestationRepo.ensureCustomerUser(req.auth!);
      const effectiveUserId = customerUser?.id || req.auth!.userId;
      const payments = await affidavitRepo.listPaymentsByUser(effectiveUserId);
      res.json({ success: true, payments });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load affidavit payments.' });
    }
  });

  app.get('/api/affidavits/payments/available/:serviceId', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const service = await affidavitRepo.getServiceByIdOrSlug(req.params.serviceId);
      if (!service || !service.isActive) {
        return res.status(404).json({ success: false, message: 'Affidavit service not found or inactive.' });
      }

      const requiresPayment = Boolean(service.paymentRequired) && Number(service.feeNgn || 0) > 0;
      if (!requiresPayment) {
        return res.json({
          success: true,
          unlocked: true,
          paymentRequired: false,
          feeNgn: 0,
          payment: null,
          gateway: getPaystackGatewayInfo()
        });
      }

      const customerUser = await attestationRepo.ensureCustomerUser(req.auth!);
      const effectiveUserId = customerUser?.id || req.auth!.userId;
      const availablePayment = await affidavitRepo.findAvailableVerifiedPaymentForService(effectiveUserId, service.id);
      res.json({
        success: true,
        unlocked: Boolean(availablePayment),
        paymentRequired: true,
        feeNgn: Number(service.feeNgn || 0),
        payment: availablePayment,
        gateway: getPaystackGatewayInfo()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to check affidavit payment status.' });
    }
  });

  app.post('/api/affidavits/payments/initialize', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const serviceIdOrSlug = String(req.body?.affidavitServiceId || '').trim();
      if (!serviceIdOrSlug) {
        return res.status(400).json({ success: false, message: 'Affidavit service ID is required.' });
      }

      const service = await affidavitRepo.getServiceByIdOrSlug(serviceIdOrSlug);
      if (!service || !service.isActive) {
        return res.status(404).json({ success: false, message: 'Selected affidavit service is invalid or inactive.' });
      }

      const requiresPayment = Boolean(service.paymentRequired) && Number(service.feeNgn || 0) > 0;
      if (!requiresPayment) {
        return res.json({
          success: true,
          alreadyUnlocked: true,
          paymentRequired: false,
          payment: null
        });
      }

      const user = await attestationRepo.ensureCustomerUser(req.auth!);
      if (!user) {
        return res.status(401).json({
          success: false,
          code: 'SESSION_EXPIRED',
          message: 'Customer account not found or session expired. Please sign out and sign in again.'
        });
      }

      // Guard against duplicate payment if customer already paid and hasn't used it yet
      const existingPaid = await affidavitRepo.findAvailableVerifiedPaymentForService(user.id, service.id);
      if (existingPaid) {
        return res.json({
          success: true,
          alreadyUnlocked: true,
          paymentRequired: true,
          payment: existingPaid,
          reference: existingPaid.reference,
          amountNgn: existingPaid.amountNgn,
          amountKobo: existingPaid.amountKobo
        });
      }

      const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
      if (!secretKey) {
        return res.status(503).json({
          success: false,
          code: 'GATEWAY_NOT_CONFIGURED',
          message:
            'Paystack payment gateway keys (PAYSTACK_SECRET_KEY and PAYSTACK_PUBLIC_KEY) are not configured on the server yet. Please configure them in Render Environment Variables.'
        });
      }

      const paystackEmail =
        user.email && !user.email.endsWith('.internal')
          ? user.email
          : (req.auth!.email && req.auth!.email.includes('@') ? req.auth!.email : 'payments@menmexdigital.com');

      const amountNgn = Math.max(100, Number(service.feeNgn || 5000));
      const amountKobo = amountNgn * 100;
      const reference = `PAY-AFF-${new Date().getFullYear()}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const paymentId = `aff-pay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const now = new Date().toISOString();

      await affidavitRepo.createPayment({
        id: paymentId,
        userId: user.id,
        affidavitServiceId: service.id,
        affidavitTitle: service.title,
        reference,
        gateway: 'paystack',
        amountKobo,
        amountNgn,
        currency: 'NGN',
        status: 'pending',
        applicationId: null,
        gatewayResponse: null,
        verifiedAt: null,
        createdAt: now
      });

      const callbackUrl = `${getBaseUrl(req)}/?affidavit_payment_ref=${encodeURIComponent(reference)}&affidavit_service=${encodeURIComponent(service.slug)}`;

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
            affidavitServiceId: service.id,
            affidavitTitle: service.title,
            studentName: user.fullName
          }
        })
      });

      const paystackJson = (await paystackRes.json()) as any;
      if (!paystackRes.ok || !paystackJson?.status || !paystackJson?.data?.authorization_url) {
        await affidavitRepo.updatePaymentStatus(paymentId, 'failed', paystackJson || { error: 'Initialize failed' });
        return res.status(502).json({
          success: false,
          message: paystackJson?.message || 'Unable to initialize Paystack transaction.'
        });
      }

      res.json({
        success: true,
        alreadyUnlocked: false,
        reference,
        amountNgn,
        amountKobo,
        authorizationUrl: paystackJson.data.authorization_url,
        accessCode: paystackJson.data.access_code,
        publicKey: process.env.PAYSTACK_PUBLIC_KEY || ''
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Payment initialization failed.' });
    }
  });

  app.post('/api/affidavits/payments/verify', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
      if (!secretKey) {
        return res.status(503).json({
          success: false,
          message: 'Paystack verification secret key is not configured on the server.'
        });
      }

      const reference = String(req.body?.reference || '').trim().slice(0, 100);
      if (!reference) {
        return res.status(400).json({ success: false, message: 'Payment reference is required.' });
      }

      const payment = await affidavitRepo.findPaymentByReference(reference);
      if (!payment) {
        return res.status(404).json({ success: false, message: 'Affidavit payment reference not found.' });
      }
      if (payment.userId !== req.auth!.userId && req.auth!.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'You are not authorized to verify this payment.' });
      }

      if (payment.status === 'verified') {
        if (payment.applicationId) {
          return res.status(400).json({
            success: false,
            message: 'This payment reference has already been used for a submitted affidavit application.'
          });
        }
        return res.json({
          success: true,
          message: 'Payment already verified. Affidavit application form unlocked.',
          payment
        });
      }

      const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${secretKey}`
        }
      });

      const verifyJson = (await verifyRes.json()) as any;
      const txData = verifyJson?.data;
      const gatewayStatus = String(txData?.status || '').toLowerCase();

      if (verifyRes.ok && verifyJson?.status === true && gatewayStatus === 'success') {
        const amountValid = Number(txData?.amount || 0) >= payment.amountKobo;
        const currencyValid = String(txData?.currency || '').toUpperCase() === 'NGN';
        const refMatches = txData?.reference === payment.reference;

        if (!amountValid || !currencyValid || !refMatches) {
          await affidavitRepo.updatePaymentStatus(payment.id, 'failed', {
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

        const updatedPayment = await affidavitRepo.updatePaymentStatus(payment.id, 'verified', {
          verificationMethod: 'paystack_api',
          paystackId: txData.id,
          channel: txData.channel,
          paidAt: txData.paid_at,
          gatewayStatus: txData.status,
          gatewayResponse: txData.gateway_response
        });

        return res.json({
          success: true,
          message: 'Payment verified successfully. Affidavit application form unlocked.',
          payment: updatedPayment
        });
      }

      const explicitlyFailed = gatewayStatus === 'failed' || gatewayStatus === 'reversed';
      if (explicitlyFailed) {
        const failedPayment = await affidavitRepo.updatePaymentStatus(payment.id, 'failed', {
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

      const pendingPayment = await affidavitRepo.updatePaymentStatus(payment.id, 'pending', {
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
      res.status(500).json({ success: false, message: err?.message || 'Server-side payment verification error.' });
    }
  });

  // 2. Reusable Customer Affidavit Profile (Authenticated)
  app.get('/api/affidavits/customer-profile', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const user = await attestationRepo.ensureCustomerUser(req.auth!);
      const userId = user?.id || req.auth!.userId;
      const profile = await affidavitRepo.getCustomerProfile(userId, {
        fullName: user?.fullName || req.auth!.name,
        email: user?.email || req.auth!.email,
        phoneNumber: user?.phoneNumber || ''
      });
      res.json({ success: true, profile });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load saved customer profile.' });
    }
  });

  app.put('/api/affidavits/customer-profile', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const user = await attestationRepo.ensureCustomerUser(req.auth!);
      if (!user) {
        return res.status(401).json({
          success: false,
          code: 'SESSION_EXPIRED',
          message: 'Customer session expired. Please sign in again.'
        });
      }
      const profile = await affidavitRepo.upsertCustomerProfile(user.id, req.body || {}, {
        fullName: user.fullName || req.auth!.name,
        email: user.email || req.auth!.email,
        phoneNumber: user.phoneNumber || ''
      });
      res.json({ success: true, profile });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to save customer profile.' });
    }
  });

  // 3. Secure Private Document Upload (JPG/PNG/PDF, <= 5MB, magic-byte checked, stored outside public webroot)
  app.post('/api/affidavits/documents/upload', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const customerUser = await attestationRepo.ensureCustomerUser(req.auth!);
      if (!customerUser) {
        return res.status(401).json({
          success: false,
          code: 'SESSION_EXPIRED',
          message: 'Customer session expired. Please sign in again.'
        });
      }
      const { applicationId, documentCategory, fileName, fileBase64 } = req.body || {};
      if (!fileName || !fileBase64 || !documentCategory) {
        return res.status(400).json({
          success: false,
          message: 'Document category, filename, and file content are required.'
        });
      }

      if (applicationId) {
        const appRecord = await affidavitRepo.getApplicationById(String(applicationId));
        if (!appRecord || appRecord.userId !== customerUser.id) {
          return res.status(403).json({ success: false, message: 'Cannot upload to another user application.' });
        }
      }

      const verified = inspectAndDecodeBase64File(fileBase64);
      if (!verified) {
        return res.status(400).json({
          success: false,
          message: 'Invalid file format or file exceeds 5MB limit. Only genuine JPG, PNG, and PDF files are accepted.'
        });
      }

      const safeOwnerFolder = customerUser.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const storedFileName = `${crypto.randomUUID()}${verified.extension}`;
      const relativePath = path.join(safeOwnerFolder, storedFileName);
      const targetPath = resolveConfinedPath(relativePath);

      const folderPath = path.dirname(targetPath);
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }
      fs.writeFileSync(targetPath, verified.buffer);

      const safeOriginalName = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120) || `document${verified.extension}`;
      const docRecord = await affidavitRepo.saveDocumentRecord(
        {
          id: `aff-doc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          applicationId: applicationId ? String(applicationId) : null,
          userId: customerUser.id,
          documentCategory: String(documentCategory).trim().slice(0, 80),
          originalFileName: safeOriginalName,
          storedRelativePath: relativePath,
          mimeType: verified.mimeType,
          fileSize: verified.buffer.length,
          sha256Checksum: verified.sha256,
          uploadedByRole: req.auth!.role === 'admin' ? 'admin' : 'student',
          isFinalProcessed: false,
          createdAt: new Date().toISOString()
        },
        verified.buffer
      );

      const responseDoc = { ...docRecord };
      delete responseDoc.storedRelativePath;
      res.status(201).json({ success: true, document: responseDoc });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Secure upload failed.' });
    }
  });

  app.delete('/api/affidavits/documents/:docId', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const doc = await affidavitRepo.getDocumentById(req.params.docId);
      if (!doc) {
        return res.status(404).json({ success: false, message: 'Document not found.' });
      }
      if (doc.userId !== req.auth!.userId && req.auth!.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Unauthorized document deletion attempt.' });
      }
      if (doc.isFinalProcessed && req.auth!.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Processed official files cannot be deleted.' });
      }

      if (doc.storedRelativePath) {
        try {
          const fullPath = resolveConfinedPath(doc.storedRelativePath);
          if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
        } catch {
          // ignore if missing on disk
        }
      }
      await affidavitRepo.deleteDocumentRecord(doc.id);
      res.json({ success: true, message: 'Document removed.' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Unable to delete document.' });
    }
  });

  // Strict authenticated download/preview for owner OR admin
  app.get('/api/affidavits/documents/:docId/download', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const doc = await affidavitRepo.getDocumentById(req.params.docId);
      if (!doc) {
        return res.status(404).json({ success: false, message: 'Document not found.' });
      }
      if (req.auth!.role !== 'admin' && doc.userId !== req.auth!.userId) {
        return res.status(403).json({ success: false, message: 'Access denied to this document.' });
      }

      // Strict release gate: customers cannot download unapproved/incomplete final processed documents
      if (req.auth!.role !== 'admin' && doc.isFinalProcessed && doc.applicationId) {
        const parentApp = await affidavitRepo.getApplicationById(doc.applicationId, { forCustomer: true });
        if (!parentApp || parentApp.status !== 'Completed') {
          return res.status(403).json({
            success: false,
            message: 'This document is not yet approved for customer release.'
          });
        }
      }

      const inline = req.query.inline === '1';
      const safeName = (doc.originalFileName || 'document').replace(/["\r\n]/g, '');
      const resolvedMime = resolveResponseMime(doc.mimeType, safeName);
      res.setHeader('Content-Type', resolvedMime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Type');
      res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${safeName}"`);

      if (doc.storedRelativePath) {
        try {
          const fullPath = resolveConfinedPath(doc.storedRelativePath);
          if (fs.existsSync(fullPath) && fs.statSync(fullPath).size > 0) {
            return res.sendFile(fullPath);
          }
        } catch {
          // fall through to PostgreSQL BYTEA fallback
        }
      }

      // Persistent PostgreSQL BYTEA fallback if ephemeral server disk was recycled or empty
      const dbBytes = await affidavitRepo.getDocumentFileBytes(doc.id);
      if (dbBytes && dbBytes.length > 0) {
        res.setHeader('Content-Length', String(dbBytes.length));
        return res.send(dbBytes);
      }

      return res.status(404).json({ success: false, message: 'Stored file missing on server.' });
    } catch (err: any) {
      return res.status(403).json({ success: false, message: err?.message || 'Invalid file access request.' });
    }
  });

  // Expiring HMAC-signed download endpoint for emailed official certificate links (strict owner + release verification)
  app.get('/api/affidavits/documents/:docId/secure-download', async (req, res) => {
    try {
      const token = String(req.query.token || '').trim();
      const verified = verifyDocumentDownloadToken(token);
      if (!verified || verified.docId !== req.params.docId) {
        return res.status(403).json({
          success: false,
          message: 'This download link is invalid or has expired. Please sign in to your MenMex dashboard to download your document.'
        });
      }

      const doc = await affidavitRepo.getDocumentById(verified.docId);
      if (!doc || doc.userId !== verified.userId || doc.applicationId !== verified.appId || !doc.isFinalProcessed) {
        return res.status(403).json({ success: false, message: 'Access denied to this document.' });
      }

      const parentApp = await affidavitRepo.getApplicationById(verified.appId, { forCustomer: true });
      if (!parentApp || parentApp.userId !== verified.userId || parentApp.status !== 'Completed') {
        return res.status(403).json({
          success: false,
          message: 'This document is not currently available for download.'
        });
      }

      const safeName = (doc.originalFileName || 'document').replace(/["\r\n]/g, '');
      res.setHeader('Content-Type', resolveResponseMime(doc.mimeType, safeName));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);

      if (doc.storedRelativePath) {
        try {
          const fullPath = resolveConfinedPath(doc.storedRelativePath);
          if (fs.existsSync(fullPath) && fs.statSync(fullPath).size > 0) {
            return res.sendFile(fullPath);
          }
        } catch {
          // fall through to PostgreSQL BYTEA fallback
        }
      }
      const dbBytes = await affidavitRepo.getDocumentFileBytes(doc.id);
      if (dbBytes && dbBytes.length > 0) {
        res.setHeader('Content-Length', String(dbBytes.length));
        return res.send(dbBytes);
      }
      return res.status(404).json({ success: false, message: 'Stored document file is unavailable.' });
    } catch (err: any) {
      return res.status(403).json({ success: false, message: err?.message || 'Unable to verify download link.' });
    }
  });

  // 4. Customer Affidavit Applications
  app.get('/api/affidavits/applications', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const customerUser = await attestationRepo.ensureCustomerUser(req.auth!);
      const effectiveUserId = customerUser?.id || req.auth!.userId;
      const applications = await affidavitRepo.listApplicationsByUser(effectiveUserId);
      res.json({ success: true, applications });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load affidavit applications.' });
    }
  });

  app.get('/api/affidavits/applications/:id', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const isAdmin = req.auth!.role === 'admin';
      const appRecord = await affidavitRepo.getApplicationById(req.params.id, { forCustomer: !isAdmin });
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      if (!isAdmin && appRecord.userId !== req.auth!.userId) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
      res.json({ success: true, application: appRecord });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Unable to retrieve application.' });
    }
  });

  app.post('/api/affidavits/applications', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const user = await attestationRepo.ensureCustomerUser(req.auth!);
      if (!user) {
        return res.status(401).json({
          success: false,
          code: 'SESSION_EXPIRED',
          message: 'Customer session expired or account not found. Please sign in again.'
        });
      }
      const userId = user.id;
      const {
        affidavitServiceId,
        customerInfo,
        answers,
        documentIds,
        declarationConfirmed,
        paymentReference,
        paymentId
      } = req.body || {};

      if (!affidavitServiceId || !declarationConfirmed) {
        return res.status(400).json({
          success: false,
          message: 'Please select an affidavit type and confirm the accuracy declaration before submitting.'
        });
      }

      const service = await affidavitRepo.getServiceByIdOrSlug(String(affidavitServiceId));
      if (!service || !service.isActive) {
        return res.status(404).json({ success: false, message: 'Selected service is invalid or inactive.' });
      }
      if (service.isReady === false) {
        return res.status(400).json({
          success: false,
          message: service.readinessReason || 'This service is incomplete and cannot accept applications yet.'
        });
      }

      // STRICT SERVER-SIDE PAYMENT GATE: Verify paid & unconsumed Paystack transaction when payment is required
      const requiresPayment = Boolean(service.paymentRequired) && Number(service.feeNgn || 0) > 0;
      let verifiedPayment = null;
      if (requiresPayment) {
        if (paymentReference) {
          verifiedPayment = await affidavitRepo.findPaymentByReference(String(paymentReference));
        } else if (paymentId) {
          verifiedPayment = await affidavitRepo.findPaymentById(String(paymentId));
        } else {
          verifiedPayment = await affidavitRepo.findAvailableVerifiedPaymentForService(userId, service.id);
        }

        if (
          !verifiedPayment ||
          verifiedPayment.userId !== userId ||
          verifiedPayment.affidavitServiceId !== service.id ||
          verifiedPayment.status !== 'verified' ||
          Boolean(verifiedPayment.applicationId)
        ) {
          return res.status(402).json({
            success: false,
            code: 'PAYMENT_REQUIRED',
            message: `Verified Paystack payment (₦${Number(service.feeNgn).toLocaleString()}) is required before submitting ${service.title}.`
          });
        }
      }

      const submissionLockKey = verifiedPayment?.id ? `pay:${verifiedPayment.id}` : `free:${userId}:${service.id}`;
      if (activeSubmissionsInFlight.has(submissionLockKey)) {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_SUBMISSION',
          message: 'Your application is already being submitted. Please wait a moment and check My Applications.'
        });
      }
      activeSubmissionsInFlight.add(submissionLockKey);

      try {
        const rawWhatsappInput = String(
          req.body?.whatsappNumber ?? customerInfo?.whatsappNumber ?? ''
        ).trim();
        const whatsappEnabled = service.whatsappContactEnabled ?? true;
        const normalizedWhatsapp =
          whatsappEnabled && rawWhatsappInput ? formatWhatsAppForStorage(rawWhatsappInput) : '';
        const customerSnapshot: Partial<CustomerAffidavitProfile> = {
          ...(customerInfo || {}),
          ...(whatsappEnabled ? { whatsappNumber: normalizedWhatsapp } : {})
        };
        const submittedAnswers = Array.isArray(answers) ? answers : [];
        const validation = await validateDynamicApplicationSubmission({
          service,
          userId,
          customerInfo: customerSnapshot,
          submittedAnswers,
          documentIds: Array.isArray(documentIds) ? documentIds.map(String) : [],
          affidavitRepo
        });
        if (!validation.ok) {
          return res.status(400).json({ success: false, message: validation.message });
        }

        await affidavitRepo.upsertCustomerProfile(userId, customerSnapshot, {
          fullName: user.fullName || req.auth!.name,
          email: user.email || req.auth!.email,
          phoneNumber: user.phoneNumber || ''
        });

        const fieldMap = new Map((service.fields || []).map((f) => [f.fieldKey, f]));
        const isNinSummarySvc =
          service.id === 'svc-nin-information-summary' ||
          service.templateId === 'tpl-nin-information-summary';
        const filteredSubmittedAnswers = isNinSummarySvc
          ? submittedAnswers.filter((a: any) => !['issue_date', 'tax_id_ref', 'additional_notes'].includes(String(a?.fieldKey || '')))
          : submittedAnswers;
        const normalizedAnswers = filteredSubmittedAnswers.map((a: any) => ({
          fieldKey: String(a.fieldKey || ''),
          fieldLabel: fieldMap.get(String(a.fieldKey || ''))?.label || String(a.fieldLabel || a.fieldKey || ''),
          fieldValue: String(a.fieldValue ?? '').trim()
        }));

        const categories = await attestationRepo.listDocumentCategories(true);
        const catRecord = categories.find((c) => c.id === (service.categoryId || 'cat-affidavits-attestations'));

        const created = await affidavitRepo.createApplication({
          userId,
          service,
          categoryName: catRecord?.title || service.categoryGroup,
          customerInfoSnapshot: customerSnapshot,
          whatsappNumber: normalizedWhatsapp || null,
          answers: normalizedAnswers,
          documentIds: validation.linkedDocIds,
          declarationConfirmed: Boolean(declarationConfirmed),
          actorName: user.fullName || req.auth!.name,
          paymentId: verifiedPayment?.id || null,
          paymentReference: verifiedPayment?.reference || null
        });

        if (notifyHook) {
          const applicantFullName =
            `${customerSnapshot.firstName || ''} ${customerSnapshot.surname || ''}`.trim() || req.auth!.name;
          await notifyHook(
            `[SERVICE] ${created.referenceNumber}`,
            applicantFullName,
            String(customerSnapshot.phoneNumber || user?.phoneNumber || ''),
            String(customerSnapshot.email || user?.email || ''),
            `New application submitted for ${service.title} (${created.referenceNumber})`,
            {
              eventType: 'new_application',
              dedupeKey: `service_app:${created.id}`,
              referenceNumber: created.referenceNumber,
              serviceTitle: service.title,
              categoryName: catRecord?.title || service.categoryGroup,
              submittedAt: created.createdAt
            }
          ).catch(() => {});
        }

        res.status(201).json({ success: true, application: created });
      } finally {
        activeSubmissionsInFlight.delete(submissionLockKey);
      }
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to submit service application.' });
    }
  });

  app.put('/api/affidavits/applications/:id', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const existing = await affidavitRepo.getApplicationById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      if (existing.userId !== req.auth!.userId) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
      if (
        ![
          'Pending',
          'Correction Required',
          'Requires Correction',
          'Awaiting Supporting Documents',
          'Awaiting Additional Information',
          'Submitted',
          'Awaiting Processing',
          'Pending Review',
          'Awaiting Payment'
        ].includes(existing.status)
      ) {
        return res.status(400).json({
          success: false,
          message: `Application in status "${existing.status}" cannot be edited by customer.`
        });
      }

      const { customerInfo, answers, documentIds, declarationConfirmed } = req.body || {};
      const service = await affidavitRepo.getServiceByIdOrSlug(existing.affidavitServiceId);
      const submittedAnswers = Array.isArray(answers) ? answers : [];
      const whatsappEnabledOnEdit = service ? (service.whatsappContactEnabled ?? true) : true;
      const incomingWhatsappRaw = String(
        req.body?.whatsappNumber ?? customerInfo?.whatsappNumber ?? existing.whatsappNumber ?? existing.customerInfoSnapshot?.whatsappNumber ?? ''
      ).trim();
      const normalizedEditWhatsapp = whatsappEnabledOnEdit
        ? (incomingWhatsappRaw ? formatWhatsAppForStorage(incomingWhatsappRaw) : '')
        : String(existing.whatsappNumber ?? existing.customerInfoSnapshot?.whatsappNumber ?? '').trim();
      const mergedCustomerInfo: Partial<CustomerAffidavitProfile> = {
        ...(customerInfo || existing.customerInfoSnapshot || {}),
        ...(normalizedEditWhatsapp ? { whatsappNumber: normalizedEditWhatsapp } : whatsappEnabledOnEdit ? { whatsappNumber: '' } : {})
      };

      if (service) {
        const validation = await validateDynamicApplicationSubmission({
          service,
          userId: req.auth!.userId,
          customerInfo: mergedCustomerInfo,
          submittedAnswers,
          documentIds: Array.isArray(documentIds) ? documentIds.map(String) : [],
          affidavitRepo
        });
        if (!validation.ok) {
          return res.status(400).json({ success: false, message: validation.message });
        }
      }

      const fieldMap = new Map((service?.fields || []).map((f) => [f.fieldKey, f]));
      const isNinSummarySvc =
        service?.id === 'svc-nin-information-summary' ||
        service?.templateId === 'tpl-nin-information-summary';
      const filteredSubmittedAnswers = isNinSummarySvc
        ? submittedAnswers.filter((a: any) => !['issue_date', 'tax_id_ref', 'additional_notes'].includes(String(a?.fieldKey || '')))
        : submittedAnswers;
      const normalizedAnswers = filteredSubmittedAnswers.map((a: any) => ({
        fieldKey: String(a.fieldKey || ''),
        fieldLabel: fieldMap.get(String(a.fieldKey || ''))?.label || String(a.fieldLabel || a.fieldKey || ''),
        fieldValue: String(a.fieldValue ?? '').trim()
      }));

      const user = await attestationRepo.findUserById(req.auth!.userId);
      if (customerInfo) {
        await affidavitRepo.upsertCustomerProfile(req.auth!.userId, mergedCustomerInfo, {
          fullName: user?.fullName || req.auth!.name,
          email: user?.email || req.auth!.email,
          phoneNumber: user?.phoneNumber || ''
        });
      }

      const updated = await affidavitRepo.updateApplicationByCustomer(existing.id, req.auth!.userId, {
        customerInfoSnapshot: mergedCustomerInfo,
        whatsappNumber: normalizedEditWhatsapp || null,
        answers: normalizedAnswers,
        documentIds: Array.isArray(documentIds) ? documentIds.map(String) : [],
        declarationConfirmed: declarationConfirmed ?? existing.declarationConfirmed,
        actorName: user?.fullName || req.auth!.name
      });

      res.json({ success: true, application: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to update application.' });
    }
  });

  // 5. Document Templates CRUD & Live PDF Preview (Strictly Protected by requireAdmin)
  app.get('/api/admin/document-templates', requirePermission(['manage_documents', 'manage_services', 'manage_applications']), async (_req, res) => {
    try {
      const templates = await affidavitRepo.listTemplates(true);
      res.json({ success: true, templates });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load document templates.' });
    }
  });

  app.post('/api/admin/document-templates/preview-pdf', requirePermission(['manage_documents', 'manage_services']), async (req, res) => {
    try {
      const body = req.body || {};
      const templatePayload = body.templateId
        ? await affidavitRepo.getTemplateById(String(body.templateId))
        : {
            id: 'preview',
            name: String(body.name || 'Preview Template'),
            description: String(body.description || ''),
            headerBannerText: String(body.headerBannerText ?? 'MENMEX DIGITAL SOLUTION TEAM'),
            subHeaderText: String(body.subHeaderText ?? ''),
            recipientBlock: String(body.recipientBlock ?? ''),
            documentTitle: String(body.documentTitle ?? 'OFFICIAL DOCUMENT'),
            bodyBlocks: Array.isArray(body.bodyBlocks) ? body.bodyBlocks : [],
            footerSignatureText: String(body.footerSignatureText ?? ''),
            fontFamily: body.fontFamily === 'Helvetica' ? ('Helvetica' as const) : ('Times' as const),
            titleFontSize: Number(body.titleFontSize ?? 15),
            bodyFontSize: Number(body.bodyFontSize ?? 11),
            lineGap: Number(body.lineGap ?? 4),
            marginTop: Number(body.marginTop ?? 56),
            marginRight: Number(body.marginRight ?? 56),
            marginBottom: Number(body.marginBottom ?? 56),
            marginLeft: Number(body.marginLeft ?? 56),
            showReferenceHeader: body.showReferenceHeader !== false,
            showSubmissionDate: body.showSubmissionDate !== false,
            fieldMappings: body.fieldMappings && typeof body.fieldMappings === 'object' ? body.fieldMappings : {},
            isActive: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };

      if (!templatePayload) {
        return res.status(404).json({ success: false, message: 'Template not found for preview.' });
      }

      const application = body.applicationId
        ? await affidavitRepo.getApplicationById(String(body.applicationId))
        : null;
      const service = application
        ? await affidavitRepo.getServiceByIdOrSlug(application.affidavitServiceId)
        : isNinInformationSummaryTemplate(templatePayload)
        ? await affidavitRepo.getServiceByIdOrSlug('svc-nin-information-summary')
        : null;
      const rawDocs = application
        ? (
            await Promise.all((application.documents || []).map((d) => affidavitRepo.getDocumentById(d.id)))
          ).filter((d): d is NonNullable<typeof d> => Boolean(d))
        : [];

      const passportDocId = application?.customerInfoSnapshot?.passportPhotoDocId
        ? String(application.customerInfoSnapshot.passportPhotoDocId)
        : rawDocs.find((d) => d.documentCategory === 'passport_photo')?.id || null;
      const passportPhotoBufferOverride = passportDocId
        ? await affidavitRepo.getDocumentFileBytes(passportDocId)
        : null;
      const branding = getResolvedEmailBranding(getBaseUrl(req));

      const isNinSummary = isNinInformationSummaryTemplate(templatePayload);
      const backendIssueDate =
        service && service.configuredIssueDate !== undefined
          ? service.configuredIssueDate
          : templatePayload.fieldMappings?.configuredIssueDate || '';
      const effectiveIssueDate = isNinSummary
        ? String(body.issueDate !== undefined ? body.issueDate : backendIssueDate).trim() || null
        : body.issueDate
        ? String(body.issueDate).trim()
        : null;

      if (isNinSummary && application) {
        const snap = application.customerInfoSnapshot || {};
        const missingFields: string[] = [];
        if (!String(snap.surname || '').trim()) missingFields.push('Surname');
        if (!String(snap.firstName || '').trim()) missingFields.push('First Name');
        if (!String(snap.gender || '').trim()) missingFields.push('Gender');
        if (!String(snap.residentialAddress || '').trim()) missingFields.push('Residential Address');
        if (!String(snap.stateOfOrigin || '').trim()) missingFields.push('State');
        if (!String(snap.lga || '').trim()) missingFields.push('LGA');
        const submittedNin =
          (application.answers || []).find((a) => a.fieldKey === 'nin_number')?.fieldValue ||
          snap.idNumber ||
          '';
        if (!String(submittedNin).trim()) missingFields.push('NIN');
        if (missingFields.length > 0) {
          return res.status(400).json({
            success: false,
            message: `Cannot preview NIN Information Summary PDF. Missing required customer field(s): ${missingFields.join(', ')}.`
          });
        }
        if (!passportPhotoBufferOverride || passportPhotoBufferOverride.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Cannot preview NIN Information Summary PDF without the customer uploaded passport photograph.'
          });
        }
        if (!effectiveIssueDate) {
          return res.status(400).json({
            success: false,
            message: 'Administrator-configured Issue Date is not set. Configure Issue Date on the service before generating this PDF.'
          });
        }
      }

      const { buffer } = await generateDynamicPdfBuffer({
        template: templatePayload,
        application,
        service,
        categoryName: application?.categoryNameSnapshot,
        uploadRootDir: AFFIDAVIT_UPLOAD_ROOT,
        isPreviewSample: !application,
        rawDocumentsWithPaths: rawDocs,
        authorisedOfficerNameOverride: body.authorisedOfficerName ? String(body.authorisedOfficerName).trim() : null,
        issueDateOverride: effectiveIssueDate,
        councilHeaderOverride: body.councilHeader ? String(body.councilHeader).trim() : null,
        signingTitleOverride: body.signingTitle ? String(body.signingTitle).trim() : null,
        passportPhotoBufferOverride,
        portalUrl: branding.publicAppUrl,
        supportEmail: branding.supportEmail,
        supportPhone: branding.supportPhone
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', 'inline; filename="template_preview.pdf"');
      res.send(buffer);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Unable to generate PDF preview.' });
    }
  });

  app.post('/api/admin/document-templates', requirePermission(['manage_documents', 'manage_services']), async (req: AuthenticatedRequest, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (name.length < 2) {
        return res.status(400).json({ success: false, message: 'Template name is required.' });
      }
      const created = await affidavitRepo.createTemplate(req.body || {});
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_document_template_created',
        details: { templateId: created.id, name: created.name },
        createdAt: new Date().toISOString()
      });
      res.status(201).json({ success: true, template: created });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to create document template.' });
    }
  });

  app.put('/api/admin/document-templates/:id', requirePermission(['manage_documents', 'manage_services']), async (req, res) => {
    try {
      const updated = await affidavitRepo.updateTemplate(req.params.id, req.body || {});
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Document template not found.' });
      }
      res.json({ success: true, template: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to update document template.' });
    }
  });

  app.post('/api/admin/document-templates/:id/duplicate', requirePermission(['manage_documents', 'manage_services']), async (req, res) => {
    try {
      const existing = await affidavitRepo.getTemplateById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Template not found.' });
      }
      const { id: _id, createdAt: _ca, updatedAt: _ua, sampleFilePath: _sp, ...rest } = existing;
      const duplicated = await affidavitRepo.createTemplate({
        ...rest,
        name: `${existing.name} (Copy)`,
        sampleFileName: null,
        sampleFileMime: null,
        sampleFilePath: null
      });
      res.status(201).json({ success: true, template: duplicated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to duplicate template.' });
    }
  });

  app.post('/api/admin/document-templates/:id/sample-upload', requirePermission(['manage_documents', 'manage_services']), async (req, res) => {
    try {
      const existing = await affidavitRepo.getTemplateById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Document template not found.' });
      }
      const { fileName, fileBase64 } = req.body || {};
      if (!fileName || !fileBase64) {
        return res.status(400).json({ success: false, message: 'Sample file name and base64 content are required.' });
      }
      const verified = inspectAndDecodeBase64File(fileBase64);
      if (!verified) {
        return res.status(400).json({
          success: false,
          message: 'Invalid sample file format or size > 5MB. Upload PDF, JPG, or PNG.'
        });
      }

      const relPath = path.join('template_samples', `sample-${existing.id}-${crypto.randomUUID()}${verified.extension}`);
      const fullPath = resolveConfinedPath(relPath);
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(fullPath, verified.buffer);

      const safeName =
        path.basename(String(fileName)).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120) ||
        `sample${verified.extension}`;

      const updated = await affidavitRepo.updateTemplate(existing.id, {
        sampleFileName: safeName,
        sampleFileMime: verified.mimeType,
        sampleFilePath: relPath
      });
      res.json({ success: true, template: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to upload template sample.' });
    }
  });

  app.get('/api/admin/document-templates/:id/sample-download', requirePermission(['manage_documents', 'manage_services']), async (req, res) => {
    try {
      const existing = await affidavitRepo.getTemplateById(req.params.id);
      if (!existing || !existing.sampleFilePath) {
        return res.status(404).json({ success: false, message: 'Template sample file not found.' });
      }
      const fullPath = resolveConfinedPath(existing.sampleFilePath);
      if (!fs.existsSync(fullPath)) {
        return res.status(404).json({ success: false, message: 'Sample file missing on disk.' });
      }
      const safeName = (existing.sampleFileName || 'sample.pdf').replace(/["\r\n]/g, '');
      res.setHeader('Content-Type', existing.sampleFileMime || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
      return res.sendFile(fullPath);
    } catch (err: any) {
      res.status(403).json({ success: false, message: err?.message || 'Unable to access template sample.' });
    }
  });

  app.delete('/api/admin/document-templates/:id', requirePermission(['manage_documents', 'manage_services']), async (req: AuthenticatedRequest, res) => {
    try {
      const existing = await affidavitRepo.getTemplateById(req.params.id);
      const result = await affidavitRepo.deleteTemplate(req.params.id);
      if (!result.deleted) {
        const status = result.code === 'NOT_FOUND' ? 404 : 400;
        return res.status(status).json({ success: false, message: result.message });
      }
      if (existing?.sampleFilePath) {
        try {
          const fp = resolveConfinedPath(existing.sampleFilePath);
          if (fs.existsSync(fp)) fs.unlinkSync(fp);
        } catch {
          // ignore cleanup miss
        }
      }
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_document_template_deleted',
        details: { templateId: req.params.id },
        createdAt: new Date().toISOString()
      });
      res.json({ success: true, message: result.message });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to delete document template.' });
    }
  });

  // 6. Admin Service & Dynamic Field Routes (Strictly protected by requireAdmin)
  app.get('/api/admin/affidavits/services', requirePermission(['manage_services', 'manage_applications']), async (_req, res) => {
    try {
      const services = await affidavitRepo.listServices(true);
      res.json({ success: true, services });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load service catalogue.' });
    }
  });

  app.put('/api/admin/affidavits/services/bulk-pricing', requirePermission('manage_services'), async (req, res) => {
    try {
      const feeNgn = Math.max(0, Number(req.body?.feeNgn ?? 5000));
      const paymentRequired = Boolean(req.body?.paymentRequired ?? true);
      const services = await affidavitRepo.bulkUpdatePricing(feeNgn, paymentRequired);
      res.json({ success: true, services });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to bulk update fees.' });
    }
  });

  app.post('/api/admin/affidavits/services', requirePermission('manage_services'), async (req: AuthenticatedRequest, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      if (title.length < 3) {
        return res.status(400).json({ success: false, message: 'Service title is required (min 3 characters).' });
      }
      if (req.body?.categoryId) {
        const categories = await attestationRepo.listDocumentCategories(true);
        if (!categories.some((c) => c.id === req.body.categoryId)) {
          return res.status(400).json({ success: false, message: 'Selected document category does not exist.' });
        }
      }
      if (req.body?.templateId) {
        const tpl = await affidavitRepo.getTemplateById(String(req.body.templateId));
        if (!tpl) {
          return res.status(400).json({ success: false, message: 'Selected document template does not exist.' });
        }
      }
      const created = await affidavitRepo.createService(req.body || {});
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_affidavit_service_created',
        details: { serviceId: created.id, title: created.title, categoryId: created.categoryId, fulfilmentMethod: created.fulfilmentMethod },
        createdAt: new Date().toISOString()
      });
      res.status(201).json({ success: true, service: created, message: `Added "${created.title}" to service catalogue.` });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to create service.' });
    }
  });

  app.put('/api/admin/affidavits/services/:id', requirePermission('manage_services'), async (req, res) => {
    try {
      if (req.body?.categoryId) {
        const categories = await attestationRepo.listDocumentCategories(true);
        if (!categories.some((c) => c.id === req.body.categoryId)) {
          return res.status(400).json({ success: false, message: 'Selected document category does not exist.' });
        }
      }
      if (req.body?.templateId) {
        const tpl = await affidavitRepo.getTemplateById(String(req.body.templateId));
        if (!tpl) {
          return res.status(400).json({ success: false, message: 'Selected document template does not exist.' });
        }
      }
      if (Array.isArray(req.body?.fields)) {
        await affidavitRepo.replaceServiceFields(req.params.id, req.body.fields);
      }
      const updated = await affidavitRepo.updateServiceMetadata(req.params.id, req.body || {});
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Service not found.' });
      }
      res.json({ success: true, service: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to update service.' });
    }
  });

  const SERVICE_IMAGE_CACHE_MAX = 200;
  type CachedServiceImage = {
    buffer: Buffer;
    mimeType: string;
    etag: string;
    aliases: string[];
  };
  const serviceImageCache = new Map<string, CachedServiceImage>();

  const computeImageEtag = (buffer: Buffer): string =>
    `"${crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 16)}"`;

  const setServiceImageCache = (
    keys: Array<string | undefined | null>,
    entry: { buffer: Buffer; mimeType: string; etag: string }
  ) => {
    const uniqueKeys = Array.from(new Set(keys.filter((k): k is string => Boolean(k))));
    if (uniqueKeys.length === 0) return;
    if (serviceImageCache.size >= SERVICE_IMAGE_CACHE_MAX) {
      const oldestKey = serviceImageCache.keys().next().value;
      if (oldestKey) serviceImageCache.delete(oldestKey);
    }
    const payload: CachedServiceImage = { ...entry, aliases: uniqueKeys };
    for (const key of uniqueKeys) {
      serviceImageCache.set(key, payload);
    }
  };

  const invalidateServiceImageCache = (...keys: Array<string | undefined | null>) => {
    const queue = keys.filter((k): k is string => Boolean(k));
    const seen = new Set<string>();
    while (queue.length > 0) {
      const key = queue.pop()!;
      if (seen.has(key)) continue;
      seen.add(key);
      const cached = serviceImageCache.get(key);
      if (cached) {
        serviceImageCache.delete(key);
        for (const alias of cached.aliases) {
          if (!seen.has(alias)) queue.push(alias);
        }
      }
    }
  };

  const sendCachedServiceImage = (
    req: { query: Record<string, any>; headers: Record<string, any> },
    res: any,
    entry: { buffer: Buffer; mimeType: string; etag: string }
  ) => {
    const hasVersion = typeof req.query.v === 'string' && req.query.v.trim().length > 0;
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('ETag', entry.etag);
    res.setHeader(
      'Cache-Control',
      hasVersion ? 'public, max-age=31536000, immutable' : 'public, max-age=86400'
    );
    if (req.headers['if-none-match'] === entry.etag) {
      return res.status(304).end();
    }
    return res.send(entry.buffer);
  };

  // Public endpoint to serve a service's uploaded card picture (memory cache -> disk -> PostgreSQL fallback)
  app.get('/api/affidavits/services/:id/image', async (req, res) => {
    try {
      const reqKey = req.params.id;
      const cached = serviceImageCache.get(reqKey);
      if (cached) {
        return sendCachedServiceImage(req, res, cached);
      }

      const img = await affidavitRepo.getServiceImage(reqKey);
      if (!img || (!img.imagePath && !img.imageData)) {
        return res.status(404).json({ success: false, message: 'Service image not found.' });
      }
      const mimeType = img.imageMime || 'image/jpeg';

      if (img.imagePath) {
        try {
          const fullPath = resolveConfinedPath(img.imagePath);
          if (fs.existsSync(fullPath)) {
            const buffer = fs.readFileSync(fullPath);
            const entry = { buffer, mimeType, etag: computeImageEtag(buffer) };
            setServiceImageCache([reqKey], entry);
            return sendCachedServiceImage(req, res, entry);
          }
        } catch {
          // fall through to DB fallback if available
        }
      }

      if (img.imageData) {
        const buffer = Buffer.from(img.imageData, 'base64');
        if (img.imagePath) {
          try {
            const fullPath = resolveConfinedPath(img.imagePath);
            const dir = path.dirname(fullPath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(fullPath, buffer);
          } catch {
            // non-fatal disk re-cache miss
          }
        }
        const entry = { buffer, mimeType, etag: computeImageEtag(buffer) };
        setServiceImageCache([reqKey], entry);
        return sendCachedServiceImage(req, res, entry);
      }

      return res.status(404).json({ success: false, message: 'Service image missing on disk.' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Unable to load service image.' });
    }
  });

  app.post('/api/admin/affidavits/services/:id/image', requirePermission('manage_services'), async (req: AuthenticatedRequest, res) => {
    try {
      const existing = await affidavitRepo.getServiceByIdOrSlug(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Service not found.' });
      }
      const { fileBase64 } = req.body || {};
      const verified = inspectAndDecodeServiceImage(fileBase64);
      if (!verified) {
        return res.status(400).json({
          success: false,
          message: 'Please upload a valid JPG, PNG, or WEBP image (max 5MB).'
        });
      }

      const safeId = existing.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const relPath = path.join('service_images', `svc-${safeId}-${crypto.randomUUID()}${verified.extension}`);
      const fullPath = resolveConfinedPath(relPath);
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(fullPath, verified.buffer);

      const imageUrl = `/api/affidavits/services/${encodeURIComponent(existing.id)}/image?v=${Date.now()}`;
      const { previousPath, service: updated } = await affidavitRepo.updateServiceImage(existing.id, {
        imageUrl,
        imageMime: verified.mimeType,
        imagePath: relPath,
        imageData: verified.base64
      });

      invalidateServiceImageCache(req.params.id, existing.id, existing.slug);
      setServiceImageCache([req.params.id, existing.id, existing.slug], {
        buffer: verified.buffer,
        mimeType: verified.mimeType,
        etag: computeImageEtag(verified.buffer)
      });

      if (previousPath && previousPath !== relPath) {
        try {
          const prevFull = resolveConfinedPath(previousPath);
          if (fs.existsSync(prevFull)) fs.unlinkSync(prevFull);
        } catch {
          // ignore cleanup miss
        }
      }

      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_service_image_updated',
        details: { serviceId: existing.id, imageUrl },
        createdAt: new Date().toISOString()
      });

      res.json({ success: true, service: updated, imageUrl, message: 'Service card picture updated.' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to upload service image.' });
    }
  });

  app.delete('/api/admin/affidavits/services/:id/image', requirePermission('manage_services'), async (req: AuthenticatedRequest, res) => {
    try {
      const { previousPath, service: updated } = await affidavitRepo.updateServiceImage(req.params.id, {
        imageUrl: null,
        imageMime: null,
        imagePath: null,
        imageData: null
      });
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Service not found.' });
      }
      invalidateServiceImageCache(req.params.id, updated.id, updated.slug);
      if (previousPath) {
        try {
          const prevFull = resolveConfinedPath(previousPath);
          if (fs.existsSync(prevFull)) fs.unlinkSync(prevFull);
        } catch {
          // ignore cleanup miss
        }
      }
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_service_image_removed',
        details: { serviceId: req.params.id },
        createdAt: new Date().toISOString()
      });
      res.json({ success: true, service: updated, message: 'Service card picture removed.' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to remove service image.' });
    }
  });

  app.delete('/api/admin/affidavits/services/:id', requirePermission('manage_services'), async (req: AuthenticatedRequest, res) => {
    try {
      const prevImage = await affidavitRepo.getServiceImage(req.params.id);
      const result = await affidavitRepo.deleteService(req.params.id);
      if (!result.deleted) {
        const status = result.code === 'NOT_FOUND' ? 404 : 400;
        return res.status(status).json({ success: false, message: result.message });
      }
      serviceImageCache.clear();
      if (prevImage?.imagePath) {
        try {
          const prevFull = resolveConfinedPath(prevImage.imagePath);
          if (fs.existsSync(prevFull)) fs.unlinkSync(prevFull);
        } catch {
          // ignore cleanup miss
        }
      }
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_affidavit_service_deleted',
        details: { serviceId: req.params.id, message: result.message },
        createdAt: new Date().toISOString()
      });
      res.json({ success: true, message: result.message });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to delete service.' });
    }
  });

  app.put('/api/admin/affidavits/services/:id/fields', requirePermission('manage_services'), async (req, res) => {
    try {
      const service = await affidavitRepo.getServiceByIdOrSlug(req.params.id);
      if (!service) {
        return res.status(404).json({ success: false, message: 'Service not found.' });
      }
      const incomingFields = Array.isArray(req.body?.fields) ? req.body.fields : [];
      const fields = await affidavitRepo.replaceServiceFields(service.id, incomingFields);
      const refreshed = await affidavitRepo.getServiceByIdOrSlug(service.id);
      res.json({ success: true, fields, service: refreshed });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to save dynamic fields.' });
    }
  });

  app.get('/api/admin/affidavits/applications', requirePermission('manage_applications'), async (req, res) => {
    try {
      const search = String(req.query.search || '').trim();
      const serviceId = String(req.query.serviceId || '').trim();
      const categoryId = String(req.query.categoryId || '').trim();
      const status = String(req.query.status || '').trim();
      const applications = await affidavitRepo.listAllApplicationsForAdmin({
        search,
        serviceId,
        categoryId,
        status
      });
      res.json({ success: true, applications });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to list applications.' });
    }
  });

  app.get('/api/admin/affidavits/applications/:id', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      let application = await affidavitRepo.getApplicationById(req.params.id);
      if (!application) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      if (req.auth?.userId && !application.startedByAdminId && !application.startedByAdminName) {
        const isSuper = req.auth.adminRole === 'super_admin';
        const updated = await affidavitRepo.recordApplicationStartedByAdmin(application.id, {
          id: req.auth.userId,
          name: req.auth.name || (isSuper ? 'Isaiah' : 'Administrator'),
          role: req.auth.roleLabel || (isSuper ? 'Super Admin (Founder & CEO)' : 'Admin'),
          code: req.auth.adminCode || (isSuper ? 'SA-001' : '')
        });
        if (updated) application = updated;
      }
      res.json({ success: true, application });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to retrieve application.' });
    }
  });

  app.patch('/api/admin/affidavits/applications/:id/status', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const { status, adminNotes, adminTaxId, correctionNote, rejectionReason, historyNote, notifyCustomer } = req.body || {};
      if (status && !AFFIDAVIT_STATUSES.includes(status as AffidavitStatus)) {
        return res.status(400).json({ success: false, message: 'Invalid application status.' });
      }

      const isSuper = req.auth?.adminRole === 'super_admin';
      const updated = await affidavitRepo.updateApplicationByAdmin(req.params.id, {
        status: status as AffidavitStatus | undefined,
        adminNotes,
        adminTaxId: adminTaxId !== undefined ? String(adminTaxId || '').trim().slice(0, 120) : undefined,
        correctionNote,
        rejectionReason,
        adminId: req.auth!.userId,
        adminName: req.auth!.name || (isSuper ? 'Isaiah' : 'Administrator'),
        adminRole: req.auth!.roleLabel || (isSuper ? 'Super Admin (Founder & CEO)' : 'Admin'),
        adminCode: req.auth!.adminCode || (isSuper ? 'SA-001' : ''),
        historyNote
      });

      if (!updated) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }

      if (notifyHook && (notifyCustomer || ['Correction Required', 'Awaiting Supporting Documents', 'Awaiting Additional Information', 'Approved', 'Ready for Collection', 'Completed', 'Rejected'].includes(updated.status))) {
        const snap = updated.customerInfoSnapshot || {};
        const name = `${snap.firstName || ''} ${snap.surname || ''}`.trim() || updated.userFullName || 'Customer';
        const noteSuffix = correctionNote
          ? ` Note: ${correctionNote}`
          : rejectionReason
          ? ` Reason: ${rejectionReason}`
          : '';
        await notifyHook(
          `[${updated.status.toUpperCase()}] ${updated.referenceNumber}`,
          name,
          String(snap.phoneNumber || updated.userPhone || ''),
          String(snap.email || updated.userEmail || ''),
          `Update on ${updated.affidavitTitleSnapshot} (${updated.referenceNumber}): Status is now "${updated.status}".${noteSuffix}`,
          { eventType: 'status_update', referenceNumber: updated.referenceNumber, serviceTitle: updated.affidavitTitleSnapshot }
        ).catch(() => {});
      }

      res.json({ success: true, application: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to update application status.' });
    }
  });

  // Two-way Editable Note Exchange: Admin sends information/note to applicant (applicant can edit & resend back)
  app.post('/api/admin/affidavits/applications/:id/notes', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const existing = await affidavitRepo.getApplicationById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const content = String(req.body?.content || '').trim();
      if (!content) {
        return res.status(400).json({ success: false, message: 'Please enter the note or information to send to the applicant.' });
      }
      const title = String(req.body?.title || '').trim().slice(0, 140);
      const editableByApplicant = req.body?.editableByApplicant !== false;
      const markAwaitingInfo = Boolean(req.body?.markAwaitingInfo);
      const notifyCustomer = Boolean(req.body?.notifyCustomer);
      const now = new Date().toISOString();

      const newNote: ApplicationNoteExchange = {
        id: `note-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        title: title || 'Information to Review & Edit',
        content: content.slice(0, 8000),
        editableByApplicant,
        status: 'sent_to_applicant',
        sentById: req.auth!.userId,
        sentByName: req.auth!.name || 'Administrator',
        sentAt: now,
        respondedAt: null,
        updatedAt: now
      };

      const nextNotes = [newNote, ...(existing.noteExchanges || [])];
      const nextStatus: AffidavitStatus | undefined = markAwaitingInfo
        ? 'Awaiting Additional Information'
        : undefined;

      const updated = await affidavitRepo.saveApplicationNoteExchanges(existing.id, nextNotes, {
        status: nextStatus,
        actorId: req.auth!.userId,
        actorName: req.auth!.name || 'Administrator',
        historyNote: editableByApplicant
          ? `Sent editable note to applicant: "${newNote.title}"`
          : `Sent information note to applicant: "${newNote.title}"`
      });

      if (notifyHook && notifyCustomer && updated) {
        const snap = updated.customerInfoSnapshot || {};
        const name = `${snap.firstName || ''} ${snap.surname || ''}`.trim() || updated.userFullName || 'Customer';
        await notifyHook(
          `[ACTION NEEDED] Note on ${updated.referenceNumber}`,
          name,
          String(snap.phoneNumber || updated.userPhone || ''),
          String(snap.email || updated.userEmail || ''),
          `An administrator sent a note regarding ${updated.affidavitTitleSnapshot} (${updated.referenceNumber}): "${newNote.title}". Please sign in to your dashboard to ${editableByApplicant ? 'review, edit, and resend it' : 'view the details'}.`,
          { eventType: 'status_update', referenceNumber: updated.referenceNumber, serviceTitle: updated.affidavitTitleSnapshot }
        ).catch(() => {});
      }

      res.status(201).json({ success: true, note: newNote, application: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to send note to applicant.' });
    }
  });

  app.patch('/api/admin/affidavits/applications/:id/notes/:noteId', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const existing = await affidavitRepo.getApplicationById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const list = [...(existing.noteExchanges || [])];
      const idx = list.findIndex((n) => n.id === req.params.noteId);
      if (idx === -1) {
        return res.status(404).json({ success: false, message: 'Note not found.' });
      }
      const now = new Date().toISOString();
      const current = list[idx];
      const nextStatus =
        req.body?.status && ['sent_to_applicant', 'returned_by_applicant', 'acknowledged'].includes(req.body.status)
          ? req.body.status
          : current.status;
      const nextContent =
        typeof req.body?.content === 'string' && req.body.content.trim()
          ? req.body.content.trim().slice(0, 8000)
          : current.content;
      const nextTitle =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 140)
          : current.title;
      const nextEditable =
        typeof req.body?.editableByApplicant === 'boolean'
          ? req.body.editableByApplicant
          : current.editableByApplicant;

      list[idx] = {
        ...current,
        title: nextTitle,
        content: nextContent,
        editableByApplicant: nextEditable,
        status: nextStatus,
        updatedAt: now
      };

      const updated = await affidavitRepo.saveApplicationNoteExchanges(existing.id, list, {
        actorId: req.auth!.userId,
        actorName: req.auth!.name || 'Administrator',
        historyNote:
          nextStatus === 'acknowledged'
            ? `Marked applicant note response as reviewed: "${current.title || 'Note'}"`
            : `Updated note sent to applicant: "${nextTitle || 'Note'}"`
      });
      res.json({ success: true, note: list[idx], application: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to update note.' });
    }
  });

  app.delete('/api/admin/affidavits/applications/:id/notes/:noteId', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const existing = await affidavitRepo.getApplicationById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const nextList = (existing.noteExchanges || []).filter((n) => n.id !== req.params.noteId);
      if (nextList.length === (existing.noteExchanges || []).length) {
        return res.status(404).json({ success: false, message: 'Note not found.' });
      }
      const updated = await affidavitRepo.saveApplicationNoteExchanges(existing.id, nextList, {
        actorId: req.auth!.userId,
        actorName: req.auth!.name || 'Administrator'
      });
      res.json({ success: true, application: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to delete note.' });
    }
  });

  // Applicant edits a note sent by admin and sends it back (with optional comment & optional attachment)
  app.post('/api/affidavits/applications/:id/notes/:noteId/respond', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const existing = await affidavitRepo.getApplicationById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      if (existing.userId !== req.auth!.userId) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
      const list = [...(existing.noteExchanges || [])];
      const idx = list.findIndex((n) => n.id === req.params.noteId);
      if (idx === -1) {
        return res.status(404).json({ success: false, message: 'Note not found.' });
      }
      const current = list[idx];
      if (!current.editableByApplicant) {
        return res.status(400).json({ success: false, message: 'This note is read-only and cannot be edited.' });
      }
      const editedContent = String(req.body?.applicantEditedContent ?? '').trim().slice(0, 8000);
      const applicantNote = String(req.body?.applicantNote ?? '').trim().slice(0, 2000);
      const attachmentDocId = req.body?.attachmentDocId ? String(req.body.attachmentDocId).trim() : '';

      if (!editedContent && !applicantNote && !attachmentDocId) {
        return res.status(400).json({
          success: false,
          message: 'Please edit the note text, add a reply comment, or attach a file before sending back.'
        });
      }

      if (attachmentDocId) {
        const doc = await affidavitRepo.getDocumentById(attachmentDocId);
        if (!doc || doc.userId !== req.auth!.userId) {
          return res.status(403).json({ success: false, message: 'Invalid attachment document.' });
        }
      }

      const now = new Date().toISOString();
      list[idx] = {
        ...current,
        applicantEditedContent: editedContent || current.content,
        applicantNote,
        applicantAttachmentDocId: attachmentDocId || current.applicantAttachmentDocId || null,
        status: 'returned_by_applicant',
        respondedAt: now,
        updatedAt: now
      };

      const user = await attestationRepo.findUserById(req.auth!.userId);
      const actorName = user?.fullName || req.auth!.name || 'Applicant';

      // Move back to Pending Review if it was waiting on customer input
      const nextStatus: AffidavitStatus | undefined =
        existing.status === 'Awaiting Additional Information' ||
        existing.status === 'Correction Required' ||
        existing.status === 'Requires Correction'
          ? 'Pending Review'
          : undefined;

      const updated = await affidavitRepo.saveApplicationNoteExchanges(existing.id, list, {
        status: nextStatus,
        actorId: req.auth!.userId,
        actorName,
        historyNote: `Applicant edited and sent back note: "${current.title || 'Note'}"`,
        linkDocumentIds: attachmentDocId ? [attachmentDocId] : undefined,
        userIdForLink: req.auth!.userId,
        forCustomer: true
      });

      if (notifyHook && updated) {
        const snap = updated.customerInfoSnapshot || {};
        await notifyHook(
          `[APPLICANT NOTE REPLY] ${updated.referenceNumber}`,
          actorName,
          String(snap.phoneNumber || updated.userPhone || ''),
          String(snap.email || updated.userEmail || ''),
          `${actorName} edited and returned the note "${current.title || 'Note'}" on ${updated.affidavitTitleSnapshot} (${updated.referenceNumber}).`,
          { eventType: 'status_update', referenceNumber: updated.referenceNumber, serviceTitle: updated.affidavitTitleSnapshot }
        ).catch(() => {});
      }

      res.json({ success: true, note: list[idx], application: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to send edited note.' });
    }
  });

  // Generate Automated Official A4 PDF from Assigned Document Template (Uses Customer Submission Date!)
  app.post('/api/admin/affidavits/applications/:id/generate-pdf', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const appRecord = await affidavitRepo.getApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const service = await affidavitRepo.getServiceByIdOrSlug(appRecord.affidavitServiceId);
      const requestedTemplateId = String(req.body?.templateId || service?.templateId || '').trim();
      if (!requestedTemplateId) {
        return res.status(400).json({
          success: false,
          message: 'No Document Template is assigned to this service. Assign a template first.'
        });
      }
      const template = await affidavitRepo.getTemplateById(requestedTemplateId);
      if (!template) {
        return res.status(404).json({ success: false, message: 'Assigned document template was not found.' });
      }

      const rawDocs = (
        await Promise.all((appRecord.documents || []).map((d) => affidavitRepo.getDocumentById(d.id)))
      ).filter((d): d is NonNullable<typeof d> => Boolean(d));

      const authorisedOfficerNameOverride = req.body?.authorisedOfficerName
        ? String(req.body.authorisedOfficerName).trim().slice(0, 120)
        : null;
      const councilHeaderOverride = req.body?.councilHeader
        ? String(req.body.councilHeader).trim().slice(0, 160)
        : null;
      const signingTitleOverride = req.body?.signingTitle
        ? String(req.body.signingTitle).trim().slice(0, 160)
        : null;

      const passportDocId = appRecord.customerInfoSnapshot?.passportPhotoDocId
        ? String(appRecord.customerInfoSnapshot.passportPhotoDocId)
        : rawDocs.find((d) => d.documentCategory === 'passport_photo')?.id || null;
      const passportPhotoBufferOverride = passportDocId
        ? await affidavitRepo.getDocumentFileBytes(passportDocId)
        : null;
      const branding = getResolvedEmailBranding(getBaseUrl(req));

      const isNinSummary = isNinInformationSummaryTemplate(template);
      const backendIssueDate =
        service && service.configuredIssueDate !== undefined
          ? service.configuredIssueDate
          : template.fieldMappings?.configuredIssueDate || '';
      const issueDateOverride = isNinSummary
        ? String(req.body?.issueDate !== undefined ? req.body.issueDate : backendIssueDate)
            .trim()
            .slice(0, 60) || null
        : req.body?.issueDate
        ? String(req.body.issueDate).trim().slice(0, 60)
        : null;

      if (isNinSummary) {
        const snap = appRecord.customerInfoSnapshot || {};
        const missingFields: string[] = [];
        if (!String(snap.surname || '').trim()) missingFields.push('Surname');
        if (!String(snap.firstName || '').trim()) missingFields.push('First Name');
        if (!String(snap.gender || '').trim()) missingFields.push('Gender');
        if (!String(snap.residentialAddress || '').trim()) missingFields.push('Residential Address');
        if (!String(snap.stateOfOrigin || '').trim()) missingFields.push('State');
        if (!String(snap.lga || '').trim()) missingFields.push('LGA');
        const submittedNin =
          (appRecord.answers || []).find((a) => a.fieldKey === 'nin_number')?.fieldValue ||
          snap.idNumber ||
          '';
        if (!String(submittedNin).trim()) missingFields.push('NIN');
        if (missingFields.length > 0) {
          return res.status(400).json({
            success: false,
            message: `Cannot generate NIN Information Summary PDF. Missing required customer field(s): ${missingFields.join(', ')}.`
          });
        }
        if (!passportPhotoBufferOverride || passportPhotoBufferOverride.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Cannot generate NIN Information Summary PDF without a valid customer passport photograph.'
          });
        }
        if (!issueDateOverride) {
          return res.status(400).json({
            success: false,
            message: 'Administrator-configured Issue Date is required before generating this PDF. Set the Issue Date in the service configuration.'
          });
        }
      }

      const { buffer, submittedDateUsed } = await generateDynamicPdfBuffer({
        template,
        application: appRecord,
        service,
        categoryName: appRecord.categoryNameSnapshot,
        uploadRootDir: AFFIDAVIT_UPLOAD_ROOT,
        isPreviewSample: false,
        rawDocumentsWithPaths: rawDocs,
        authorisedOfficerNameOverride,
        issueDateOverride,
        councilHeaderOverride,
        signingTitleOverride,
        passportPhotoBufferOverride,
        portalUrl: branding.publicAppUrl,
        supportEmail: branding.supportEmail,
        supportPhone: branding.supportPhone
      });

      const safeOwnerFolder = appRecord.userId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const storedFileName = `generated-${crypto.randomUUID()}.pdf`;
      const relativePath = path.join(safeOwnerFolder, storedFileName);
      const targetPath = resolveConfinedPath(relativePath);
      const folderPath = path.dirname(targetPath);
      if (!fs.existsSync(folderPath)) fs.mkdirSync(folderPath, { recursive: true });
      fs.writeFileSync(targetPath, buffer);

      const safeTitle = (appRecord.affidavitTitleSnapshot || 'Document').replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 60);
      const originalFileName = `${appRecord.referenceNumber}_${safeTitle}.pdf`;
      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

      const docRecord = await affidavitRepo.saveDocumentRecord(
        {
          id: `aff-gen-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          applicationId: appRecord.id,
          userId: appRecord.userId,
          documentCategory: 'generated_official_pdf',
          originalFileName,
          storedRelativePath: relativePath,
          mimeType: 'application/pdf',
          fileSize: buffer.length,
          sha256Checksum: sha256,
          uploadedByRole: 'admin',
          isFinalProcessed: true,
          createdAt: new Date().toISOString()
        },
        buffer
      );

      await affidavitRepo.recordGeneratedDocument({
        applicationId: appRecord.id,
        templateId: template.id,
        documentId: docRecord.id,
        submittedDateUsed
      });

      const targetStatus: AffidavitStatus =
        req.body?.targetStatus && AFFIDAVIT_STATUSES.includes(req.body.targetStatus)
          ? req.body.targetStatus
          : 'Completed';
      const now = new Date().toISOString();
      const adminName = req.auth!.name || 'Administrator';

      const updated = await affidavitRepo.updateApplicationByAdmin(appRecord.id, {
        status: targetStatus,
        finalDocumentId: docRecord.id,
        fulfilmentPayload: {
          method: 'automatic_pdf',
          deliveredAt: now,
          deliveredByName: adminName
        },
        fulfilledAt: now,
        fulfilledBy: req.auth!.userId,
        adminId: req.auth!.userId,
        adminName,
        historyNote: `Approved & generated PDF (${originalFileName}) from template "${template.name}".`
      });

      const snap = appRecord.customerInfoSnapshot || {};
      const customerName =
        `${snap.firstName || ''} ${snap.surname || ''}`.trim() || appRecord.userFullName || 'Customer';
      const customerEmail = String(snap.email || appRecord.userEmail || '').trim();

      let emailResult: { status: 'sent' | 'logged' | 'failed'; sentTo: string | null; message: string } | null = null;
      if (targetStatus === 'Completed') {
        const baseUrl = branding.publicAppUrl || getBaseUrl(req);
        const dlToken = signDocumentDownloadToken(
          { docId: docRecord.id, userId: appRecord.userId, appId: appRecord.id },
          60 * 60 * 24 * 7
        );
        const secureDownloadUrl = `${baseUrl}/api/affidavits/documents/${encodeURIComponent(docRecord.id)}/secure-download?token=${encodeURIComponent(dlToken)}`;
        emailResult = await sendGeneratedSummaryPdfEmail({
          to: customerEmail,
          customerName,
          serviceTitle: appRecord.affidavitTitleSnapshot,
          referenceNumber: appRecord.referenceNumber,
          pdfBuffer: buffer,
          pdfFileName: originalFileName,
          portalUrl: `${baseUrl}/`,
          secureDownloadUrl,
          expiresInDays: 7
        }).catch((err: any) => ({
          status: 'failed' as const,
          sentTo: customerEmail || null,
          message: err?.message || 'Unable to send PDF email.'
        }));
      }

      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: appRecord.id,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_dynamic_pdf_generated',
        details: {
          referenceNumber: appRecord.referenceNumber,
          templateId: template.id,
          documentId: docRecord.id,
          submittedDateUsed,
          emailStatus: emailResult?.status || null
        },
        createdAt: now
      });

      if (notifyHook) {
        await notifyHook(
          `[DOCUMENT READY] ${appRecord.referenceNumber}`,
          customerName,
          String(snap.phoneNumber || appRecord.userPhone || ''),
          customerEmail,
          `Your ${appRecord.affidavitTitleSnapshot} (${appRecord.referenceNumber}) PDF has been approved and is ready for download in your dashboard.`,
          { eventType: 'status_update', referenceNumber: appRecord.referenceNumber, serviceTitle: appRecord.affidavitTitleSnapshot }
        ).catch(() => {});
      }

      const cleanDoc = { ...docRecord };
      delete cleanDoc.storedRelativePath;
      res.status(201).json({ success: true, application: updated, document: cleanDoc, emailResult });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to generate document PDF.' });
    }
  });

  // Deliver Digital Product Credentials (PIN, Serial Number, Token, Access Link, Instructions — no fake PDF)
  app.post('/api/admin/affidavits/applications/:id/deliver-digital', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const appRecord = await affidavitRepo.getApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }

      const pin = String(req.body?.pin || '').trim().slice(0, 200);
      const serialNumber = String(req.body?.serialNumber || '').trim().slice(0, 200);
      const token = String(req.body?.token || '').trim().slice(0, 500);
      const accessLink = String(req.body?.accessLink || '').trim().slice(0, 500);
      const instructions = String(req.body?.instructions || '').trim().slice(0, 1000);
      const externalReference = String(req.body?.externalReference || '').trim().slice(0, 200);

      if (!pin && !serialNumber && !token && !accessLink && !instructions) {
        return res.status(400).json({
          success: false,
          message: 'Provide at least one credential (PIN, serial number, token, access link, or delivery instructions).'
        });
      }

      if (accessLink && !/^https?:\/\//i.test(accessLink)) {
        return res.status(400).json({
          success: false,
          message: 'Access link must start with https:// or http://'
        });
      }

      const now = new Date().toISOString();
      const adminName = req.auth!.name || 'Administrator';
      const targetStatus: AffidavitStatus =
        req.body?.targetStatus && AFFIDAVIT_STATUSES.includes(req.body.targetStatus)
          ? req.body.targetStatus
          : 'Completed';

      const payload = {
        method: (appRecord.fulfilmentMethodSnapshot || 'digital_product') as 'digital_product' | 'external_service',
        ...(pin ? { pin } : {}),
        ...(serialNumber ? { serialNumber } : {}),
        ...(token ? { token } : {}),
        ...(accessLink ? { accessLink } : {}),
        ...(instructions ? { instructions } : {}),
        ...(externalReference ? { externalReference } : {}),
        deliveredAt: now,
        deliveredByName: adminName
      };

      const isSuper = req.auth?.adminRole === 'super_admin';
      const updated = await affidavitRepo.updateApplicationByAdmin(appRecord.id, {
        status: targetStatus,
        fulfilmentPayload: payload,
        fulfilledAt: now,
        fulfilledBy: req.auth!.userId,
        adminId: req.auth!.userId,
        adminName,
        adminRole: req.auth!.roleLabel || (isSuper ? 'Super Admin (Founder & CEO)' : 'Admin'),
        adminCode: req.auth!.adminCode || (isSuper ? 'SA-001' : ''),
        historyNote: `Delivered digital fulfilment details to customer dashboard.`
      });

      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: appRecord.id,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_digital_product_delivered',
        details: {
          referenceNumber: appRecord.referenceNumber,
          hasPin: Boolean(pin),
          hasSerial: Boolean(serialNumber),
          hasToken: Boolean(token)
        },
        createdAt: now
      });

      if (notifyHook) {
        const snap = appRecord.customerInfoSnapshot || {};
        const name = `${snap.firstName || ''} ${snap.surname || ''}`.trim() || appRecord.userFullName || 'Customer';
        await notifyHook(
          `[DIGITAL DELIVERY READY] ${appRecord.referenceNumber}`,
          name,
          String(snap.phoneNumber || appRecord.userPhone || ''),
          String(snap.email || appRecord.userEmail || ''),
          `Your ${appRecord.affidavitTitleSnapshot} (${appRecord.referenceNumber}) credentials/details have been delivered to your MenMex dashboard.`,
          { eventType: 'status_update', referenceNumber: appRecord.referenceNumber, serviceTitle: appRecord.affidavitTitleSnapshot }
        ).catch(() => {});
      }

      res.json({ success: true, application: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to deliver digital credentials.' });
    }
  });

  app.post('/api/admin/affidavits/applications/:id/final-document', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const appRecord = await affidavitRepo.getApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }

      const { fileName, fileBase64, markReadyStatus } = req.body || {};
      if (!fileName || !fileBase64) {
        return res.status(400).json({ success: false, message: 'File name and data are required.' });
      }

      const verified = inspectAndDecodeBase64File(fileBase64);
      if (!verified) {
        return res.status(400).json({
          success: false,
          message: 'Invalid processed file format or size > 5MB. Upload valid PDF, JPG, or PNG.'
        });
      }

      const safeOwnerFolder = appRecord.userId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const storedFileName = `final-${crypto.randomUUID()}${verified.extension}`;
      const relativePath = path.join(safeOwnerFolder, storedFileName);
      const targetPath = resolveConfinedPath(relativePath);
      const folderPath = path.dirname(targetPath);
      if (!fs.existsSync(folderPath)) fs.mkdirSync(folderPath, { recursive: true });
      fs.writeFileSync(targetPath, verified.buffer);

      const safeOriginalName = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120) || `processed_document${verified.extension}`;

      const finalDoc = await affidavitRepo.saveDocumentRecord(
        {
          id: `aff-final-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          applicationId: appRecord.id,
          userId: appRecord.userId,
          documentCategory: 'final_processed_affidavit',
          originalFileName: safeOriginalName,
          storedRelativePath: relativePath,
          mimeType: verified.mimeType,
          fileSize: verified.buffer.length,
          sha256Checksum: verified.sha256,
          uploadedByRole: 'admin',
          isFinalProcessed: true,
          createdAt: new Date().toISOString()
        },
        verified.buffer
      );

      const targetStatus: AffidavitStatus =
        markReadyStatus && AFFIDAVIT_STATUSES.includes(markReadyStatus)
          ? markReadyStatus
          : appRecord.status;

      const now = new Date().toISOString();
      const updated = await affidavitRepo.updateApplicationByAdmin(appRecord.id, {
        status: targetStatus,
        finalDocumentId: finalDoc.id,
        fulfilledAt: targetStatus === 'Completed' ? now : undefined,
        fulfilledBy: targetStatus === 'Completed' ? req.auth!.userId : undefined,
        adminId: req.auth!.userId,
        adminName: req.auth!.name || 'Administrator',
        historyNote:
          targetStatus === 'Completed'
            ? `Attached and released authorised official file (${safeOriginalName})`
            : `Uploaded authorised official file (${safeOriginalName}) — awaiting final admin approval & release.`
      });

      const cleanDoc = { ...finalDoc };
      delete cleanDoc.storedRelativePath;
      res.status(201).json({ success: true, application: updated, document: cleanDoc });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to upload processed document.' });
    }
  });

  // Explicit Admin Approval & Release for manually processed certificates (strict duplicate-release guard + signed email link)
  app.post('/api/admin/affidavits/applications/:id/approve-release', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const appRecord = await affidavitRepo.getApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const finalDoc =
        appRecord.finalDocument ||
        (appRecord.finalDocumentId ? await affidavitRepo.getDocumentById(appRecord.finalDocumentId) : null);
      if (!finalDoc) {
        return res.status(400).json({
          success: false,
          message: 'Please upload the authorised certificate or processed document before approving and releasing.'
        });
      }

      const forceResend = Boolean(req.body?.forceResend);
      if (appRecord.status === 'Completed' && appRecord.fulfilledAt && !forceResend) {
        return res.status(409).json({
          success: false,
          code: 'ALREADY_RELEASED',
          message: 'This application has already been approved and released. Use Resend Release Email if you wish to notify the customer again.'
        });
      }

      const now = new Date().toISOString();
      const adminName = req.auth!.name || 'Administrator';
      const isSuper = req.auth?.adminRole === 'super_admin';
      const updated = await affidavitRepo.updateApplicationByAdmin(appRecord.id, {
        status: 'Completed',
        finalDocumentId: finalDoc.id,
        adminNotes: req.body?.adminNotes !== undefined ? String(req.body.adminNotes) : undefined,
        adminTaxId:
          req.body?.adminTaxId !== undefined ? String(req.body.adminTaxId || '').trim().slice(0, 120) : undefined,
        fulfilmentPayload: {
          ...(appRecord.fulfilmentPayload || {}),
          method: appRecord.fulfilmentMethodSnapshot || 'admin_processing',
          deliveredAt: appRecord.fulfilledAt || now,
          deliveredByName: adminName
        },
        fulfilledAt: appRecord.fulfilledAt || now,
        fulfilledBy: req.auth!.userId,
        adminId: req.auth!.userId,
        adminName,
        adminRole: req.auth!.roleLabel || (isSuper ? 'Super Admin (Founder & CEO)' : 'Admin'),
        adminCode: req.auth!.adminCode || (isSuper ? 'SA-001' : ''),
        historyNote: forceResend
          ? `Resent certificate release notification (${finalDoc.originalFileName}).`
          : `Approved and released authorised document (${finalDoc.originalFileName}) for customer download.`
      });

      const baseUrl = getBaseUrl(req);
      const token = signDocumentDownloadToken(
        { docId: finalDoc.id, userId: appRecord.userId, appId: appRecord.id },
        60 * 60 * 24 * 7
      );
      const secureDownloadUrl = `${baseUrl}/api/affidavits/documents/${encodeURIComponent(finalDoc.id)}/secure-download?token=${encodeURIComponent(token)}`;
      const portalUrl = `${baseUrl}/`;

      const snap = appRecord.customerInfoSnapshot || {};
      const customerName =
        `${snap.firstName || ''} ${snap.surname || ''}`.trim() || appRecord.userFullName || 'Customer';
      const customerEmail = String(snap.email || appRecord.userEmail || '').trim();

      const emailResult = await sendOfficialCertificateReadyEmail({
        to: customerEmail,
        customerName,
        serviceTitle: appRecord.affidavitTitleSnapshot,
        referenceNumber: appRecord.referenceNumber,
        fileName: finalDoc.originalFileName,
        portalUrl,
        secureDownloadUrl,
        expiresInDays: 7
      });

      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: appRecord.id,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: forceResend ? 'admin_certificate_email_resent' : 'admin_certificate_approved_released',
        details: {
          referenceNumber: appRecord.referenceNumber,
          documentId: finalDoc.id,
          emailStatus: emailResult.status,
          emailSentTo: emailResult.sentTo
        },
        createdAt: now
      });

      if (notifyHook && !forceResend) {
        await notifyHook(
          `[CERTIFICATE READY] ${appRecord.referenceNumber}`,
          customerName,
          String(snap.phoneNumber || appRecord.userPhone || ''),
          customerEmail,
          `Your ${appRecord.affidavitTitleSnapshot} (${appRecord.referenceNumber}) has been approved and released. Download it securely from your MenMex dashboard.`,
          {
            eventType: 'status_update',
            referenceNumber: appRecord.referenceNumber,
            serviceTitle: appRecord.affidavitTitleSnapshot
          }
        ).catch(() => {});
      }

      res.json({
        success: true,
        application: updated,
        emailResult,
        message: forceResend
          ? emailResult.message
          : `Certificate approved and released to customer dashboard. ${emailResult.message}`
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to approve and release certificate.' });
    }
  });

  // ==================== UNIVERSAL MANUAL PROCESSING & DIGITAL DELIVERY ROUTES (ADMIN ONLY) ====================

  const sanitizeManualDeliveryInput = (
    service: AffidavitServiceRecord | null,
    rawValues: unknown,
    requireRequiredFields: boolean
  ): { ok: true; values: Record<string, string> } | { ok: false; message: string } => {
    const incoming = rawValues && typeof rawValues === 'object' ? (rawValues as Record<string, unknown>) : {};
    const cleanValues: Record<string, string> = {};

    for (const [k, v] of Object.entries(incoming)) {
      const cleanKey = String(k).trim().slice(0, 64);
      if (!cleanKey) continue;
      cleanValues[cleanKey] = String(v ?? '').trim().slice(0, 1000);
    }

    const configured = service?.deliveryFields || [];
    for (const fld of configured) {
      const val = String(cleanValues[fld.fieldKey] || '').trim();
      if (requireRequiredFields && fld.isRequired && !val) {
        return { ok: false, message: `Required delivery field missing: ${fld.label}` };
      }
      if (val && fld.fieldType === 'url' && !/^https?:\/\//i.test(val)) {
        return { ok: false, message: `${fld.label} must start with https:// or http://` };
      }
    }

    if (requireRequiredFields && Object.values(cleanValues).every((v) => !v)) {
      return { ok: false, message: 'Enter at least one delivery value before approving and releasing.' };
    }

    return { ok: true, values: cleanValues };
  };

  app.post('/api/admin/affidavits/applications/:id/manual-draft', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const appRecord = await affidavitRepo.getApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const service = await affidavitRepo.getServiceByIdOrSlug(appRecord.affidavitServiceId);
      const parsed = sanitizeManualDeliveryInput(service, req.body?.deliveryValues, false);
      if (!parsed.ok) {
        return res.status(400).json({ success: false, message: parsed.message });
      }

      const allowedDraftStatuses: AffidavitStatus[] = [
        'Awaiting Processing',
        'Processing',
        'Ready for Approval',
        'Requires Correction',
        'Correction Required',
        'Rejected'
      ];
      const requestedStatus = String(req.body?.status || 'Processing') as AffidavitStatus;
      const nextStatus: AffidavitStatus = allowedDraftStatuses.includes(requestedStatus)
        ? requestedStatus
        : 'Processing';

      const instructions = String(req.body?.instructions || '').trim().slice(0, 1500);
      const adminNote = String(req.body?.adminNote || '').trim().slice(0, 1500);
      const correctionNote =
        req.body?.correctionNote !== undefined ? String(req.body.correctionNote || '').trim().slice(0, 1000) : undefined;
      const rejectionReason =
        req.body?.rejectionReason !== undefined ? String(req.body.rejectionReason || '').trim().slice(0, 1000) : undefined;

      const isSuper = req.auth?.adminRole === 'super_admin';
      const result = await affidavitRepo.saveManualDeliveryDraft({
        applicationId: appRecord.id,
        deliveryValues: parsed.values,
        instructions,
        adminNote,
        status: nextStatus,
        correctionNote,
        rejectionReason,
        adminId: req.auth!.userId,
        adminName: req.auth!.name || (isSuper ? 'Isaiah' : 'Administrator'),
        adminRole: req.auth!.roleLabel || (isSuper ? 'Super Admin (Founder & CEO)' : 'Admin'),
        adminCode: req.auth!.adminCode || (isSuper ? 'SA-001' : '')
      });

      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: appRecord.id,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_manual_delivery_draft_saved',
        details: {
          referenceNumber: appRecord.referenceNumber,
          status: nextStatus,
          version: result?.delivery?.version
        },
        createdAt: new Date().toISOString()
      });

      if (notifyHook && ['Requires Correction', 'Correction Required', 'Rejected'].includes(nextStatus)) {
        const snap = appRecord.customerInfoSnapshot || {};
        const name = `${snap.firstName || ''} ${snap.surname || ''}`.trim() || appRecord.userFullName || 'Customer';
        await notifyHook(
          `[${nextStatus.toUpperCase()}] ${appRecord.referenceNumber}`,
          name,
          String(snap.phoneNumber || appRecord.userPhone || ''),
          String(snap.email || appRecord.userEmail || ''),
          `Update on ${appRecord.affidavitTitleSnapshot} (${appRecord.referenceNumber}): Status is now "${nextStatus}". ${correctionNote || rejectionReason || ''}`,
          { eventType: 'status_update', referenceNumber: appRecord.referenceNumber, serviceTitle: appRecord.affidavitTitleSnapshot }
        ).catch(() => {});
      }

      res.json({ success: true, application: result?.application, delivery: result?.delivery });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to save manual processing draft.' });
    }
  });

  app.post('/api/admin/affidavits/applications/:id/manual-preview-pdf', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const appRecord = await affidavitRepo.getApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const service = await affidavitRepo.getServiceByIdOrSlug(appRecord.affidavitServiceId);
      if (!service) {
        return res.status(404).json({ success: false, message: 'Associated service record not found.' });
      }

      const incomingValues =
        req.body?.deliveryValues && typeof req.body.deliveryValues === 'object'
          ? req.body.deliveryValues
          : appRecord.manualDelivery?.deliveryData || {};
      const parsed = sanitizeManualDeliveryInput(service, incomingValues, false);
      if (!parsed.ok) {
        return res.status(400).json({ success: false, message: parsed.message });
      }

      const instructions =
        req.body?.instructions !== undefined
          ? String(req.body.instructions || '').trim()
          : appRecord.manualDelivery?.instructions || '';

      const buffer = await generateManualCardPdfBuffer({
        application: appRecord,
        service,
        deliveryValues: parsed.values,
        instructions,
        isPreview: true,
        portalUrl: getBaseUrl(req)
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `inline; filename="${appRecord.referenceNumber}_card_preview.pdf"`);
      res.send(buffer);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to generate preview card PDF.' });
    }
  });

  app.post('/api/admin/affidavits/applications/:id/manual-approve', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const appRecord = await affidavitRepo.getApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const service = await affidavitRepo.getServiceByIdOrSlug(appRecord.affidavitServiceId);
      if (!service) {
        return res.status(404).json({ success: false, message: 'Associated service record not found.' });
      }

      const rawValues =
        req.body?.deliveryValues && typeof req.body.deliveryValues === 'object'
          ? req.body.deliveryValues
          : appRecord.manualDelivery?.deliveryData || {};

      const parsed = sanitizeManualDeliveryInput(service, rawValues, true);
      if (!parsed.ok) {
        return res.status(400).json({ success: false, message: parsed.message });
      }

      const instructions =
        req.body?.instructions !== undefined
          ? String(req.body.instructions || '').trim().slice(0, 1500)
          : appRecord.manualDelivery?.instructions || '';
      const adminNote =
        req.body?.adminNote !== undefined
          ? String(req.body.adminNote || '').trim().slice(0, 1500)
          : appRecord.manualDelivery?.adminNote || '';

      const now = new Date().toISOString();
      const adminName = req.auth!.name || 'Administrator';
      const portalUrl = getBaseUrl(req);

      const pdfBuffer = await generateManualCardPdfBuffer({
        application: appRecord,
        service,
        deliveryValues: parsed.values,
        instructions,
        approvedByName: adminName,
        approvedAt: now,
        isPreview: false,
        portalUrl
      });

      const safeOwnerFolder = appRecord.userId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const storedFileName = `menmex-card-${crypto.randomUUID()}.pdf`;
      const relativePath = path.join(safeOwnerFolder, storedFileName);
      const targetPath = resolveConfinedPath(relativePath);
      const folderPath = path.dirname(targetPath);
      if (!fs.existsSync(folderPath)) fs.mkdirSync(folderPath, { recursive: true });
      fs.writeFileSync(targetPath, pdfBuffer);

      const safeTitle = (appRecord.affidavitTitleSnapshot || 'Service').replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 50);
      const pdfFileName = `${appRecord.referenceNumber}_${safeTitle}_MenMex_Card.pdf`;
      const sha256 = crypto.createHash('sha256').update(pdfBuffer).digest('hex');

      const docRecord = await affidavitRepo.saveDocumentRecord(
        {
          id: `aff-card-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          applicationId: appRecord.id,
          userId: appRecord.userId,
          documentCategory: 'manual_delivery_card_pdf',
          originalFileName: pdfFileName,
          storedRelativePath: relativePath,
          mimeType: 'application/pdf',
          fileSize: pdfBuffer.length,
          sha256Checksum: sha256,
          uploadedByRole: 'admin',
          isFinalProcessed: true,
          createdAt: now
        },
        pdfBuffer
      );

      const fulfilmentPayload: FulfilmentPayload = {
        method: 'manual_digital_delivery',
        pin: parsed.values.pin || parsed.values.pin_code || undefined,
        serialNumber: parsed.values.serial_number || parsed.values.serial || undefined,
        token: parsed.values.token || parsed.values.pin_token || undefined,
        accessLink: parsed.values.access_link || parsed.values.portal_url || undefined,
        instructions: instructions || undefined,
        deliveryValues: parsed.values,
        deliveredAt: now,
        deliveredByName: adminName
      };

      const isSuper = req.auth?.adminRole === 'super_admin';
      const approved = await affidavitRepo.approveManualDelivery({
        applicationId: appRecord.id,
        deliveryValues: parsed.values,
        instructions,
        adminNote,
        pdfDocumentId: docRecord.id,
        fulfilmentPayload,
        adminId: req.auth!.userId,
        adminName,
        adminRole: req.auth!.roleLabel || (isSuper ? 'Super Admin (Founder & CEO)' : 'Admin'),
        adminCode: req.auth!.adminCode || (isSuper ? 'SA-001' : '')
      });

      if (!approved) {
        return res.status(500).json({ success: false, message: 'Failed to finalize manual delivery approval.' });
      }

      const snap = appRecord.customerInfoSnapshot || {};
      const customerEmail = String(snap.email || appRecord.userEmail || '').trim();
      const customerName =
        `${snap.firstName || ''} ${snap.middleName || ''} ${snap.surname || ''}`.replace(/\s+/g, ' ').trim() ||
        appRecord.userFullName ||
        'Customer';

      const summaryFields = (service.deliveryFields || []).map((f) => ({
        label: f.label,
        value: parsed.values[f.fieldKey] || '—',
        isSensitive: f.isSensitive
      }));
      if (summaryFields.length === 0) {
        for (const [k, v] of Object.entries(parsed.values)) {
          if (v) summaryFields.push({ label: k.replace(/_/g, ' '), value: v, isSensitive: true });
        }
      }

      const emailResult = await sendManualDeliveryEmail({
        to: customerEmail,
        customerName,
        serviceTitle: service.title,
        referenceNumber: appRecord.referenceNumber,
        deliverySummaryFields: summaryFields,
        instructions,
        portalUrl,
        pdfBuffer,
        pdfFileName
      });

      const updatedDelivery = await affidavitRepo.updateManualDeliveryEmailStatus(
        approved.delivery.id,
        emailResult.status,
        emailResult.sentTo,
        emailResult.error || null
      );

      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: appRecord.id,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_manual_delivery_approved',
        details: {
          referenceNumber: appRecord.referenceNumber,
          deliveryId: approved.delivery.id,
          version: approved.delivery.version,
          pdfDocumentId: docRecord.id,
          emailStatus: emailResult.status,
          emailSentTo: emailResult.sentTo
        },
        createdAt: now
      });

      if (notifyHook) {
        await notifyHook(
          `[COMPLETED] ${appRecord.referenceNumber}`,
          customerName,
          String(snap.phoneNumber || appRecord.userPhone || ''),
          customerEmail,
          `Your ${service.title} (${appRecord.referenceNumber}) has been completed. Your official MenMex Card PDF is available in your portal and emailed.`,
          { eventType: 'status_update', referenceNumber: appRecord.referenceNumber, serviceTitle: service.title }
        ).catch(() => {});
      }

      const refreshedApp = await affidavitRepo.getApplicationById(appRecord.id);
      const cleanDoc = { ...docRecord };
      delete cleanDoc.storedRelativePath;
      res.json({
        success: true,
        application: refreshedApp,
        delivery: updatedDelivery || approved.delivery,
        document: cleanDoc,
        emailResult
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to approve & release delivery.' });
    }
  });

  app.post('/api/admin/affidavits/applications/:id/manual-resend-email', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const appRecord = await affidavitRepo.getApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const delivery = appRecord.manualDelivery;
      if (!delivery || !delivery.isApproved || !delivery.pdfDocumentId) {
        return res.status(400).json({
          success: false,
          message: 'Only approved manual deliveries with a generated PDF card can be emailed.'
        });
      }
      const service = await affidavitRepo.getServiceByIdOrSlug(appRecord.affidavitServiceId);
      const doc = await affidavitRepo.getDocumentById(delivery.pdfDocumentId);
      if (!doc) {
        return res.status(404).json({ success: false, message: 'Approved delivery PDF document not found.' });
      }

      let pdfBuffer: Buffer | null = null;
      if (doc.storedRelativePath) {
        const fullPath = resolveConfinedPath(doc.storedRelativePath);
        if (fs.existsSync(fullPath)) {
          pdfBuffer = fs.readFileSync(fullPath);
        }
      }
      if (!pdfBuffer) {
        pdfBuffer = await affidavitRepo.getDocumentFileBytes(doc.id);
      }
      if (!pdfBuffer && service) {
        pdfBuffer = await generateManualCardPdfBuffer({
          application: appRecord,
          service,
          deliveryValues: delivery.deliveryData,
          instructions: delivery.instructions,
          approvedByName: delivery.approvedByName,
          approvedAt: delivery.approvedAt,
          isPreview: false,
          portalUrl: getBaseUrl(req)
        });
      }
      if (!pdfBuffer) {
        return res.status(500).json({ success: false, message: 'Unable to load PDF bytes for email attachment.' });
      }

      const snap = appRecord.customerInfoSnapshot || {};
      const customerEmail = String(snap.email || appRecord.userEmail || '').trim();
      const customerName =
        `${snap.firstName || ''} ${snap.middleName || ''} ${snap.surname || ''}`.replace(/\s+/g, ' ').trim() ||
        appRecord.userFullName ||
        'Customer';

      const summaryFields = (service?.deliveryFields || []).map((f) => ({
        label: f.label,
        value: delivery.deliveryData[f.fieldKey] || '—',
        isSensitive: f.isSensitive
      }));
      if (summaryFields.length === 0) {
        for (const [k, v] of Object.entries(delivery.deliveryData || {})) {
          if (v) summaryFields.push({ label: k.replace(/_/g, ' '), value: v, isSensitive: true });
        }
      }

      const emailResult = await sendManualDeliveryEmail({
        to: customerEmail,
        customerName,
        serviceTitle: service?.title || appRecord.affidavitTitleSnapshot,
        referenceNumber: appRecord.referenceNumber,
        deliverySummaryFields: summaryFields,
        instructions: delivery.instructions,
        portalUrl: getBaseUrl(req),
        pdfBuffer,
        pdfFileName: doc.originalFileName
      });

      const updatedDelivery = await affidavitRepo.updateManualDeliveryEmailStatus(
        delivery.id,
        emailResult.status,
        emailResult.sentTo,
        emailResult.error || null
      );

      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: appRecord.id,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_manual_delivery_email_resent',
        details: {
          referenceNumber: appRecord.referenceNumber,
          deliveryId: delivery.id,
          emailStatus: emailResult.status,
          emailSentTo: emailResult.sentTo
        },
        createdAt: new Date().toISOString()
      });

      const refreshedApp = await affidavitRepo.getApplicationById(appRecord.id);
      res.json({ success: true, application: refreshedApp, delivery: updatedDelivery, emailResult });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to resend delivery email.' });
    }
  });

  // Admin-only compact horizontal MenMex Application Summary PDF (populates customer info + passport photo; excludes private Tax ID & never uses NIMC branding)
  app.get('/api/admin/affidavits/applications/:id/nin-summary-pdf', requirePermission('manage_applications'), async (req, res) => {
    try {
      const appRecord = await affidavitRepo.getApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const service = await affidavitRepo.getServiceByIdOrSlug(appRecord.affidavitServiceId);

      // Locate applicant passport photo document
      const passportDocId = appRecord.customerInfoSnapshot?.passportPhotoDocId
        ? String(appRecord.customerInfoSnapshot.passportPhotoDocId)
        : (appRecord.documents || []).find((d) => d.documentCategory === 'passport_photo')?.id || null;

      let passportPhotoBuffer: Buffer | null = null;
      if (passportDocId) {
        const passportDoc = await affidavitRepo.getDocumentById(passportDocId);
        if (passportDoc) {
          if (passportDoc.storedRelativePath) {
            try {
              const fullPath = resolveConfinedPath(passportDoc.storedRelativePath);
              if (fs.existsSync(fullPath)) {
                passportPhotoBuffer = fs.readFileSync(fullPath);
              }
            } catch {
              // ignore disk miss
            }
          }
          if (!passportPhotoBuffer || passportPhotoBuffer.length === 0) {
            passportPhotoBuffer = await affidavitRepo.getDocumentFileBytes(passportDoc.id);
          }
        }
      }

      const branding = getResolvedEmailBranding(getBaseUrl(req));
      const pdfBuffer = await generateNinApplicationSummaryPdfBuffer({
        application: appRecord,
        service,
        passportPhotoBuffer,
        portalUrl: branding.publicAppUrl,
        supportEmail: branding.supportEmail,
        supportPhone: branding.supportPhone
      });

      const download = req.query.download === '1';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader(
        'Content-Disposition',
        `${download ? 'attachment' : 'inline'}; filename="${appRecord.referenceNumber}_MenMex_Application_Summary.pdf"`
      );
      return res.send(pdfBuffer);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to generate MenMex application summary PDF.' });
    }
  });

  app.get('/api/admin/affidavits/applications/:id/export', requirePermission('manage_applications'), async (req, res) => {
    try {
      const application = await affidavitRepo.getApplicationById(req.params.id);
      if (!application) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const format = String(req.query.format || 'txt').toLowerCase();
      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${application.referenceNumber}_details.json"`);
        return res.send(JSON.stringify(application, null, 2));
      }

      const snap = application.customerInfoSnapshot || {};
      const lines: string[] = [
        'MENMEX DIGITAL SOLUTION TEAM — AFFIDAVIT APPLICATION PACKET',
        '==============================================================',
        `Reference Number : ${application.referenceNumber}`,
        `Affidavit Type   : ${application.affidavitTitleSnapshot}`,
        `Current Status   : ${application.status}`,
        `Submitted At     : ${application.submittedAt || application.createdAt}`,
        '',
        'APPLICANT / CUSTOMER INFORMATION',
        '--------------------------------',
        `Full Name          : ${[snap.firstName, snap.middleName, snap.surname].filter(Boolean).join(' ') || application.userFullName || '—'}`,
        `Date of Birth      : ${snap.dateOfBirth || '—'}`,
        `Gender             : ${snap.gender || '—'}`,
        `Marital Status     : ${snap.maritalStatus || '—'}`,
        `Occupation         : ${snap.occupation || '—'}`,
        `Phone Number       : ${snap.phoneNumber || application.userPhone || '—'}`,
        `Email Address      : ${snap.email || application.userEmail || '—'}`,
        `Residential Addr   : ${snap.residentialAddress || '—'}`,
        `Nationality        : ${snap.nationality || '—'}`,
        `State / LGA / Town : ${[snap.stateOfOrigin, snap.lga, snap.townOfOrigin].filter(Boolean).join(' / ') || '—'}`,
        `Identification     : ${[snap.idType, snap.idNumber].filter(Boolean).join(' - ') || '—'}`,
        '',
        'AFFIDAVIT-SPECIFIC RESPONSES',
        '----------------------------',
        ...(application.answers || []).map((a) => `${a.fieldLabel}: ${a.fieldValue || '—'}`),
        '',
        'SUPPORTING DOCUMENTS',
        '--------------------',
        ...(application.documents || []).map(
          (d) => `- [${d.isFinalProcessed ? 'FINAL PROCESSED' : d.documentCategory}] ${d.originalFileName} (${Math.round(d.fileSize / 1024)} KB)`
        ),
        '',
        `Declaration Confirmed: ${application.declarationConfirmed ? 'YES' : 'NO'}`,
        `Admin Internal Notes : ${application.adminNotes || 'None'}`,
        ...(application.adminTaxId ? [`Admin Private Tax ID : ${application.adminTaxId}`] : [])
      ];

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${application.referenceNumber}_summary.txt"`);
      return res.send(lines.join('\n'));
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to export application information.' });
    }
  });

  // ==================== UNIFIED ADMIN PAYMENT VERIFICATION & MANAGEMENT ====================

  app.get('/api/admin/payments', requirePermission('manage_payments'), async (_req, res) => {
    try {
      const [attPayments, affPayments, attServices, users, attApps] = await Promise.all([
        attestationRepo.listAllPayments(),
        affidavitRepo.listAllPayments(),
        attestationRepo.listDocumentServices(true),
        attestationRepo.listUsers(),
        attestationRepo.listAllApplications({})
      ]);

      const serviceMap = new Map(attServices.map((s) => [s.id, s.title]));
      const userMap = new Map(users.map((u) => [u.id, u]));
      const appByPayId = new Map(attApps.map((a) => [a.paymentId, a]));

      const unified = [
        ...attPayments.map((p) => {
          const u = userMap.get(p.userId);
          const linkedApp = appByPayId.get(p.id);
          return {
            id: p.id,
            kind: 'attestation' as const,
            reference: p.reference,
            serviceId: p.serviceId,
            serviceTitle: serviceMap.get(p.serviceId) || 'Parent/Guardian Attestation',
            userId: p.userId,
            userFullName: p.userFullName || u?.fullName || 'Student',
            userEmail: p.userEmail || u?.email || '',
            amountKobo: p.amountKobo,
            amountNgn: p.amountNgn,
            currency: p.currency || 'NGN',
            gateway: p.gateway || 'paystack',
            status: p.status,
            gatewayResponse: p.gatewayResponse || null,
            verifiedAt: p.verifiedAt || null,
            createdAt: p.createdAt,
            applicationId: linkedApp?.id || null,
            applicationRef: linkedApp?.referenceNumber || null,
            applicationStatus: linkedApp?.status || null
          };
        }),
        ...affPayments.map((p) => {
          const u = userMap.get(p.userId);
          return {
            id: p.id,
            kind: 'affidavit' as const,
            reference: p.reference,
            serviceId: p.affidavitServiceId,
            serviceTitle: p.affidavitTitle || 'Affidavit Service',
            userId: p.userId,
            userFullName: p.userFullName || u?.fullName || 'Customer',
            userEmail: p.userEmail || u?.email || '',
            amountKobo: p.amountKobo,
            amountNgn: p.amountNgn,
            currency: p.currency || 'NGN',
            gateway: p.gateway || 'paystack',
            status: p.status,
            gatewayResponse: p.gatewayResponse || null,
            verifiedAt: p.verifiedAt || null,
            createdAt: p.createdAt,
            applicationId: p.applicationId || null,
            applicationRef: null,
            applicationStatus: null
          };
        })
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      const summary = {
        totalCount: unified.length,
        verifiedCount: unified.filter((p) => p.status === 'verified').length,
        pendingCount: unified.filter((p) => p.status === 'pending').length,
        failedCount: unified.filter((p) => p.status === 'failed').length,
        totalVerifiedNgn: unified
          .filter((p) => p.status === 'verified')
          .reduce((sum, p) => sum + Number(p.amountNgn || 0), 0)
      };

      res.json({ success: true, payments: unified, summary });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load payment records.' });
    }
  });

  app.post('/api/admin/payments/:kind/:id/verify-gateway', requirePermission('manage_payments'), async (req: AuthenticatedRequest, res) => {
    try {
      const kind = req.params.kind === 'affidavit' ? 'affidavit' : req.params.kind === 'attestation' ? 'attestation' : null;
      if (!kind) {
        return res.status(400).json({ success: false, message: 'Invalid payment type.' });
      }

      const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
      if (!secretKey) {
        return res.status(503).json({
          success: false,
          message: 'Paystack secret key is not configured on the server. Use manual verification if you confirmed receipt.'
        });
      }

      const attPayment =
        kind === 'attestation' ? await attestationRepo.findPaymentById(req.params.id) : null;
      const affPayment =
        kind === 'affidavit' ? await affidavitRepo.findPaymentById(req.params.id) : null;
      const payment = attPayment || affPayment;

      if (!payment) {
        return res.status(404).json({ success: false, message: 'Payment record not found.' });
      }

      if (payment.status === 'verified') {
        const appRecord = attPayment
          ? await ensureApplicationCreatedForPayment(
              attestationRepo,
              attPayment.id,
              attPayment.userId,
              attPayment.serviceId
            )
          : null;
        return res.json({
          success: true,
          message: 'Payment is already verified.',
          payment,
          application: appRecord
        });
      }

      const verifyRes = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(payment.reference)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${secretKey}` }
        }
      );

      const verifyJson = (await verifyRes.json()) as any;
      const txData = verifyJson?.data;
      const gatewayStatus = String(txData?.status || '').toLowerCase();

      if (verifyRes.ok && verifyJson?.status === true && gatewayStatus === 'success') {
        if (
          Number(txData?.amount || 0) < payment.amountKobo ||
          String(txData?.currency || '').toUpperCase() !== 'NGN' ||
          txData?.reference !== payment.reference
        ) {
          return res.status(400).json({
            success: false,
            message: 'Paystack returned amount, currency, or reference mismatch.'
          });
        }

        const gwPayload = {
          verificationMethod: 'admin_paystack_recheck',
          verifiedBy: req.auth!.name || 'Administrator',
          paystackId: txData.id,
          channel: txData.channel,
          paidAt: txData.paid_at,
          gatewayStatus: txData.status,
          gatewayResponse: txData.gateway_response
        };

        if (attPayment) {
          const updated = await attestationRepo.updatePaymentStatus(attPayment.id, 'verified', gwPayload);
          const unlockedApp = await ensureApplicationCreatedForPayment(
            attestationRepo,
            attPayment.id,
            attPayment.userId,
            attPayment.serviceId
          );
          await attestationRepo.addAuditLog({
            id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            applicationId: unlockedApp.id,
            userId: req.auth!.userId,
            actorRole: 'admin',
            action: 'admin_payment_gateway_verified',
            details: { reference: payment.reference, paystackId: txData.id },
            createdAt: new Date().toISOString()
          });
          return res.json({
            success: true,
            message: `Payment ${payment.reference} verified on Paystack and application ${unlockedApp.referenceNumber} unlocked.`,
            payment: updated,
            application: unlockedApp
          });
        }

        const updated = await affidavitRepo.updatePaymentStatus(payment.id, 'verified', gwPayload);
        await attestationRepo.addAuditLog({
          id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          applicationId: null,
          userId: req.auth!.userId,
          actorRole: 'admin',
          action: 'admin_affidavit_payment_gateway_verified',
          details: { reference: payment.reference, paystackId: txData.id },
          createdAt: new Date().toISOString()
        });
        return res.json({
          success: true,
          message: `Affidavit payment ${payment.reference} verified on Paystack and form unlocked.`,
          payment: updated
        });
      }

      if (gatewayStatus === 'failed' || gatewayStatus === 'reversed') {
        const failedPayload = {
          verificationMethod: 'admin_paystack_recheck',
          gatewayStatus,
          gatewayResponse: txData?.gateway_response || verifyJson?.message || 'Transaction failed on Paystack.'
        };
        if (kind === 'attestation') {
          await attestationRepo.updatePaymentStatus(payment.id, 'failed', failedPayload);
        } else {
          await affidavitRepo.updatePaymentStatus(payment.id, 'failed', failedPayload);
        }
        return res.status(400).json({
          success: false,
          message: txData?.gateway_response || 'Paystack confirmed this transaction failed.'
        });
      }

      return res.status(202).json({
        success: false,
        pending: true,
        message: `Paystack status is currently "${gatewayStatus || 'not completed'}". Payment remains pending.`
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Gateway re-verification failed.' });
    }
  });

  app.post('/api/admin/payments/:kind/:id/manual-verify', requirePermission('manage_payments'), async (req: AuthenticatedRequest, res) => {
    try {
      const kind = req.params.kind === 'affidavit' ? 'affidavit' : req.params.kind === 'attestation' ? 'attestation' : null;
      if (!kind) {
        return res.status(400).json({ success: false, message: 'Invalid payment type.' });
      }

      const note = String(req.body?.note || '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 300);
      const attPayment =
        kind === 'attestation' ? await attestationRepo.findPaymentById(req.params.id) : null;
      const affPayment =
        kind === 'affidavit' ? await affidavitRepo.findPaymentById(req.params.id) : null;
      const payment = attPayment || affPayment;

      if (!payment) {
        return res.status(404).json({ success: false, message: 'Payment record not found.' });
      }

      const adminName = req.auth!.name || 'Administrator';
      const now = new Date().toISOString();
      const manualPayload = {
        verificationMethod: 'manual_admin',
        verifiedBy: adminName,
        verifiedAt: now,
        gatewayStatus: 'manual_confirmed',
        gatewayResponse: note ? `Manually verified by ${adminName}: ${note}` : `Manually verified by ${adminName}`
      };

      if (attPayment) {
        const updated = await attestationRepo.updatePaymentStatus(attPayment.id, 'verified', manualPayload);
        const unlockedApp = await ensureApplicationCreatedForPayment(
          attestationRepo,
          attPayment.id,
          attPayment.userId,
          attPayment.serviceId
        );
        await attestationRepo.addAuditLog({
          id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          applicationId: unlockedApp.id,
          userId: req.auth!.userId,
          actorRole: 'admin',
          action: 'admin_payment_manually_verified',
          details: { reference: payment.reference, note },
          createdAt: now
        });
        return res.json({
          success: true,
          message: `Payment ${payment.reference} confirmed manually and application ${unlockedApp.referenceNumber} unlocked.`,
          payment: updated,
          application: unlockedApp
        });
      }

      const updated = await affidavitRepo.updatePaymentStatus(payment.id, 'verified', manualPayload);
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_affidavit_payment_manually_verified',
        details: { reference: payment.reference, note },
        createdAt: now
      });
      return res.json({
        success: true,
        message: `Affidavit payment ${payment.reference} confirmed manually and form unlocked.`,
        payment: updated
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Manual payment verification failed.' });
    }
  });

  app.delete('/api/admin/affidavits/applications/:id', requirePermission('manage_applications'), async (req: AuthenticatedRequest, res) => {
    try {
      const result = await affidavitRepo.deleteApplication(req.params.id);
      if (!result.deleted) {
        return res.status(404).json({ success: false, message: result.message });
      }
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_service_application_deleted',
        details: { deletedApplicationId: req.params.id, referenceNumber: result.referenceNumber },
        createdAt: new Date().toISOString()
      });
      res.json({ success: true, message: result.message });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to delete service application.' });
    }
  });

  app.delete('/api/admin/payments/:kind/:id', requirePermission('manage_payments'), async (req: AuthenticatedRequest, res) => {
    try {
      const kind = req.params.kind === 'affidavit' ? 'affidavit' : req.params.kind === 'attestation' ? 'attestation' : null;
      if (!kind) {
        return res.status(400).json({ success: false, message: 'Invalid payment type.' });
      }
      const cascade = req.query.cascade === 'true' || req.body?.cascade === true;
      const result =
        kind === 'attestation'
          ? await attestationRepo.deletePayment(req.params.id, { cascade })
          : await affidavitRepo.deletePayment(req.params.id);

      if (!result.deleted) {
        const status = result.code === 'NOT_FOUND' ? 404 : result.code === 'LINKED' ? 409 : 400;
        return res.status(status).json({ success: false, code: result.code, message: result.message });
      }
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_payment_deleted',
        details: { kind, paymentId: req.params.id, cascade },
        createdAt: new Date().toISOString()
      });
      res.json({ success: true, message: result.message });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to delete payment record.' });
    }
  });
}
