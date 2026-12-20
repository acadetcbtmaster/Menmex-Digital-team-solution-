import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import pg from 'pg';
import * as webpushNamespace from 'web-push';
const webpush = ((webpushNamespace as any).default || webpushNamespace) as typeof webpushNamespace;

export type AdminNotificationEventType =
  | 'new_application'
  | 'enquiry'
  | 'contact'
  | 'status_update'
  | 'test';

export interface AdminNotificationPayload {
  dedupeKey: string;
  eventType: AdminNotificationEventType;
  referenceNumber: string;
  serviceTitle: string;
  categoryName?: string;
  applicantName: string;
  applicantPhone?: string;
  applicantEmail?: string;
  summaryMessage: string;
  adminTab?: 'affidavits' | 'attestation' | 'enquiries' | 'contacts' | 'automation';
  submittedAt?: string;
  recipientEmailOverride?: string;
  recipientEmailsOverride?: string[];
  enableEmail?: boolean;
  ntfyTopicOverride?: string;
  forceResend?: boolean;
}

export interface AdminPushSubscriptionRecord {
  id: string;
  channel: 'web_push' | 'fcm';
  endpoint: string;
  p256dh?: string | null;
  auth?: string | null;
  fcmToken?: string | null;
  deviceLabel: string;
  userAgent?: string | null;
  isActive: boolean;
  createdAt: string;
  lastSeenAt: string;
}

export interface AdminDispatchRecord {
  id: string;
  dedupeKey: string;
  eventType: AdminNotificationEventType;
  referenceNumber: string;
  serviceTitle: string;
  categoryName: string;
  applicantName: string;
  applicantPhone: string;
  applicantEmail: string;
  summaryMessage: string;
  adminUrl: string;
  emailStatus: 'pending' | 'sent' | 'logged' | 'failed' | 'skipped';
  emailProvider: string | null;
  emailRecipient: string | null;
  emailError: string | null;
  pushStatus: 'pending' | 'sent' | 'logged' | 'failed' | 'skipped';
  pushDeliveredCount: number;
  pushFailedCount: number;
  pushError: string | null;
  fcmStatus: 'sent' | 'failed' | 'skipped' | 'logged';
  ntfyStatus: 'sent' | 'failed' | 'skipped' | 'logged';
  attempts: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  createdAt: string;
  sentAt: string | null;
}

interface LocalNotificationStore {
  config: Record<string, string>;
  subscriptions: AdminPushSubscriptionRecord[];
  dispatches: AdminDispatchRecord[];
}

function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeRecipientEmailList(emails: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of emails) {
    const parts = String(raw ?? '')
      .split(/[,;\n]+/)
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean);
    for (const email of parts) {
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !seen.has(email)) {
        seen.add(email);
        out.push(email);
      }
    }
  }
  return out;
}

function formatNigeriaTime(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  try {
    return date.toLocaleString('en-NG', {
      timeZone: 'Africa/Lagos',
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }) + ' WAT';
  } catch {
    return date.toISOString();
  }
}

function getAppBaseUrl(): string {
  const envUrl =
    process.env.APP_URL?.trim() ||
    process.env.RENDER_EXTERNAL_URL?.trim() ||
    process.env.PUBLIC_APP_URL?.trim() ||
    '';
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

function getFcmServiceAccount(): {
  projectId: string;
  clientEmail: string;
  privateKey: string;
} | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: String(parsed.project_id),
          clientEmail: String(parsed.client_email),
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n')
        };
      }
    } catch {
      console.warn('[ADMIN_NOTIFY] Invalid FIREBASE_SERVICE_ACCOUNT_JSON format.');
    }
  }
  const projectId = process.env.FCM_PROJECT_ID?.trim() || '';
  const clientEmail = process.env.FCM_CLIENT_EMAIL?.trim() || '';
  const privateKey = (process.env.FCM_PRIVATE_KEY?.trim() || '').replace(/\\n/g, '\n');
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

