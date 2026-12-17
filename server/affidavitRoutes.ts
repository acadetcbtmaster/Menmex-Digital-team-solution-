import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Express } from 'express';
import {
  AuthenticatedRequest,
  requireAdmin,
  requireAuth,
  requireStudent
} from './attestationAuth.ts';
import type { AttestationRepository } from './attestationDb.ts';
import type { AffidavitRepository } from './affidavitDb.ts';
import { ensureApplicationCreatedForPayment } from './attestationRoutes.ts';
import { AFFIDAVIT_STATUSES, type AffidavitStatus } from '../src/types/affidavit.ts';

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

export function registerAffidavitRoutes(
  app: Express,
  affidavitRepo: AffidavitRepository,
  attestationRepo: AttestationRepository,
  notifyHook?: (
    subject: string,
    fullName: string,
    phone: string,
    email: string,
    message: string
  ) => Promise<void>
): void {
  // 1. Public & Customer Catalog (All 37 Affidavit Types + Search + Dynamic Fields)
  app.get('/api/affidavits/services', async (req, res) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const categoryGroup = String(req.query.category || '').trim();
      let services = await affidavitRepo.listServices(false);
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
      res.json({ success: true, total: services.length, services, gateway: getPaystackGatewayInfo() });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Unable to load affidavit catalogue.' });
    }
  });

  app.get('/api/affidavits/services/:idOrSlug', async (req, res) => {
    try {
      const service = await affidavitRepo.getServiceByIdOrSlug(req.params.idOrSlug);
      if (!service || !service.isActive) {
        return res.status(404).json({ success: false, message: 'Affidavit service not found.' });
      }
      res.json({ success: true, service, gateway: getPaystackGatewayInfo() });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Unable to load affidavit details.' });
    }
  });

  // 1B. Affidavit Paystack Payments (Pay Before Form Access)
  app.get('/api/affidavits/payments', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const payments = await affidavitRepo.listPaymentsByUser(req.auth!.userId);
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

      const availablePayment = await affidavitRepo.findAvailableVerifiedPaymentForService(req.auth!.userId, service.id);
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

      // Guard against duplicate payment if customer already paid and hasn't used it yet
      const existingPaid = await affidavitRepo.findAvailableVerifiedPaymentForService(req.auth!.userId, service.id);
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

      const user = await attestationRepo.findUserById(req.auth!.userId);
      if (!user) {
        return res.status(404).json({ success: false, message: 'Customer account not found.' });
      }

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
          email: user.email,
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
      const userId = req.auth!.userId;
      const user = await attestationRepo.findUserById(userId);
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
      const userId = req.auth!.userId;
      const user = await attestationRepo.findUserById(userId);
      const profile = await affidavitRepo.upsertCustomerProfile(userId, req.body || {}, {
        fullName: user?.fullName || req.auth!.name,
        email: user?.email || req.auth!.email,
        phoneNumber: user?.phoneNumber || ''
      });
      res.json({ success: true, profile });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to save customer profile.' });
    }
  });

  // 3. Secure Private Document Upload (JPG/PNG/PDF, <= 5MB, magic-byte checked, stored outside public webroot)
  app.post('/api/affidavits/documents/upload', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const { applicationId, documentCategory, fileName, fileBase64 } = req.body || {};
      if (!fileName || !fileBase64 || !documentCategory) {
        return res.status(400).json({
          success: false,
          message: 'Document category, filename, and file content are required.'
        });
      }

      if (applicationId) {
        const appRecord = await affidavitRepo.getApplicationById(String(applicationId));
        if (!appRecord || appRecord.userId !== req.auth!.userId) {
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

      const safeOwnerFolder = req.auth!.userId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const storedFileName = `${crypto.randomUUID()}${verified.extension}`;
      const relativePath = path.join(safeOwnerFolder, storedFileName);
      const targetPath = resolveConfinedPath(relativePath);

      const folderPath = path.dirname(targetPath);
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }
      fs.writeFileSync(targetPath, verified.buffer);

      const safeOriginalName = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120) || `document${verified.extension}`;
      const docRecord = await affidavitRepo.saveDocumentRecord({
        id: `aff-doc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        applicationId: applicationId ? String(applicationId) : null,
        userId: req.auth!.userId,
        documentCategory: String(documentCategory).trim().slice(0, 80),
        originalFileName: safeOriginalName,
        storedRelativePath: relativePath,
        mimeType: verified.mimeType,
        fileSize: verified.buffer.length,
        sha256Checksum: verified.sha256,
        uploadedByRole: req.auth!.role === 'admin' ? 'admin' : 'student',
        isFinalProcessed: false,
        createdAt: new Date().toISOString()
      });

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
      if (!doc || !doc.storedRelativePath) {
        return res.status(404).json({ success: false, message: 'Document not found.' });
      }
      if (req.auth!.role !== 'admin' && doc.userId !== req.auth!.userId) {
        return res.status(403).json({ success: false, message: 'Access denied to this document.' });
      }

      const fullPath = resolveConfinedPath(doc.storedRelativePath);
      if (!fs.existsSync(fullPath)) {
        return res.status(404).json({ success: false, message: 'Stored file missing on server disk.' });
      }

      const inline = req.query.inline === '1';
      const safeName = doc.originalFileName.replace(/["\r\n]/g, '');
      res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${safeName}"`);
      return res.sendFile(fullPath);
    } catch (err: any) {
      return res.status(403).json({ success: false, message: err?.message || 'Invalid file access request.' });
    }
  });

  // 4. Customer Affidavit Applications
  app.get('/api/affidavits/applications', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const applications = await affidavitRepo.listApplicationsByUser(req.auth!.userId);
      res.json({ success: true, applications });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load affidavit applications.' });
    }
  });

  app.get('/api/affidavits/applications/:id', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const appRecord = await affidavitRepo.getApplicationById(req.params.id);
      if (!appRecord) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      if (req.auth!.role !== 'admin' && appRecord.userId !== req.auth!.userId) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
      res.json({ success: true, application: appRecord });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Unable to retrieve application.' });
    }
  });

  app.post('/api/affidavits/applications', requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.auth!.userId;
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
        return res.status(404).json({ success: false, message: 'Selected affidavit type is invalid or inactive.' });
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

      const customerSnapshot = customerInfo || {};
      const user = await attestationRepo.findUserById(userId);
      await affidavitRepo.upsertCustomerProfile(userId, customerSnapshot, {
        fullName: user?.fullName || req.auth!.name,
        email: user?.email || req.auth!.email,
        phoneNumber: user?.phoneNumber || ''
      });

      const fieldMap = new Map((service.fields || []).map((f) => [f.fieldKey, f]));
      const submittedAnswers = Array.isArray(answers) ? answers : [];

      for (const reqField of (service.fields || []).filter((f) => f.isRequired)) {
        const match = submittedAnswers.find((a: any) => a.fieldKey === reqField.fieldKey);
        if (!match || !String(match.fieldValue || '').trim()) {
          return res.status(400).json({
            success: false,
            message: `Required field missing: ${reqField.label}`
          });
        }
      }

      const normalizedAnswers = submittedAnswers.map((a: any) => ({
        fieldKey: String(a.fieldKey || ''),
        fieldLabel: fieldMap.get(String(a.fieldKey || ''))?.label || String(a.fieldLabel || a.fieldKey || ''),
        fieldValue: String(a.fieldValue ?? '').trim()
      }));

      const extraProfileDocIds = [
        customerSnapshot.passportPhotoDocId,
        customerSnapshot.signatureDocId
      ].filter(Boolean);
      const allDocIds = Array.from(
        new Set([...(Array.isArray(documentIds) ? documentIds.map(String) : []), ...extraProfileDocIds.map(String)])
      );

      const created = await affidavitRepo.createApplication({
        userId,
        service,
        customerInfoSnapshot: customerSnapshot,
        answers: normalizedAnswers,
        documentIds: allDocIds,
        declarationConfirmed: Boolean(declarationConfirmed),
        actorName: user?.fullName || req.auth!.name,
        paymentId: verifiedPayment?.id || null,
        paymentReference: verifiedPayment?.reference || null
      });

      if (notifyHook) {
        const applicantFullName =
          `${customerSnapshot.firstName || ''} ${customerSnapshot.surname || ''}`.trim() || req.auth!.name;
        await notifyHook(
          `[AFFIDAVIT] ${created.referenceNumber}`,
          applicantFullName,
          String(customerSnapshot.phoneNumber || user?.phoneNumber || ''),
          String(customerSnapshot.email || user?.email || ''),
          `New Affidavit application submitted: ${service.title} (${created.referenceNumber})`
        ).catch(() => {});
      }

      res.status(201).json({ success: true, application: created });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to submit affidavit application.' });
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
      if (!['Correction Required', 'Pending Review', 'Awaiting Payment'].includes(existing.status)) {
        return res.status(400).json({
          success: false,
          message: `Application in status "${existing.status}" cannot be edited by customer.`
        });
      }

      const { customerInfo, answers, documentIds, declarationConfirmed } = req.body || {};
      const service = await affidavitRepo.getServiceByIdOrSlug(existing.affidavitServiceId);
      const fieldMap = new Map((service?.fields || []).map((f) => [f.fieldKey, f]));
      const submittedAnswers = Array.isArray(answers) ? answers : [];
      const normalizedAnswers = submittedAnswers.map((a: any) => ({
        fieldKey: String(a.fieldKey || ''),
        fieldLabel: fieldMap.get(String(a.fieldKey || ''))?.label || String(a.fieldLabel || a.fieldKey || ''),
        fieldValue: String(a.fieldValue ?? '').trim()
      }));

      const user = await attestationRepo.findUserById(req.auth!.userId);
      if (customerInfo) {
        await affidavitRepo.upsertCustomerProfile(req.auth!.userId, customerInfo, {
          fullName: user?.fullName || req.auth!.name,
          email: user?.email || req.auth!.email,
          phoneNumber: user?.phoneNumber || ''
        });
      }

      const updated = await affidavitRepo.updateApplicationByCustomer(existing.id, req.auth!.userId, {
        customerInfoSnapshot: customerInfo || existing.customerInfoSnapshot,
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

  // 5. Admin Routes (Strictly protected by requireAdmin)
  app.get('/api/admin/affidavits/services', requireAdmin, async (_req, res) => {
    try {
      const services = await affidavitRepo.listServices(true);
      res.json({ success: true, services });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load affidavit catalogue.' });
    }
  });

  app.put('/api/admin/affidavits/services/bulk-pricing', requireAdmin, async (req, res) => {
    try {
      const feeNgn = Math.max(0, Number(req.body?.feeNgn ?? 5000));
      const paymentRequired = Boolean(req.body?.paymentRequired ?? true);
      const services = await affidavitRepo.bulkUpdatePricing(feeNgn, paymentRequired);
      res.json({ success: true, services });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to bulk update affidavit fees.' });
    }
  });

  app.post('/api/admin/affidavits/services', requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      if (title.length < 3) {
        return res.status(400).json({ success: false, message: 'Affidavit title is required (min 3 characters).' });
      }
      const created = await affidavitRepo.createService(req.body || {});
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_affidavit_service_created',
        details: { serviceId: created.id, title: created.title },
        createdAt: new Date().toISOString()
      });
      res.status(201).json({ success: true, service: created, message: `Added "${created.title}" to catalogue.` });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to create affidavit service.' });
    }
  });

  app.put('/api/admin/affidavits/services/:id', requireAdmin, async (req, res) => {
    try {
      const updated = await affidavitRepo.updateServiceMetadata(req.params.id, req.body || {});
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Affidavit service not found.' });
      }
      res.json({ success: true, service: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to update affidavit service.' });
    }
  });

  app.delete('/api/admin/affidavits/services/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await affidavitRepo.deleteService(req.params.id);
      if (!result.deleted) {
        const status = result.code === 'NOT_FOUND' ? 404 : 400;
        return res.status(status).json({ success: false, message: result.message });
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
      res.status(500).json({ success: false, message: err?.message || 'Failed to delete affidavit service.' });
    }
  });

  app.put('/api/admin/affidavits/services/:id/fields', requireAdmin, async (req, res) => {
    try {
      const service = await affidavitRepo.getServiceByIdOrSlug(req.params.id);
      if (!service) {
        return res.status(404).json({ success: false, message: 'Affidavit service not found.' });
      }
      const incomingFields = Array.isArray(req.body?.fields) ? req.body.fields : [];
      const fields = await affidavitRepo.replaceServiceFields(service.id, incomingFields);
      res.json({ success: true, fields });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to save dynamic fields.' });
    }
  });

  app.get('/api/admin/affidavits/applications', requireAdmin, async (req, res) => {
    try {
      const search = String(req.query.search || '').trim();
      const serviceId = String(req.query.serviceId || '').trim();
      const status = String(req.query.status || '').trim();
      const applications = await affidavitRepo.listAllApplicationsForAdmin({ search, serviceId, status });
      res.json({ success: true, applications });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to list affidavit applications.' });
    }
  });

  app.get('/api/admin/affidavits/applications/:id', requireAdmin, async (req, res) => {
    try {
      const application = await affidavitRepo.getApplicationById(req.params.id);
      if (!application) {
        return res.status(404).json({ success: false, message: 'Affidavit application not found.' });
      }
      res.json({ success: true, application });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to retrieve affidavit application.' });
    }
  });

  app.patch('/api/admin/affidavits/applications/:id/status', requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const { status, adminNotes, correctionNote, rejectionReason, historyNote } = req.body || {};
      if (status && !AFFIDAVIT_STATUSES.includes(status as AffidavitStatus)) {
        return res.status(400).json({ success: false, message: 'Invalid affidavit application status.' });
      }

      const updated = await affidavitRepo.updateApplicationByAdmin(req.params.id, {
        status: status as AffidavitStatus | undefined,
        adminNotes,
        correctionNote,
        rejectionReason,
        adminId: req.auth!.userId,
        adminName: req.auth!.name || 'Administrator',
        historyNote
      });

      if (!updated) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }

      res.json({ success: true, application: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to update application status.' });
    }
  });

  app.post('/api/admin/affidavits/applications/:id/final-document', requireAdmin, async (req: AuthenticatedRequest, res) => {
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

      const safeOriginalName = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120) || `processed_affidavit${verified.extension}`;

      const finalDoc = await affidavitRepo.saveDocumentRecord({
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
      });

      const targetStatus: AffidavitStatus =
        markReadyStatus && AFFIDAVIT_STATUSES.includes(markReadyStatus)
          ? markReadyStatus
          : appRecord.status === 'Completed'
          ? 'Completed'
          : 'Ready for Collection';

      const updated = await affidavitRepo.updateApplicationByAdmin(appRecord.id, {
        status: targetStatus,
        finalDocumentId: finalDoc.id,
        adminId: req.auth!.userId,
        adminName: req.auth!.name || 'Administrator',
        historyNote: `Attached legally processed file (${safeOriginalName})`
      });

      res.status(201).json({ success: true, application: updated, document: finalDoc });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to upload processed document.' });
    }
  });

  app.get('/api/admin/affidavits/applications/:id/export', requireAdmin, async (req, res) => {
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
        `Admin Internal Notes : ${application.adminNotes || 'None'}`
      ];

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${application.referenceNumber}_summary.txt"`);
      return res.send(lines.join('\n'));
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to export application information.' });
    }
  });

  // ==================== UNIFIED ADMIN PAYMENT VERIFICATION & MANAGEMENT ====================

  app.get('/api/admin/payments', requireAdmin, async (_req, res) => {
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

  app.post('/api/admin/payments/:kind/:id/verify-gateway', requireAdmin, async (req: AuthenticatedRequest, res) => {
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

  app.post('/api/admin/payments/:kind/:id/manual-verify', requireAdmin, async (req: AuthenticatedRequest, res) => {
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

  app.delete('/api/admin/payments/:kind/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const kind = req.params.kind === 'affidavit' ? 'affidavit' : req.params.kind === 'attestation' ? 'attestation' : null;
      if (!kind) {
        return res.status(400).json({ success: false, message: 'Invalid payment type.' });
      }
      const result =
        kind === 'attestation'
          ? await attestationRepo.deletePayment(req.params.id)
          : await affidavitRepo.deletePayment(req.params.id);

      if (!result.deleted) {
        const status = result.code === 'NOT_FOUND' ? 404 : result.code === 'VERIFIED' || result.code === 'LINKED' ? 409 : 400;
        return res.status(status).json({ success: false, message: result.message });
      }
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        applicationId: null,
        userId: req.auth!.userId,
        actorRole: 'admin',
        action: 'admin_payment_deleted',
        details: { kind, paymentId: req.params.id },
        createdAt: new Date().toISOString()
      });
      res.json({ success: true, message: result.message });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to delete payment record.' });
    }
  });
}