function getEmailProviderInfo(): {
  provider: 'resend' | 'smtp' | 'none';
  configured: boolean;
  fromAddress: string;
} {
  const resendKey = process.env.RESEND_API_KEY?.trim() || '';
  const smtpHost = process.env.SMTP_HOST?.trim() || '';
  const smtpUser = process.env.SMTP_USER?.trim() || '';
  const smtpPass = process.env.SMTP_PASS?.trim() || '';
  const customFrom = process.env.EMAIL_FROM?.trim() || process.env.SMTP_FROM?.trim() || '';

  if (resendKey) {
    return {
      provider: 'resend',
      configured: true,
      fromAddress: customFrom || 'MenMex Digital Solution Team <onboarding@resend.dev>'
    };
  }
  if (smtpHost && smtpUser && smtpPass) {
    return {
      provider: 'smtp',
      configured: true,
      fromAddress: customFrom || `MenMex Digital Solution Team <${smtpUser}>`
    };
  }
  return {
    provider: 'none',
    configured: false,
    fromAddress: customFrom || 'MenMex Digital Solution Team <noreply@menmexdigital.com>'
  };
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export class AdminNotificationService {
  private pool: pg.Pool | null;
  private localFile: string;
  private store: LocalNotificationStore;
  private vapidPublicKey = '';
  private vapidPrivateKey = '';
  private vapidSubject = 'mailto:idrismohamed2521@gmail.com';
  private cachedFcmAccessToken: { token: string; expiresAt: number } | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private isProcessingRetries = false;

  constructor(pool: pg.Pool | null) {
    this.pool = pool;
    this.localFile = path.resolve(process.cwd(), 'data', 'admin_notifications.json');
    this.store = this.loadLocalStore();
  }

  private loadLocalStore(): LocalNotificationStore {
    try {
      const dir = path.dirname(this.localFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(this.localFile)) {
        const raw = JSON.parse(fs.readFileSync(this.localFile, 'utf-8'));
        return {
          config: raw?.config && typeof raw.config === 'object' ? raw.config : {},
          subscriptions: Array.isArray(raw?.subscriptions) ? raw.subscriptions : [],
          dispatches: Array.isArray(raw?.dispatches) ? raw.dispatches : []
        };
      }
    } catch (err) {
      console.warn('[ADMIN_NOTIFY] Could not load local notification store:', err);
    }
    return { config: {}, subscriptions: [], dispatches: [] };
  }

  private saveLocalStore(): void {
    try {
      const dir = path.dirname(this.localFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (this.store.dispatches.length > 200) {
        this.store.dispatches = this.store.dispatches.slice(0, 200);
      }
      fs.writeFileSync(this.localFile, JSON.stringify(this.store, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[ADMIN_NOTIFY] Could not save local notification store:', err);
    }
  }

  private handlePgFailure(err: any): void {
    const code = err?.code || '';
    if (code === 'ENOTFOUND' || code === 'ECONNREFUSED' || code === 'ETIMEDOUT') {
      console.warn(`[ADMIN_NOTIFY] PostgreSQL unreachable (${code}); falling back to local store.`);
      this.pool = null;
      return;
    }
    throw err;
  }

  public async initialize(): Promise<void> {
    if (this.pool) {
      try {
        const migPath = path.resolve(process.cwd(), 'migrations', '006_admin_notifications.sql');
        if (fs.existsSync(migPath)) {
          await this.pool.query(fs.readFileSync(migPath, 'utf-8'));
        }
      } catch (err: any) {
        console.warn('[ADMIN_NOTIFY] Migration warning, using local fallback:', err?.message || err);
        this.pool = null;
      }
    }

    await this.ensureVapidKeys();
    this.startRetryScheduler();
    console.log(
      `[ADMIN_NOTIFY] Initialized | Email: ${getEmailProviderInfo().provider} | WebPush: ready | FCM: ${getFcmServiceAccount() ? 'configured' : 'optional'} | ntfy: ${this.getConfiguredNtfyTopic() ? 'configured' : 'optional'}`
    );
  }

  private async ensureVapidKeys(): Promise<void> {
    const envPub = process.env.VAPID_PUBLIC_KEY?.trim() || '';
    const envPriv = process.env.VAPID_PRIVATE_KEY?.trim() || '';
    const envSubject = process.env.VAPID_SUBJECT?.trim() || '';
    if (envSubject) this.vapidSubject = envSubject;

    if (envPub && envPriv) {
      this.vapidPublicKey = envPub;
      this.vapidPrivateKey = envPriv;
    } else {
      let pub = await this.getConfigValue('vapid_public_key');
      let priv = await this.getConfigValue('vapid_private_key');
      if (!pub || !priv) {
        const generated = webpush.generateVAPIDKeys();
        pub = generated.publicKey;
        priv = generated.privateKey;
        await this.setConfigValue('vapid_public_key', pub);
        await this.setConfigValue('vapid_private_key', priv);
      }
      this.vapidPublicKey = pub;
      this.vapidPrivateKey = priv;
    }

    try {
      webpush.setVapidDetails(this.vapidSubject, this.vapidPublicKey, this.vapidPrivateKey);
    } catch (err) {
      console.warn('[ADMIN_NOTIFY] VAPID setup warning:', err);
    }
  }

  private async getConfigValue(key: string): Promise<string | null> {
    if (this.pool) {
      try {
        const r = await this.pool.query('SELECT value FROM admin_notification_config WHERE key = $1 LIMIT 1', [key]);
        if (r.rows.length > 0) return r.rows[0].value;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return this.store.config[key] || null;
  }

  private async setConfigValue(key: string, value: string): Promise<void> {
    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO admin_notification_config (key, value, updated_at)
           VALUES ($1, $2, CURRENT_TIMESTAMP)
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
          [key, value]
        );
        return;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    this.store.config[key] = value;
    this.saveLocalStore();
  }

  public getConfiguredNtfyTopic(override?: string): string {
    const envTopic = process.env.NTFY_TOPIC?.trim() || '';
    return String(override || envTopic || '').trim().replace(/^\/+|\/+$/g, '');
  }

  public getVapidPublicKey(): string {
    return this.vapidPublicKey;
  }

  public async getStatus(defaultAdminEmail?: string, ntfyTopicOverride?: string, additionalEmails?: string[]) {
    const emailInfo = getEmailProviderInfo();
    const subs = await this.listSubscriptions(true);
    const webPushCount = subs.filter((s) => s.channel === 'web_push').length;
    const fcmDeviceCount = subs.filter((s) => s.channel === 'fcm').length;
    const fcmConfigured = Boolean(getFcmServiceAccount());
    const ntfyTopic = this.getConfiguredNtfyTopic(ntfyTopicOverride);
    const primaryRecipient =
      defaultAdminEmail || process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || 'idrismohamed2521@gmail.com';
    const recipients = normalizeRecipientEmailList([primaryRecipient, ...(additionalEmails || [])]);

    return {
      email: {
        provider: emailInfo.provider,
        configured: emailInfo.configured,
        recipient: recipients[0] || primaryRecipient,
        recipients,
        fromAddress: emailInfo.fromAddress
      },
      webPush: {
        configured: Boolean(this.vapidPublicKey && this.vapidPrivateKey),
        publicKey: this.vapidPublicKey,
        activeDevices: webPushCount
      },
      fcm: {
        configured: fcmConfigured,
        activeDevices: fcmDeviceCount
      },
      ntfy: {
        configured: Boolean(ntfyTopic),
        server: (process.env.NTFY_SERVER_URL?.trim() || 'https://ntfy.sh').replace(/\/+$/, ''),
        topicConfigured: Boolean(ntfyTopic)
      },
      appBaseUrl: getAppBaseUrl(),
      activeSubscriptions: subs.map((s) => ({
        id: s.id,
        channel: s.channel,
        deviceLabel: s.deviceLabel,
        isActive: s.isActive,
        lastSeenAt: s.lastSeenAt
      }))
    };
  }

  public async listSubscriptions(activeOnly = true): Promise<AdminPushSubscriptionRecord[]> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          activeOnly
            ? 'SELECT * FROM admin_push_subscriptions WHERE is_active = TRUE ORDER BY last_seen_at DESC'
            : 'SELECT * FROM admin_push_subscriptions ORDER BY last_seen_at DESC'
        );
        return res.rows.map((r) => ({
          id: r.id,
          channel: r.channel === 'fcm' ? 'fcm' : 'web_push',
          endpoint: r.endpoint,
          p256dh: r.p256dh || null,
          auth: r.auth || null,
          fcmToken: r.fcm_token || null,
          deviceLabel: r.device_label || 'Admin Device',
          userAgent: r.user_agent || null,
          isActive: Boolean(r.is_active),
          createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
          lastSeenAt: r.last_seen_at instanceof Date ? r.last_seen_at.toISOString() : String(r.last_seen_at || '')
        }));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return this.store.subscriptions
      .filter((s) => !activeOnly || s.isActive)
      .sort((a, b) => (b.lastSeenAt || '').localeCompare(a.lastSeenAt || ''));
  }

  public async upsertWebPushSubscription(params: {
    endpoint: string;
    p256dh: string;
    auth: string;
    deviceLabel?: string;
    userAgent?: string;
  }): Promise<AdminPushSubscriptionRecord> {
    const endpoint = params.endpoint.trim();
    const id = `sub-${crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 20)}`;
    const now = new Date().toISOString();
    const record: AdminPushSubscriptionRecord = {
      id,
      channel: 'web_push',
      endpoint,
      p256dh: params.p256dh.trim(),
      auth: params.auth.trim(),
      fcmToken: null,
      deviceLabel: (params.deviceLabel || 'Admin Phone / Browser').trim().slice(0, 120),
      userAgent: (params.userAgent || '').slice(0, 300) || null,
      isActive: true,
      createdAt: now,
      lastSeenAt: now
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO admin_push_subscriptions (
            id, channel, endpoint, p256dh, auth, fcm_token, device_label, user_agent, is_active, created_at, last_seen_at
          ) VALUES ($1, 'web_push', $2, $3, $4, NULL, $5, $6, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          ON CONFLICT (endpoint) DO UPDATE SET
            p256dh = EXCLUDED.p256dh,
            auth = EXCLUDED.auth,
            device_label = EXCLUDED.device_label,
            user_agent = EXCLUDED.user_agent,
            is_active = TRUE,
            last_seen_at = CURRENT_TIMESTAMP`,
          [record.id, record.endpoint, record.p256dh, record.auth, record.deviceLabel, record.userAgent]
        );
        return record;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.store.subscriptions.findIndex((s) => s.endpoint === endpoint);
    if (idx !== -1) {
      this.store.subscriptions[idx] = { ...this.store.subscriptions[idx], ...record, createdAt: this.store.subscriptions[idx].createdAt };
    } else {
      this.store.subscriptions.unshift(record);
    }
    this.saveLocalStore();
    return record;
  }

  public async upsertFcmToken(params: {
    token: string;
    deviceLabel?: string;
    userAgent?: string;
  }): Promise<AdminPushSubscriptionRecord> {
    const cleanToken = params.token.trim();
    const endpoint = `fcm:${cleanToken}`;
    const id = `fcm-${crypto.createHash('sha256').update(cleanToken).digest('hex').slice(0, 20)}`;
    const now = new Date().toISOString();
    const record: AdminPushSubscriptionRecord = {
      id,
      channel: 'fcm',
      endpoint,
      p256dh: null,
      auth: null,
      fcmToken: cleanToken,
      deviceLabel: (params.deviceLabel || 'Android Phone (FCM)').trim().slice(0, 120),
      userAgent: (params.userAgent || '').slice(0, 300) || null,
      isActive: true,
      createdAt: now,
      lastSeenAt: now
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO admin_push_subscriptions (
            id, channel, endpoint, p256dh, auth, fcm_token, device_label, user_agent, is_active, created_at, last_seen_at
          ) VALUES ($1, 'fcm', $2, NULL, NULL, $3, $4, $5, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          ON CONFLICT (endpoint) DO UPDATE SET
            fcm_token = EXCLUDED.fcm_token,
            device_label = EXCLUDED.device_label,
            user_agent = EXCLUDED.user_agent,
            is_active = TRUE,
            last_seen_at = CURRENT_TIMESTAMP`,
          [record.id, record.endpoint, record.fcmToken, record.deviceLabel, record.userAgent]
        );
        return record;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.store.subscriptions.findIndex((s) => s.endpoint === endpoint);
    if (idx !== -1) {
      this.store.subscriptions[idx] = { ...this.store.subscriptions[idx], ...record, createdAt: this.store.subscriptions[idx].createdAt };
    } else {
      this.store.subscriptions.unshift(record);
    }
    this.saveLocalStore();
    return record;
  }

  public async deactivateSubscription(idOrEndpoint: string): Promise<boolean> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          'UPDATE admin_push_subscriptions SET is_active = FALSE WHERE id = $1 OR endpoint = $1',
          [idOrEndpoint]
        );
        return (res.rowCount || 0) > 0;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    let changed = false;
    for (const s of this.store.subscriptions) {
      if ((s.id === idOrEndpoint || s.endpoint === idOrEndpoint) && s.isActive) {
        s.isActive = false;
        changed = true;
      }
    }
    if (changed) this.saveLocalStore();
    return changed;
  }

  public async removeSubscription(id: string): Promise<boolean> {
    if (this.pool) {
      try {
        const res = await this.pool.query('DELETE FROM admin_push_subscriptions WHERE id = $1', [id]);
        return (res.rowCount || 0) > 0;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    const before = this.store.subscriptions.length;
    this.store.subscriptions = this.store.subscriptions.filter((s) => s.id !== id);
    if (this.store.subscriptions.length !== before) {
      this.saveLocalStore();
      return true;
    }
    return false;
  }

  private mapDispatchRow(r: any): AdminDispatchRecord {
    return {
      id: r.id,
      dedupeKey: r.dedupe_key,
      eventType: r.event_type,
      referenceNumber: r.reference_number,
      serviceTitle: r.service_title,
      categoryName: r.category_name || '',
      applicantName: r.applicant_name,
      applicantPhone: r.applicant_phone || '',
      applicantEmail: r.applicant_email || '',
      summaryMessage: r.summary_message || '',
      adminUrl: r.admin_url || '',
      emailStatus: r.email_status,
      emailProvider: r.email_provider || null,
      emailRecipient: r.email_recipient || null,
      emailError: r.email_error || null,
      pushStatus: r.push_status,
      pushDeliveredCount: Number(r.push_delivered_count || 0),
      pushFailedCount: Number(r.push_failed_count || 0),
      pushError: r.push_error || null,
      fcmStatus: r.fcm_status || 'skipped',
      ntfyStatus: r.ntfy_status || 'skipped',
      attempts: Number(r.attempts || 0),
      maxAttempts: Number(r.max_attempts || 3),
      nextRetryAt: r.next_retry_at instanceof Date ? r.next_retry_at.toISOString() : (r.next_retry_at || null),
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
      sentAt: r.sent_at instanceof Date ? r.sent_at.toISOString() : (r.sent_at || null)
    };
  }

  public async listRecentDispatches(limit = 30): Promise<AdminDispatchRecord[]> {
    const safeLimit = Math.max(1, Math.min(100, limit));
    if (this.pool) {
      try {
        const r = await this.pool.query(
          'SELECT * FROM admin_notification_dispatches ORDER BY created_at DESC LIMIT $1',
          [safeLimit]
        );
        return r.rows.map((row) => this.mapDispatchRow(row));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return this.store.dispatches.slice(0, safeLimit);
  }

  public async getNewAlertsSince(sinceIso?: string): Promise<AdminDispatchRecord[]> {
    const cutoff = sinceIso ? new Date(sinceIso).getTime() : Date.now() - 5 * 60 * 1000;
    const validCutoff = Number.isNaN(cutoff) ? Date.now() - 5 * 60 * 1000 : cutoff;
    const recent = await this.listRecentDispatches(20);
    return recent.filter((d) => {
      if (d.eventType === 'status_update') return false;
      const created = new Date(d.createdAt).getTime();
      return !Number.isNaN(created) && created > validCutoff;
    });
  }

  private async findByDedupeKey(dedupeKey: string): Promise<AdminDispatchRecord | null> {
    if (this.pool) {
      try {
        const r = await this.pool.query(
          'SELECT * FROM admin_notification_dispatches WHERE dedupe_key = $1 LIMIT 1',
          [dedupeKey]
        );
        if (r.rows.length > 0) return this.mapDispatchRow(r.rows[0]);
        return null;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return this.store.dispatches.find((d) => d.dedupeKey === dedupeKey) || null;
  }

  private async saveDispatchRecord(rec: AdminDispatchRecord): Promise<boolean> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          `INSERT INTO admin_notification_dispatches (
            id, dedupe_key, event_type, reference_number, service_title, category_name,
            applicant_name, applicant_phone, applicant_email, summary_message, admin_url,
            email_status, email_provider, email_recipient, email_error,
            push_status, push_delivered_count, push_failed_count, push_error,
            fcm_status, ntfy_status, attempts, max_attempts, next_retry_at, created_at, sent_at
          ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,
            $12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26
          )
          ON CONFLICT (dedupe_key) DO NOTHING`,
          [
            rec.id, rec.dedupeKey, rec.eventType, rec.referenceNumber, rec.serviceTitle, rec.categoryName,
            rec.applicantName, rec.applicantPhone, rec.applicantEmail, rec.summaryMessage, rec.adminUrl,
            rec.emailStatus, rec.emailProvider, rec.emailRecipient, rec.emailError,
            rec.pushStatus, rec.pushDeliveredCount, rec.pushFailedCount, rec.pushError,
            rec.fcmStatus, rec.ntfyStatus, rec.attempts, rec.maxAttempts, rec.nextRetryAt, rec.createdAt, rec.sentAt
          ]
        );
        return (res.rowCount || 0) > 0;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    if (this.store.dispatches.some((d) => d.dedupeKey === rec.dedupeKey)) {
      return false;
    }
    this.store.dispatches.unshift(rec);
    this.saveLocalStore();
    return true;
  }

  private async updateDispatchRecord(rec: AdminDispatchRecord): Promise<void> {
    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE admin_notification_dispatches SET
            email_status = $2, email_provider = $3, email_recipient = $4, email_error = $5,
            push_status = $6, push_delivered_count = $7, push_failed_count = $8, push_error = $9,
            fcm_status = $10, ntfy_status = $11, attempts = $12, next_retry_at = $13, sent_at = $14
          WHERE id = $1`,
          [
            rec.id, rec.emailStatus, rec.emailProvider, rec.emailRecipient, rec.emailError,
            rec.pushStatus, rec.pushDeliveredCount, rec.pushFailedCount, rec.pushError,
            rec.fcmStatus, rec.ntfyStatus, rec.attempts, rec.nextRetryAt, rec.sentAt
          ]
        );
        return;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    const idx = this.store.dispatches.findIndex((d) => d.id === rec.id);
    if (idx !== -1) {
      this.store.dispatches[idx] = rec;
    } else {
      this.store.dispatches.unshift(rec);
    }
    this.saveLocalStore();
  }

  /**
   * Primary entrypoint triggered after ANY successful submission.
   * Deduplicated by dedupeKey; never throws; retries failed channels automatically.
   */
  public async dispatchAdminAlert(
    payload: AdminNotificationPayload
  ): Promise<{ record: AdminDispatchRecord; deduplicated: boolean }> {
    const dedupeKey = payload.dedupeKey.trim();

    if (!payload.forceResend) {
      const existing = await this.findByDedupeKey(dedupeKey);
      if (existing) {
        console.log(`[ADMIN_NOTIFY] Duplicate suppressed for dedupeKey=${dedupeKey}`);
        return { record: existing, deduplicated: true };
      }
    }

    const baseUrl = getAppBaseUrl();
    const adminTab = payload.adminTab || (
      payload.eventType === 'enquiry'
        ? 'enquiries'
        : payload.eventType === 'contact'
        ? 'contacts'
        : payload.eventType === 'test'
        ? 'automation'
        : 'affidavits'
    );
    const adminUrl = `${baseUrl}/?view=admin&tab=${encodeURIComponent(adminTab)}${
      payload.referenceNumber ? `&ref=${encodeURIComponent(payload.referenceNumber)}` : ''
    }`;

    const recipientList = normalizeRecipientEmailList([
      ...(payload.recipientEmailsOverride || []),
      payload.recipientEmailOverride || '',
      !payload.recipientEmailOverride && (!payload.recipientEmailsOverride || payload.recipientEmailsOverride.length === 0)
        ? process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || 'idrismohamed2521@gmail.com'
        : ''
    ]);
    const recipient = recipientList.join(', ') || 'idrismohamed2521@gmail.com';

    const shouldSendEmail = payload.enableEmail !== false && payload.eventType !== 'status_update';
    const shouldSendAlarm = payload.eventType !== 'status_update';

    const rec: AdminDispatchRecord = {
      id: `and-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      dedupeKey: payload.forceResend ? `${dedupeKey}-${Date.now()}` : dedupeKey,
      eventType: payload.eventType,
      referenceNumber: payload.referenceNumber || 'N/A',
      serviceTitle: payload.serviceTitle || 'Website Submission',
      categoryName: payload.categoryName || '',
      applicantName: payload.applicantName || 'Applicant',
      applicantPhone: payload.applicantPhone || '',
      applicantEmail: payload.applicantEmail || '',
      summaryMessage: payload.summaryMessage || '',
      adminUrl,
      emailStatus: shouldSendEmail ? 'pending' : 'skipped',
      emailProvider: null,
      emailRecipient: recipient,
      emailError: null,
      pushStatus: shouldSendAlarm ? 'pending' : 'skipped',
      pushDeliveredCount: 0,
      pushFailedCount: 0,
      pushError: null,
      fcmStatus: 'skipped',
      ntfyStatus: 'skipped',
      attempts: 0,
      maxAttempts: 3,
      nextRetryAt: null,
      createdAt: payload.submittedAt || new Date().toISOString(),
      sentAt: null
    };

    const inserted = await this.saveDispatchRecord(rec);
    if (!inserted) {
      const existing = await this.findByDedupeKey(rec.dedupeKey);
      return { record: existing || rec, deduplicated: true };
    }

    await this.executeDispatchAttempt(rec, payload.ntfyTopicOverride);
    return { record: rec, deduplicated: false };
  }

  private async executeDispatchAttempt(rec: AdminDispatchRecord, ntfyTopicOverride?: string): Promise<void> {
    rec.attempts += 1;

    // 1. EMAIL CHANNEL (only if pending/failed)
    if (rec.emailStatus === 'pending' || rec.emailStatus === 'failed') {
      const emailResult = await this.sendAdminEmail(rec);
      rec.emailStatus = emailResult.status;
      rec.emailProvider = emailResult.provider;
      rec.emailError = emailResult.error || null;
    }

    // 2. ANDROID HIGH-PRIORITY ALARM CHANNELS (Web Push + FCM + ntfy)
    if (rec.pushStatus === 'pending' || rec.pushStatus === 'failed') {
      const alertTitle =
        rec.eventType === 'test'
          ? 'TEST ALARM — ALERT SYSTEM ACTIVE!'
          : rec.eventType === 'new_application'
          ? 'NEW APPLICATION RECEIVED!'
          : rec.eventType === 'enquiry'
          ? 'NEW CONSULTANCY ENQUIRY!'
          : 'NEW CONTACT MESSAGE!';

      const alertBody =
        rec.eventType === 'test'
          ? `Test alert for ${rec.serviceTitle}. Your phone alarm and notifications are working.`
          : `${rec.applicantName} just submitted "${rec.serviceTitle}" (${rec.referenceNumber}). Tap to open now.`;

      const pushPayload = {
        title: alertTitle,
        body: alertBody,
        url: rec.adminUrl,
        referenceNumber: rec.referenceNumber,
        dispatchId: rec.id,
        tag: `menmex-${rec.dedupeKey}`,
        urgent: true
      };

      const subs = await this.listSubscriptions(true);
      const webSubs = subs.filter((s) => s.channel === 'web_push');
      const fcmSubs = subs.filter((s) => s.channel === 'fcm' && s.fcmToken);

      let delivered = 0;
      let failed = 0;
      const errors: string[] = [];

      // 2A. Web Push (VAPID)
      for (const sub of webSubs) {
        if (!sub.p256dh || !sub.auth) continue;
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth }
            },
            JSON.stringify(pushPayload),
            {
              urgency: 'high',
              TTL: 86400
            }
          );
          delivered += 1;
        } catch (err: any) {
          failed += 1;
          const code = Number(err?.statusCode || 0);
          if (code === 404 || code === 410) {
            await this.deactivateSubscription(sub.id);
          } else {
            errors.push(`WebPush(${code || 'err'}): ${err?.message || 'failed'}`);
          }
        }
      }

      // 2B. Firebase Cloud Messaging (FCM HTTP v1)
      const fcmSa = getFcmServiceAccount();
      if (fcmSa && fcmSubs.length > 0) {
        let fcmOk = 0;
        let fcmFail = 0;
        for (const sub of fcmSubs) {
          try {
            await this.sendFcmV1Message(fcmSa, sub.fcmToken!, alertTitle, alertBody, rec);
            delivered += 1;
            fcmOk += 1;
          } catch (err: any) {
            failed += 1;
            fcmFail += 1;
            const msg = String(err?.message || 'FCM error');
            errors.push(`FCM: ${msg}`);
            if (/UNREGISTERED|NOT_FOUND/i.test(msg)) {
              await this.deactivateSubscription(sub.id);
            }
          }
        }
        rec.fcmStatus = fcmOk > 0 ? 'sent' : fcmFail > 0 ? 'failed' : 'skipped';
      } else {
        rec.fcmStatus = 'skipped';
      }

      // 2C. ntfy.sh Urgent Alarm (Priority 5 continuous ring on Android ntfy app)
      const ntfyTopic = this.getConfiguredNtfyTopic(ntfyTopicOverride);
      if (ntfyTopic) {
        try {
          const ntfyServer = (process.env.NTFY_SERVER_URL?.trim() || 'https://ntfy.sh').replace(/\/+$/, '');
          const ntfyToken = process.env.NTFY_AUTH_TOKEN?.trim() || '';
          const headers: Record<string, string> = {
            Title: alertTitle,
            Priority: 'urgent',
            Tags: 'rotating_light,warning,bell',
            Click: rec.adminUrl
          };
          if (ntfyToken) headers.Authorization = `Bearer ${ntfyToken}`;
          const resp = await fetch(`${ntfyServer}/${encodeURIComponent(ntfyTopic)}`, {
            method: 'POST',
            headers,
            body: `${alertBody}\n\nRef: ${rec.referenceNumber}\nApplicant: ${rec.applicantName}\nPhone: ${rec.applicantPhone || 'N/A'}\nOpen: ${rec.adminUrl}`
          });
          if (!resp.ok) {
            throw new Error(`HTTP ${resp.status}`);
          }
          delivered += 1;
          rec.ntfyStatus = 'sent';
        } catch (err: any) {
          failed += 1;
          rec.ntfyStatus = 'failed';
          errors.push(`ntfy: ${err?.message || 'failed'}`);
        }
      } else {
        rec.ntfyStatus = 'skipped';
      }

      rec.pushDeliveredCount = delivered;
      rec.pushFailedCount = failed;
      rec.pushError = errors.length > 0 ? errors.join(' | ').slice(0, 500) : null;

      if (delivered > 0) {
        rec.pushStatus = 'sent';
      } else if (failed > 0) {
        rec.pushStatus = 'failed';
      } else {
        rec.pushStatus = 'logged';
      }
    }

    const needsRetry =
      rec.attempts < rec.maxAttempts &&
      (rec.emailStatus === 'failed' || rec.pushStatus === 'failed');

    if (needsRetry) {
      const backoffMs = rec.attempts === 1 ? 15_000 : rec.attempts === 2 ? 60_000 : 300_000;
      rec.nextRetryAt = new Date(Date.now() + backoffMs).toISOString();
    } else {
      rec.nextRetryAt = null;
      if (rec.emailStatus === 'sent' || rec.pushStatus === 'sent') {
        rec.sentAt = new Date().toISOString();
      }
    }

    await this.updateDispatchRecord(rec);
  }

  private async sendAdminEmail(rec: AdminDispatchRecord): Promise<{
    status: 'sent' | 'logged' | 'failed';
    provider: string;
    error?: string;
  }> {
    const info = getEmailProviderInfo();
    const recipients = normalizeRecipientEmailList([rec.emailRecipient || '']);
    if (recipients.length === 0) {
      return { status: 'failed', provider: info.provider, error: 'Invalid admin notification email address.' };
    }

    const submittedLabel = formatNigeriaTime(rec.createdAt);
    const subjectPrefix =
      rec.eventType === 'test'
        ? '[TEST ALERT]'
        : rec.eventType === 'new_application'
        ? 'NEW APPLICATION RECEIVED!'
        : rec.eventType === 'enquiry'
        ? 'NEW CONSULTANCY ENQUIRY!'
        : 'NEW CONTACT MESSAGE!';
    const subject = `${subjectPrefix} ${rec.serviceTitle} (${rec.referenceNumber}) — ${rec.applicantName}`;

    const html = `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 640px; margin: 0 auto; background: #eff6ff; padding: 20px;">
        <div style="background: #ffffff; border: 2px solid #2563eb; border-radius: 14px; overflow: hidden;">
          <div style="background: #1e3a8a; color: #ffffff; padding: 20px 24px;">
            <div style="font-size: 11px; letter-spacing: 1px; color: #93c5fd; font-weight: bold;">MENMEX DIGITAL SOLUTION TEAM — INSTANT ADMIN ALERT</div>
            <h2 style="margin: 6px 0 0 0; font-size: 20px; color: #ffffff;">${escapeHtml(subjectPrefix)}</h2>
          </div>
          <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">A new submission has been saved successfully in your website database and requires your attention.</p>
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px;">
              <tr><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 600; width: 38%;">Reference Number</td><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-family: monospace; font-weight: 700; color: #1d4ed8;">${escapeHtml(rec.referenceNumber)}</td></tr>
              <tr><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 600;">Application / Service</td><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 700;">${escapeHtml(rec.serviceTitle)}</td></tr>
              ${rec.categoryName ? `<tr><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 600;">Category</td><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0;">${escapeHtml(rec.categoryName)}</td></tr>` : ''}
              <tr><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 600;">Applicant Name</td><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 700;">${escapeHtml(rec.applicantName)}</td></tr>
              <tr><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 600;">Phone / WhatsApp</td><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0;">${escapeHtml(rec.applicantPhone || 'Not provided')}</td></tr>
              <tr><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 600;">Applicant Email</td><td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0;">${escapeHtml(rec.applicantEmail || 'Not provided')}</td></tr>
              <tr><td style="padding: 10px 12px; color: #475569; font-weight: 600;">Submitted At</td><td style="padding: 10px 12px;">${escapeHtml(submittedLabel)}</td></tr>
            </table>
            ${
              rec.summaryMessage
                ? `<div style="background: #eff6ff; border-left: 4px solid #2563eb; padding: 12px 14px; margin: 16px 0; font-size: 13px;"><strong>Details:</strong><br/>${escapeHtml(rec.summaryMessage).replace(/\n/g, '<br/>')}</div>`
                : ''
            }
            <p style="margin: 22px 0;">
              <a href="${escapeHtml(rec.adminUrl)}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: bold; padding: 13px 22px; border-radius: 10px;">Open Application in Admin Dashboard</a>
            </p>
            <p style="font-size: 11px; color: #64748b; margin-bottom: 0;">Sent automatically by MenMex Digital Solution Team Notification Engine.</p>
          </div>
        </div>
      </div>
    `;

    const text = [
      `MENMEX DIGITAL SOLUTION TEAM — ${subjectPrefix}`,
      `Reference: ${rec.referenceNumber}`,
      `Application / Service: ${rec.serviceTitle}`,
      rec.categoryName ? `Category: ${rec.categoryName}` : '',
      `Applicant: ${rec.applicantName}`,
      `Phone: ${rec.applicantPhone || 'Not provided'}`,
      `Email: ${rec.applicantEmail || 'Not provided'}`,
      `Submitted: ${submittedLabel}`,
      '',
      rec.summaryMessage ? `Details: ${rec.summaryMessage}` : '',
      '',
      `View in Admin Dashboard: ${rec.adminUrl}`
    ]
      .filter(Boolean)
      .join('\n');

    if (info.provider === 'resend') {
      let sentCount = 0;
      const errs: string[] = [];
      for (const recipient of recipients) {
        try {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              from: info.fromAddress,
              to: [recipient],
              subject,
              html,
              text
            })
          });
          if (!res.ok) {
            const errBody = await res.text().catch(() => '');
            throw new Error(`Resend HTTP ${res.status}: ${errBody.slice(0, 160)}`);
          }
          sentCount += 1;
        } catch (err: any) {
          console.error('[ADMIN_NOTIFY_RESEND_ERROR]', recipient, err?.message || err);
          errs.push(`${recipient}: ${String(err?.message || 'Resend error').slice(0, 120)}`);
        }
      }
      if (sentCount > 0 && errs.length === 0) {
        return { status: 'sent', provider: 'resend' };
      }
      if (sentCount > 0 && errs.length > 0) {
        return { status: 'sent', provider: 'resend', error: `Partial failure: ${errs.join(' | ')}`.slice(0, 300) };
      }
      return { status: 'failed', provider: 'resend', error: errs.join(' | ').slice(0, 300) || 'Resend delivery error' };
    }

    if (info.provider === 'smtp') {
      const smtpPort = Number(process.env.SMTP_PORT || 587);
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST!.trim(),
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: process.env.SMTP_USER!.trim(),
          pass: process.env.SMTP_PASS!.trim()
        }
      });
      let sentCount = 0;
      const errs: string[] = [];
      for (const recipient of recipients) {
        try {
          await transporter.sendMail({
            from: info.fromAddress,
            to: recipient,
            subject,
            text,
            html
          });
          sentCount += 1;
        } catch (err: any) {
          console.error('[ADMIN_NOTIFY_SMTP_ERROR]', recipient, err?.message || err);
          errs.push(`${recipient}: ${String(err?.message || 'SMTP error').slice(0, 120)}`);
        }
      }
      if (sentCount > 0 && errs.length === 0) {
        return { status: 'sent', provider: 'smtp' };
      }
      if (sentCount > 0 && errs.length > 0) {
        return { status: 'sent', provider: 'smtp', error: `Partial failure: ${errs.join(' | ')}`.slice(0, 300) };
      }
      return { status: 'failed', provider: 'smtp', error: errs.join(' | ').slice(0, 300) || 'SMTP delivery error' };
    }

    console.log(
      `[ADMIN_NOTIFY_EMAIL_LOG] To: ${recipients.join(', ')} | Subject: ${subject} (Configure RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS to send live email)`
    );
    return {
      status: 'logged',
      provider: 'none',
      error: 'Email logged only. Set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS on Render for live inbox delivery.'
    };
  }

  private async getFcmAccessToken(sa: {
    projectId: string;
    clientEmail: string;
    privateKey: string;
  }): Promise<string> {
    if (this.cachedFcmAccessToken && Date.now() < this.cachedFcmAccessToken.expiresAt - 60_000) {
      return this.cachedFcmAccessToken.token;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = base64UrlEncode(
      JSON.stringify({
        iss: sa.clientEmail,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        iat: nowSec,
        exp: nowSec + 3600
      })
    );
    const signingInput = `${header}.${claims}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    const signature = base64UrlEncode(signer.sign(sa.privateKey));
    const jwt = `${signingInput}.${signature}`;

    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(jwt)}`
    });
    const json: any = await resp.json();
    if (!resp.ok || !json.access_token) {
      throw new Error(`FCM OAuth error (${resp.status}): ${JSON.stringify(json).slice(0, 200)}`);
    }
    this.cachedFcmAccessToken = {
      token: json.access_token,
      expiresAt: Date.now() + Number(json.expires_in || 3600) * 1000
    };
    return json.access_token;
  }

  private async sendFcmV1Message(
    sa: { projectId: string; clientEmail: string; privateKey: string },
    token: string,
    title: string,
    body: string,
    rec: AdminDispatchRecord
  ): Promise<void> {
    const accessToken = await this.getFcmAccessToken(sa);
    const url = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.projectId)}/messages:send`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: {
          token,
          notification: { title, body },
          data: {
            url: rec.adminUrl,
            referenceNumber: rec.referenceNumber,
            eventType: rec.eventType,
            dispatchId: rec.id
          },
          android: {
            priority: 'HIGH',
            ttl: '86400s',
            notification: {
              channel_id: 'menmex_new_app_alarm',
              notification_priority: 'PRIORITY_MAX',
              sound: 'alarm',
              default_vibrate_timings: false,
              vibrate_timings: ['0.8s', '0.25s', '0.8s', '0.25s', '0.8s', '0.25s', '1.2s'],
              visibility: 'PUBLIC'
            }
          },
          webpush: {
            headers: { Urgency: 'high', TTL: '86400' },
            notification: {
              title,
              body,
              icon: '/pwa-192x192.png',
              requireInteraction: true
            }
          }
        }
      })
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`FCM HTTP ${resp.status}: ${errText.slice(0, 200)}`);
    }
  }

  private startRetryScheduler(): void {
    if (this.retryTimer) return;
    this.retryTimer = setInterval(() => {
      void this.processDueRetries();
    }, 30_000);
    if (typeof this.retryTimer.unref === 'function') {
      this.retryTimer.unref();
    }
  }

  public async processDueRetries(): Promise<void> {
    if (this.isProcessingRetries) return;
    this.isProcessingRetries = true;
    try {
      const nowIso = new Date().toISOString();
      let due: AdminDispatchRecord[] = [];
      if (this.pool) {
        try {
          const r = await this.pool.query(
            `SELECT * FROM admin_notification_dispatches
             WHERE attempts < max_attempts
               AND next_retry_at IS NOT NULL
               AND next_retry_at <= NOW()
               AND (email_status = 'failed' OR push_status = 'failed')
             ORDER BY next_retry_at ASC
             LIMIT 10`
          );
          due = r.rows.map((row) => this.mapDispatchRow(row));
        } catch (err) {
          this.handlePgFailure(err);
        }
      } else {
        due = this.store.dispatches
          .filter(
            (d) =>
              d.attempts < d.maxAttempts &&
              d.nextRetryAt &&
              d.nextRetryAt <= nowIso &&
              (d.emailStatus === 'failed' || d.pushStatus === 'failed')
          )
          .slice(0, 10);
      }

      for (const rec of due) {
        await this.executeDispatchAttempt(rec);
      }
    } catch (err) {
      console.warn('[ADMIN_NOTIFY] Retry cycle warning:', err);
    } finally {
      this.isProcessingRetries = false;
    }
  }
}
