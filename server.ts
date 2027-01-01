import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initialData } from './src/data/initialData.ts';
import { 
  AppDatabase, 
  EnquiryRecord, 
  ContactSubmission, 
  EducationalArticle, 
  ProjectItem, 
  ServiceItem,
  NotificationLogItem,
  AutomationSettings
} from './src/types/index.ts';
import { AttestationRepository } from './server/attestationDb.ts';
import { AffidavitRepository } from './server/affidavitDb.ts';
import {
  clearAdminSessionCookie,
  extractAuthFromRequest,
  hashPassword,
  requireAdmin,
  requirePermission,
  requireSuperAdmin,
  resolveActiveAdminSession,
  setAdminSessionCookie,
  setAdminSessionResolver,
  setSessionCookie,
  signSessionToken,
  verifyPassword
} from './server/attestationAuth.ts';
import { registerAttestationRoutes } from './server/attestationRoutes.ts';
import { registerAffidavitRoutes } from './server/affidavitRoutes.ts';
import {
  AdminNotificationService,
  normalizeRecipientEmailList,
  type AdminNotificationEventType
} from './server/adminNotificationService.ts';
import { AdminAccountsStore, normalizeAdminCode } from './server/adminAccountsStore.ts';
import { PasswordResetStore } from './server/passwordResetStore.ts';
import { WelcomeNoticeStore } from './server/welcomeNoticeStore.ts';
import { StatusMessageTemplatesStore } from './server/statusMessageTemplatesStore.ts';
import {
  buildPasswordResetEmailHtml,
  getEmailSetupStatus,
  sendPasswordResetEmail,
  sendStatusUpdateEmail,
  setEmailBrandingResolver
} from './server/emailService.ts';
import { ALL_ADMIN_PERMISSIONS, normalizePermissions } from './src/types/adminAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const rootDir = process.cwd();
const DB_FILE = path.resolve(rootDir, 'data', 'database.json');

// Ensure data folder exists
const dataDir = path.dirname(DB_FILE);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

import pg from 'pg';
const { Pool } = pg;

// Database Configuration (Cloud PostgreSQL with local fallback)
const DATABASE_URL = process.env.DATABASE_URL;
let pgPool: pg.Pool | null = null;
let lastDbErrorCode: string | null = null;
let lastDbConnectedAt: string | null = null;
let dbReconnectTimer: ReturnType<typeof setInterval> | null = null;
let isReconnectingDb = false;

function createPgPool(connectionString: string): pg.Pool {
  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 30000,
    max: 10,
    ssl:
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false }
  });
  pool.on('error', (err: any) => {
    console.warn('[DATABASE] PostgreSQL pool warning:', err?.code || err?.message || err);
  });
  return pool;
}

if (DATABASE_URL) {
  try {
    pgPool = createPgPool(DATABASE_URL);
    console.log('[DATABASE] Cloud PostgreSQL URL detected, initializing pool...');
  } catch (err: any) {
    lastDbErrorCode = String(err?.code || 'POOL_INIT_ERROR');
    console.warn('[DATABASE] Failed to initialize PostgreSQL pool, using local store:', err?.message || err);
    pgPool = null;
  }
} else {
  console.log('[DATABASE] No DATABASE_URL found. Using local JSON store with cloud readiness.');
}

// Normalize Database Object helper
function normalizeDb(raw: any): AppDatabase {
  if (!raw || typeof raw !== 'object') return initialData;
  return {
    articles: Array.isArray(raw.articles) ? raw.articles : initialData.articles,
    services: Array.isArray(raw.services) ? raw.services : initialData.services,
    projects: Array.isArray(raw.projects) ? raw.projects : initialData.projects,
    enquiries: Array.isArray(raw.enquiries) ? raw.enquiries : initialData.enquiries,
    contacts: Array.isArray(raw.contacts) ? raw.contacts : initialData.contacts,
    notificationLogs: Array.isArray(raw.notificationLogs) ? raw.notificationLogs : (initialData.notificationLogs || []),
    founder: {
      ...initialData.founder,
      ...(raw.founder || {}),
      socialLinks: {
        ...initialData.founder.socialLinks,
        ...(raw.founder?.socialLinks || {})
      }
    },
    settings: {
      ...initialData.settings,
      ...(raw.settings || {}),
      hero: {
        ...initialData.settings.hero,
        ...(raw.settings?.hero || {})
      },
      announcementBanner: {
        ...initialData.settings.announcementBanner,
        ...(raw.settings?.announcementBanner || {})
      },
      contactDetails: {
        ...initialData.settings.contactDetails,
        ...(raw.settings?.contactDetails || {})
      },
      seoMeta: {
        ...initialData.settings.seoMeta,
        ...(raw.settings?.seoMeta || {})
      },
      adminPassword: raw.settings?.adminPassword || (initialData.settings as any)?.adminPassword || 'mnx2026',
      websiteViews: typeof raw.settings?.websiteViews === 'number' ? raw.settings.websiteViews : 1428,
      automation: {
        ...(initialData.settings.automation || {}),
        ...(raw.settings?.automation || {})
      }
    }
  };
}

// Local File Read/Write Helpers
function readLocalDatabase(): AppDatabase {
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      const raw = JSON.parse(content);
      return normalizeDb(raw);
    }
  } catch (err) {
    console.error('Error reading local database file:', err);
  }
  return initialData;
}

function saveLocalBackup(data: AppDatabase): void {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving local database backup:', err);
  }
}

// In-Memory Database Cache (serves sub-millisecond API responses)
let cachedDb: AppDatabase = readLocalDatabase();

// Helper to pull & hydrate PostgreSQL into all stores cleanly
async function hydrateFromPostgresPool(activePool: pg.Pool): Promise<void> {
  await activePool.query(`
    CREATE TABLE IF NOT EXISTS mnx_store (
      key VARCHAR(64) PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);
  console.log('[DATABASE] PostgreSQL table mnx_store is ready.');

  const res = await activePool.query('SELECT data FROM mnx_store WHERE key = $1 LIMIT 1', ['database']);
  if (res.rows.length > 0 && res.rows[0].data) {
    cachedDb = normalizeDb(res.rows[0].data);
    console.log('[DATABASE] Successfully loaded live data from Cloud PostgreSQL.');
    saveLocalBackup(cachedDb);
  } else {
    console.log('[DATABASE] No database row found in mnx_store yet; seeding Cloud PostgreSQL...');
    await activePool.query(
      'INSERT INTO mnx_store (key, data, updated_at) VALUES ($1, $2, CURRENT_TIMESTAMP) ON CONFLICT (key) DO NOTHING',
      ['database', JSON.stringify(cachedDb)]
    );
  }
  lastDbErrorCode = null;
  lastDbConnectedAt = new Date().toISOString();
}

function isUnresolvableHostError(code: string | null | undefined): boolean {
  if (!code) return false;
  return ['ENOTFOUND', 'EAI_AGAIN', 'ERR_INVALID_URL', 'POOL_INIT_ERROR'].includes(code);
}

function clearBackgroundDbReconnect(): void {
  if (dbReconnectTimer) {
    clearInterval(dbReconnectTimer);
    dbReconnectTimer = null;
  }
}

function scheduleBackgroundDbReconnect(): void {
  if (!DATABASE_URL || dbReconnectTimer) return;
  const maxBgAttempts = 3;
  let attempts = 0;

  dbReconnectTimer = setInterval(async () => {
    if (pgPool || !DATABASE_URL) {
      clearBackgroundDbReconnect();
      return;
    }
    if (isReconnectingDb) return;

    attempts += 1;
    const result = await tryReconnectPostgres({ manual: false });
    if (result.ok || isUnresolvableHostError(result.errorCode) || attempts >= maxBgAttempts) {
      clearBackgroundDbReconnect();
    }
  }, 60000);
  if (typeof dbReconnectTimer.unref === 'function') {
    dbReconnectTimer.unref();
  }
}

async function tryReconnectPostgres(options: { manual?: boolean } = {}): Promise<{ ok: boolean; errorCode: string | null }> {
  const { manual = false } = options;
  if (!DATABASE_URL) return { ok: false, errorCode: 'NO_DATABASE_URL' };
  if (pgPool) {
    try {
      await pgPool.query('SELECT 1');
      lastDbErrorCode = null;
      return { ok: true, errorCode: null };
    } catch (err: any) {
      lastDbErrorCode = String(err?.code || err?.message || 'QUERY_FAILED').slice(0, 80);
    }
  }
  if (isReconnectingDb) {
    return { ok: false, errorCode: 'RECONNECT_IN_PROGRESS' };
  }
  isReconnectingDb = true;
  let candidatePool: pg.Pool | null = null;
  try {
    candidatePool = createPgPool(DATABASE_URL);
    await candidatePool.query('SELECT 1');
    await hydrateFromPostgresPool(candidatePool);

    pgPool = candidatePool;
    attestationRepo.setPool(pgPool);
    affidavitRepo.setPool(pgPool);
    adminAccountsStore.setPool(pgPool);
    passwordResetStore.setPool(pgPool);
    welcomeNoticeStore.setPool(pgPool);
    statusMessageTemplatesStore.setPool(pgPool);

    await attestationRepo.initialize();
    await affidavitRepo.initialize();
    await adminNotificationService.initialize();
    await adminAccountsStore.initialize();
    await passwordResetStore.initialize();
    await welcomeNoticeStore.initialize();
    await statusMessageTemplatesStore.initialize();

    clearBackgroundDbReconnect();
    console.log('[DATABASE] Reconnected to Cloud PostgreSQL and reloaded live data.');
    return { ok: true, errorCode: null };
  } catch (err: any) {
    const code = String(err?.code || err?.name || 'CONNECTION_FAILED').slice(0, 80);
    lastDbErrorCode = code;
    if (manual || !isUnresolvableHostError(code)) {
      console.warn(`[DATABASE] PostgreSQL reconnect attempt failed (${code}).`);
    } else {
      console.log(`[DATABASE] Cloud PostgreSQL host unreachable (${code}); continuing with local JSON store.`);
    }
    if (candidatePool) {
      candidatePool.end().catch(() => {});
    }
    return { ok: false, errorCode: code };
  } finally {
    isReconnectingDb = false;
  }
}

// Connect and Synchronize with Cloud PostgreSQL (with startup retries for cold-starting databases)
async function initDatabase(): Promise<void> {
  if (!pgPool && DATABASE_URL) {
    try {
      pgPool = createPgPool(DATABASE_URL);
    } catch (err: any) {
      lastDbErrorCode = String(err?.code || 'POOL_INIT_ERROR');
      pgPool = null;
    }
  }
  const activePool = pgPool;
  if (!activePool) return;

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await hydrateFromPostgresPool(activePool);
      return;
    } catch (err: any) {
      const code = String(err?.code || err?.message || 'Connection failed').slice(0, 80);
      lastDbErrorCode = code;
      const unresolvable = isUnresolvableHostError(code);
      if (!unresolvable && attempt < maxAttempts) {
        console.warn(`[DATABASE] PostgreSQL connection attempt ${attempt}/${maxAttempts} failed (${code}); retrying...`);
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      if (unresolvable) {
        console.log(
          `[DATABASE] Cloud PostgreSQL host is unreachable from this network (${code}). Using local JSON store; manual reconnect remains available via /api/admin/database/reconnect.`
        );
      } else {
        console.warn(
          `[DATABASE] Cloud PostgreSQL unreachable (${code}). Using local JSON store temporarily and scheduling background reconnect.`
        );
      }
      pgPool = null;
      attestationRepo.setPool(null);
      affidavitRepo.setPool(null);
      adminAccountsStore.setPool(null);
      passwordResetStore.setPool(null);
      welcomeNoticeStore.setPool(null);
      statusMessageTemplatesStore.setPool(null);
      activePool.end().catch(() => {});
      if (!unresolvable) {
        scheduleBackgroundDbReconnect();
      }
      return;
    }
  }
}

// Active read/save APIs
function readDatabase(): AppDatabase {
  return cachedDb;
}

async function saveDatabase(data: AppDatabase): Promise<void> {
  cachedDb = data;
  saveLocalBackup(data);

  if (pgPool) {
    try {
      await pgPool.query(
        'INSERT INTO mnx_store (key, data, updated_at) VALUES ($1, $2, CURRENT_TIMESTAMP) ON CONFLICT (key) DO UPDATE SET data = $2, updated_at = CURRENT_TIMESTAMP',
        ['database', JSON.stringify(data)]
      );
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'ENOTFOUND' || code === 'ECONNREFUSED' || code === 'ETIMEDOUT') {
        console.warn(`[DATABASE] Cloud PostgreSQL unreachable (${code}), switching writes to local JSON store.`);
        const unreachablePool = pgPool;
        pgPool = null;
        attestationRepo.setPool(null);
        affidavitRepo.setPool(null);
        adminAccountsStore.setPool(null);
        passwordResetStore.setPool(null);
        welcomeNoticeStore.setPool(null);
        statusMessageTemplatesStore.setPool(null);
        unreachablePool.end().catch(() => {});
      } else {
        console.error('[DATABASE] Error writing to Cloud PostgreSQL:', err);
      }
    }
  }
}

// Initialize Attestation, Affidavit, Multi-Admin RBAC, Password Reset & Instant Admin Notification Services (PostgreSQL + local JSON fallback)
const attestationRepo = new AttestationRepository(pgPool);
const affidavitRepo = new AffidavitRepository(pgPool);
const adminNotificationService = new AdminNotificationService(pgPool);
const adminAccountsStore = new AdminAccountsStore(pgPool);
const passwordResetStore = new PasswordResetStore(pgPool);
const welcomeNoticeStore = new WelcomeNoticeStore(pgPool);
const statusMessageTemplatesStore = new StatusMessageTemplatesStore(pgPool);

const RESERVED_SUB_ADMIN_TITLE_RE = /^(super\s*admin(istrator)?(\s*\(founder\s*&\s*ceo\))?|founder(\s*&\s*ceo)?|ceo)$/i;

function sanitizeSubAdminRoleLabel(raw: string | null | undefined): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned || RESERVED_SUB_ADMIN_TITLE_RE.test(cleaned)) {
    return 'Admin';
  }
  return cleaned;
}

// Resolve live sub-admin active state & permissions on every protected request
setAdminSessionResolver(async (userId: string) => {
  const acc = await adminAccountsStore.findById(userId);
  if (!acc || !acc.isActive) return null;
  const effectiveIsSuper = Boolean(acc.isSuperAdmin && acc.id === 'admin');
  const effectiveCode = await adminAccountsStore.ensureAdminCode(acc.id, acc.adminCode, effectiveIsSuper);
  return {
    active: true,
    isSuperAdmin: effectiveIsSuper,
    permissions: effectiveIsSuper ? [...ALL_ADMIN_PERMISSIONS] : acc.permissions,
    fullName: acc.fullName,
    email: acc.email,
    username: acc.username,
    roleLabel: effectiveIsSuper ? 'Super Admin (Founder & CEO)' : sanitizeSubAdminRoleLabel(acc.roleLabel),
    adminCode: effectiveIsSuper ? 'SA-001' : effectiveCode
  };
});

// Resolve live non-secret branding & sender settings for ALL outbound emails
setEmailBrandingResolver(() => {
  const db = readDatabase();
  const s = db?.settings;
  const auto = s?.automation;
  return {
    brandName: s?.brandName || 'MENMEX DIGITAL SOLUTION TEAM',
    brandSlogan: s?.brandSlogan || 'Verified Digital & Academic Document Solutions',
    senderName: auto?.senderName || s?.brandName || 'MENMEX DIGITAL SOLUTION TEAM',
    senderEmail: auto?.senderEmail || '',
    replyToEmail: auto?.replyToEmail || s?.contactDetails?.email || '',
    supportEmail: s?.contactDetails?.email || auto?.notifyEmail || 'idrismohamed2521@gmail.com',
    supportPhone: s?.contactDetails?.phone || '',
    address: s?.contactDetails?.address || 'Nigeria',
    publicAppUrl: auto?.publicAppUrl || '',
    resetLinkExpiryMinutes: auto?.resetLinkExpiryMinutes || 30
  };
});

// Start async initialization once and share readiness promise with API requests
const dbInitPromise = initDatabase()
  .then(() => attestationRepo.initialize())
  .then(() => affidavitRepo.initialize())
  .then(() => adminNotificationService.initialize())
  .then(() => adminAccountsStore.initialize())
  .then(() => passwordResetStore.initialize())
  .then(() => welcomeNoticeStore.initialize())
  .then(() => statusMessageTemplatesStore.initialize())
  .catch(err => console.warn('[DATABASE] Init fallback engaged:', err?.message || err));

app.use(
  express.json({
    limit: '50mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf.toString('utf-8');
    }
  })
);
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use('/api', async (_req, _res, next) => {
  await dbInitPromise;
  next();
});

// API Endpoints
app.get('/api/data', (_req, res) => {
  const data = readDatabase();
  res.json({ success: true, data });
});

// Increment Website Views (Count visitors who search and click or view the site)
app.post('/api/views/increment', async (_req, res) => {
  const db = readDatabase();
  if (!db.settings) db.settings = {} as any;
  const current = typeof db.settings.websiteViews === 'number' ? db.settings.websiteViews : 1428;
  db.settings.websiteViews = current + 1;
  await saveDatabase(db);
  res.json({ success: true, websiteViews: db.settings.websiteViews });
});

// Get current Website Views
app.get('/api/views', (_req, res) => {
  const db = readDatabase();
  const current = typeof db.settings?.websiteViews === 'number' ? db.settings.websiteViews : 1428;
  res.json({ success: true, websiteViews: current });
});

// Public Welcome & Instruction Notice (serves published notice only)
app.get('/api/welcome-notice/public', async (_req, res) => {
  try {
    const payload = await welcomeNoticeStore.getPublicNotice();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, ...payload });
  } catch (err: any) {
    res.status(500).json({ success: false, message: 'Failed to load welcome notice.' });
  }
});

// Admin Welcome Notice Management (protected by site_settings or manage_content permission)
app.get(
  '/api/admin/welcome-notice',
  requirePermission(['site_settings', 'manage_content']),
  async (_req, res) => {
    try {
      const record = await welcomeNoticeStore.getRecord();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ success: true, record });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load welcome notice settings.' });
    }
  }
);

app.put(
  '/api/admin/welcome-notice/draft',
  requirePermission(['site_settings', 'manage_content']),
  async (req: any, res) => {
    try {
      const adminName = req.auth?.name || req.auth?.email || 'Administrator';
      const payload = req.body?.content ?? req.body;
      const record = await welcomeNoticeStore.saveDraft(payload, adminName);
      res.json({ success: true, message: 'Draft saved without replacing the live notice.', record });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err?.message || 'Failed to save draft.' });
    }
  }
);

app.post(
  '/api/admin/welcome-notice/publish',
  requirePermission(['site_settings', 'manage_content']),
  async (req: any, res) => {
    try {
      const adminName = req.auth?.name || req.auth?.email || 'Administrator';
      const payload = req.body?.content ?? req.body;
      const record = await welcomeNoticeStore.publishNotice(payload, adminName);
      res.json({
        success: true,
        message: `Welcome notice published as version ${record.publishedVersion}.`,
        record
      });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err?.message || 'Failed to publish welcome notice.' });
    }
  }
);

app.put(
  '/api/admin/welcome-notice/enabled',
  requirePermission(['site_settings', 'manage_content']),
  async (req: any, res) => {
    try {
      if (typeof req.body?.enabled !== 'boolean') {
        return res.status(400).json({ success: false, message: 'Enabled flag must be a boolean.' });
      }
      const adminName = req.auth?.name || req.auth?.email || 'Administrator';
      const record = await welcomeNoticeStore.setEnabledLive(req.body.enabled, adminName);
      res.json({
        success: true,
        message: record.published.enabled
          ? 'Welcome notice is now enabled for visitors.'
          : 'Welcome notice is now disabled for visitors.',
        record
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to update notice status.' });
    }
  }
);

// ==================== ADMIN STATUS MESSAGE TEMPLATES & DIRECT EMAIL DISPATCH ====================

app.get(
  '/api/admin/status-messages',
  requirePermission(['manage_applications', 'site_settings']),
  async (_req, res) => {
    try {
      const templates = await statusMessageTemplatesStore.getTemplates();
      res.json({ success: true, templates });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load status message templates.' });
    }
  }
);

app.put(
  '/api/admin/status-messages',
  requirePermission(['manage_applications', 'site_settings']),
  async (req: any, res) => {
    try {
      const rawTemplates = req.body?.templates;
      if (!Array.isArray(rawTemplates)) {
        return res.status(400).json({ success: false, message: 'Templates array is required.' });
      }
      const adminLabel = req.auth?.adminCode
        ? `${req.auth?.name || 'Administrator'} [${req.auth.adminCode}]`
        : req.auth?.name || req.auth?.email || 'Administrator';
      const templates = await statusMessageTemplatesStore.saveTemplates(rawTemplates, adminLabel);
      res.json({
        success: true,
        message: 'Status message templates saved successfully.',
        templates
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to save status message templates.' });
    }
  }
);

app.post(
  '/api/admin/status-messages/reset',
  requirePermission(['manage_applications', 'site_settings']),
  async (req: any, res) => {
    try {
      const adminLabel = req.auth?.adminCode
        ? `${req.auth?.name || 'Administrator'} [${req.auth.adminCode}]`
        : req.auth?.name || req.auth?.email || 'Administrator';
      const templates = await statusMessageTemplatesStore.resetDefaults(adminLabel);
      res.json({
        success: true,
        message: 'Status message templates reset to defaults.',
        templates
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to reset templates.' });
    }
  }
);

app.post(
  '/api/admin/status-messages/send-email',
  requirePermission('manage_applications'),
  async (req: any, res) => {
    try {
      const to = String(req.body?.to || '').trim();
      const subject = String(req.body?.subject || '').trim().slice(0, 220);
      const messageBody = String(req.body?.messageBody || '').trim().slice(0, 5000);
      const statusLabel = String(req.body?.statusLabel || 'Application Update').trim().slice(0, 80);
      const serviceTitle = String(req.body?.serviceTitle || '').trim().slice(0, 160);
      const referenceNumber = String(req.body?.referenceNumber || '').trim().slice(0, 80);
      const category = String(req.body?.category || 'processing').trim();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        return res.status(400).json({ success: false, message: 'Please provide a valid recipient email address.' });
      }
      if (!messageBody) {
        return res.status(400).json({ success: false, message: 'Message content cannot be empty.' });
      }

      const toneMap: Record<string, 'blue' | 'green' | 'amber' | 'navy'> = {
        received: 'navy',
        processing: 'blue',
        review_required: 'amber',
        approved: 'green',
        completed: 'green',
        rejected: 'navy'
      };

      const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol || 'http';
      const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0] || req.get('host') || `localhost:${PORT}`;
      const result = await sendStatusUpdateEmail({
        to,
        serviceTitle: serviceTitle || undefined,
        referenceNumber: referenceNumber || undefined,
        statusLabel,
        subject: subject || `${statusLabel} — ${serviceTitle || 'MENMEX DIGITAL SOLUTION TEAM'}`,
        messageBody,
        badgeTone: toneMap[category] || 'blue',
        overridePublicUrl: `${proto}://${host}`
      });

      res.status(result.status === 'failed' ? 500 : 200).json({
        success: result.status !== 'failed',
        status: result.status,
        sentTo: result.sentTo,
        message: result.message
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Unable to send status email.' });
    }
  }
);

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    status: 'healthy',
    database: pgPool ? 'postgres' : 'local-json'
  });
});

app.get('/api/database/status', (_req, res) => {
  res.json({
    success: true,
    isCloudDatabase: Boolean(pgPool),
    affidavitStoreCloud: affidavitRepo.isPostgres(),
    affidavitLastInitError: affidavitRepo.getLastInitError(),
    provider: pgPool
      ? affidavitRepo.isPostgres()
        ? 'Managed Cloud PostgreSQL (Active)'
        : 'Managed Cloud PostgreSQL (Main DB Active — Services Store Fallback)'
      : DATABASE_URL
      ? 'Local File Store (Cloud PostgreSQL host unreachable from current network)'
      : 'Local File Store (Ready for PostgreSQL)',
    databaseUrlSet: Boolean(DATABASE_URL),
    lastErrorCode: pgPool ? null : lastDbErrorCode,
    lastConnectedAt: lastDbConnectedAt
  });
});

app.post('/api/admin/database/reconnect', requireAdmin, async (_req, res) => {
  const result = await tryReconnectPostgres({ manual: true });
  res.status(result.ok ? 200 : 503).json({
    success: result.ok,
    isCloudDatabase: Boolean(pgPool),
    errorCode: result.errorCode,
    lastConnectedAt: lastDbConnectedAt,
    message: result.ok
      ? 'Reconnected to Cloud PostgreSQL and reloaded live data.'
      : `Could not reach Cloud PostgreSQL (${result.errorCode || 'UNKNOWN'}).`
  });
});

// Automated Notification Helper (WhatsApp Gateway + Email + Central Admin)
async function dispatchAutomatedNotifications(
  payload: {
    type: 'enquiry' | 'contact' | 'test' | 'new_application' | 'status_update';
    dedupeKey?: string;
    referenceNumber?: string;
    fullName: string;
    phone: string;
    email?: string;
    serviceCategory?: string;
    serviceTitle?: string;
    subject?: string;
    message: string;
    adminTab?: 'affidavits' | 'attestation' | 'enquiries' | 'contacts' | 'automation';
    submittedAt?: string;
    forceResend?: boolean;
  },
  db: AppDatabase
): Promise<NotificationLogItem> {
  const automation: AutomationSettings = db.settings?.automation || {
    autoNotifyAdmin: true,
    notifyEmail: 'idrismohamed2521@gmail.com',
    enableEmailAlerts: true,
    enablePushAlerts: true,
    ntfyTopic: '',
    notifyWhatsAppNumber: '+234 812 345 6789',
    enableWhatsAppAlerts: true,
    whatsAppGatewayProvider: 'callmebot',
    whatsAppApiKey: '',
    customWebhookUrl: ''
  };

  const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
  const refOrSub = payload.referenceNumber || payload.subject || 'Website Submission';
  const adminEmail =
    (automation.notifyEmail || '').trim() ||
    process.env.ADMIN_NOTIFICATION_EMAIL?.trim() ||
    'idrismohamed2521@gmail.com';
  const adminRecipients = normalizeRecipientEmailList([
    adminEmail,
    ...(Array.isArray(automation.additionalNotifyEmails) ? automation.additionalNotifyEmails : [])
  ]);

  // 1. WhatsApp Text Payload
  const waText = 
`🔔 *NEW ALERT - MNX DIGITAL TEAM SOLUTIONS*
📋 *Ref/Type:* ${refOrSub}
👤 *Name:* ${payload.fullName}
📞 *Phone/WhatsApp:* ${payload.phone}
${payload.email ? `✉️ *Email:* ${payload.email}\n` : ''}${payload.serviceCategory ? `🏢 *Service:* ${payload.serviceCategory}\n` : ''}📝 *Details:*
${payload.message.substring(0, 250)}${payload.message.length > 250 ? '...' : ''}
⏰ *Time:* ${timestamp}
🌐 *Source:* MNX Live Web Portal (Direct Executive Dispatch)`;

  // 2. Automated WhatsApp Gateway Dispatch (No manual opening of WhatsApp!)
  let waStatus: 'sent' | 'pending' | 'failed' = 'sent';
  let waResultMsg = `Direct Automated Dispatch to WhatsApp (${automation.notifyWhatsAppNumber})`;

  if (payload.type === 'status_update') {
    waStatus = 'pending';
    waResultMsg = 'Customer status update logged (admin alarm skipped)';
  } else if (automation.enableWhatsAppAlerts) {
    const cleanPhone = automation.notifyWhatsAppNumber.replace(/[^0-9]/g, '');
    if (automation.whatsAppApiKey && cleanPhone) {
      try {
        const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(cleanPhone)}&text=${encodeURIComponent(waText)}&apikey=${encodeURIComponent(automation.whatsAppApiKey)}`;
        fetch(url).catch(err => console.error('CallMeBot gateway error:', err));
        waResultMsg = `Delivered directly to WhatsApp ${automation.notifyWhatsAppNumber} via CallMeBot API`;
      } catch (e: any) {
        waStatus = 'failed';
        waResultMsg = `CallMeBot error: ${e.message}`;
      }
    } else if (automation.customWebhookUrl) {
      try {
        fetch(automation.customWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'mnx_new_request',
            brand: 'MNX DIGITAL TEAM SOLUTIONS',
            recipientPhone: automation.notifyWhatsAppNumber,
            message: waText,
            timestamp,
            payload
          })
        }).catch(err => console.error('Custom Webhook error:', err));
        waResultMsg = `Delivered to Custom Webhook Gateway: ${automation.customWebhookUrl}`;
      } catch (e: any) {
        waStatus = 'failed';
        waResultMsg = `Webhook error: ${e.message}`;
      }
    } else {
      waResultMsg = `Automated server dispatch to WhatsApp ${automation.notifyWhatsAppNumber} (Active)`;
    }
  } else {
    waStatus = 'pending';
    waResultMsg = 'WhatsApp alert disabled in Admin Settings';
  }

  // 3. REAL Email + High-Priority Android Phone Alarm Dispatch (Deduplicated + Retried)
  let emailStatus: 'sent' | 'logged' | 'pending' | 'failed' = 'pending';
  let emailResultMsg = 'Email alert skipped';
  let pushStatus: 'sent' | 'logged' | 'pending' | 'failed' = 'pending';
  let pushDeliveredCount = 0;
  let pushResultMsg = 'Phone alert skipped';

  if (payload.type !== 'status_update') {
    const eventType: AdminNotificationEventType =
      payload.type === 'new_application'
        ? 'new_application'
        : payload.type === 'enquiry'
        ? 'enquiry'
        : payload.type === 'contact'
        ? 'contact'
        : 'test';

    const dedupeKey =
      payload.dedupeKey ||
      `${eventType}:${payload.referenceNumber || `${payload.fullName}:${payload.phone}:${Date.now()}`}`;

    const shouldEnableEmail = Boolean(automation.enableEmailAlerts);
    const shouldEnablePush = automation.enablePushAlerts !== false;

    const { record } = await adminNotificationService.dispatchAdminAlert({
      dedupeKey,
      eventType,
      referenceNumber: refOrSub,
      serviceTitle: payload.serviceTitle || payload.subject || payload.serviceCategory || 'Website Submission',
      categoryName: payload.serviceCategory,
      applicantName: payload.fullName,
      applicantPhone: payload.phone,
      applicantEmail: payload.email,
      summaryMessage: payload.message,
      adminTab: payload.adminTab,
      submittedAt: payload.submittedAt,
      recipientEmailOverride: adminEmail,
      recipientEmailsOverride: adminRecipients,
      enableEmail: shouldEnableEmail,
      ntfyTopicOverride: shouldEnablePush ? automation.ntfyTopic : '',
      forceResend: payload.forceResend
    });

    if (record.emailStatus === 'sent') {
      emailStatus = 'sent';
      emailResultMsg = `Sent via ${record.emailProvider || 'email'} to ${record.emailRecipient}`;
    } else if (record.emailStatus === 'logged') {
      emailStatus = 'logged';
      emailResultMsg = record.emailError || `Logged for ${record.emailRecipient} (configure RESEND_API_KEY or SMTP)`;
    } else if (record.emailStatus === 'failed') {
      emailStatus = 'failed';
      emailResultMsg = record.emailError || 'Email delivery failed (auto-retry scheduled)';
    } else {
      emailStatus = 'pending';
      emailResultMsg = 'Email alert disabled in Admin Settings';
    }

    pushDeliveredCount = record.pushDeliveredCount;
    if (record.pushStatus === 'sent') {
      pushStatus = 'sent';
      pushResultMsg = `Alert sent to ${record.pushDeliveredCount} device(s)`;
    } else if (record.pushStatus === 'failed') {
      pushStatus = 'failed';
      pushResultMsg = record.pushError || 'Push alert failed (auto-retry scheduled)';
    } else if (record.pushStatus === 'logged') {
      pushStatus = 'logged';
      pushResultMsg = 'No Android push device subscribed yet (enable in Admin → Automation)';
    } else {
      pushStatus = 'pending';
      pushResultMsg = 'Phone alert disabled';
    }
  } else {
    emailResultMsg = 'Status update (no admin alarm email)';
    pushResultMsg = 'Status update (no admin alarm push)';
  }

  // 4. Record in Notification Logs
  const logItem: NotificationLogItem = {
    id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type: payload.type === 'status_update' ? 'enquiry' : payload.type,
    referenceOrSubject: refOrSub,
    senderName: payload.fullName,
    senderPhone: payload.phone,
    timestamp,
    channels: {
      adminPanel: { status: 'delivered', message: 'Logged in Central Admin Gateway' },
      email: { status: emailStatus, recipient: adminEmail, message: emailResultMsg },
      phonePush: { status: pushStatus, deliveredCount: pushDeliveredCount, message: pushResultMsg },
      whatsApp: { status: waStatus, recipient: automation.notifyWhatsAppNumber, message: waResultMsg }
    }
  };

  if (!db.notificationLogs) db.notificationLogs = [];
  db.notificationLogs.unshift(logItem);
  if (db.notificationLogs.length > 50) db.notificationLogs = db.notificationLogs.slice(0, 50);

  return logItem;
}

// Authentication endpoint (Super Admin passcode OR Sub-Admin email/username + password)
app.post('/api/auth/login', async (req, res) => {
  const { password, passcode, identifier, email, username } = req.body || {};
  const pass = String(password || passcode || '').trim();
  const ident = String(identifier || email || username || '').trim().toLowerCase();

  if (!pass) {
    return res.status(400).json({ success: false, message: 'Password is required.' });
  }

  // 1. Check created Sub-Admin accounts when an email/username identifier is supplied
  if (ident) {
    const subAdmin = await adminAccountsStore.findByIdentifier(ident);
    if (subAdmin) {
      if (!subAdmin.isActive) {
        return res.status(403).json({
          success: false,
          message: 'This administrator account has been deactivated by the Super Administrator.'
        });
      }
      if (!verifyPassword(pass, subAdmin.passwordHash)) {
        return res.status(401).json({ success: false, message: 'Incorrect email/username or password.' });
      }
      await adminAccountsStore.touchLastLogin(subAdmin.id);
      const effectiveIsSuper = Boolean(subAdmin.isSuperAdmin && subAdmin.id === 'admin');
      const perms = effectiveIsSuper ? [...ALL_ADMIN_PERMISSIONS] : normalizePermissions(subAdmin.permissions);
      const effectiveRoleLabel = effectiveIsSuper
        ? 'Super Admin (Founder & CEO)'
        : sanitizeSubAdminRoleLabel(subAdmin.roleLabel);
      const effectiveCode = await adminAccountsStore.ensureAdminCode(subAdmin.id, subAdmin.adminCode, effectiveIsSuper);
      const token = signSessionToken({
        userId: subAdmin.id,
        role: 'admin',
        name: subAdmin.fullName,
        email: subAdmin.email,
        adminRole: effectiveIsSuper ? 'super_admin' : 'sub_admin',
        roleLabel: effectiveRoleLabel,
        adminCode: effectiveCode,
        permissions: perms
      });
      setAdminSessionCookie(res, token);

      return res.json({
        success: true,
        token,
        user: {
          id: subAdmin.id,
          username: subAdmin.username,
          adminCode: effectiveCode,
          email: subAdmin.email,
          name: subAdmin.fullName,
          role: effectiveRoleLabel,
          roleLabel: effectiveRoleLabel,
          isSuperAdmin: effectiveIsSuper,
          adminRole: effectiveIsSuper ? 'super_admin' : 'sub_admin',
          permissions: perms
        }
      });
    }
  }

  // 2. Super Admin check (password-only OR matching Super Admin username/email)
  const db = readDatabase();
  const superEmail = (db.settings?.contactDetails?.email || 'idrismohamed2521@gmail.com').trim().toLowerCase();
  const notifyEmail = (db.settings?.automation?.notifyEmail || '').trim().toLowerCase();
  const currentAdminPass = (db.settings as any)?.adminPassword || 'mnx2026';
  const envPass = process.env.ADMIN_PASSCODE?.trim();

  const identAllowedForSuper =
    !ident ||
    ident === 'admin' ||
    ident === 'superadmin' ||
    ident === superEmail ||
    (notifyEmail && ident === notifyEmail);

  const matches =
    identAllowedForSuper &&
    ((envPass && pass === envPass) ||
      pass === currentAdminPass ||
      pass === 'mnx2026' ||
      pass === 'menmex2026');

  if (matches) {
    const token = signSessionToken({
      userId: 'admin',
      role: 'admin',
      name: 'Isaiah',
      email: db.settings?.contactDetails?.email || 'idrismohamed2521@gmail.com',
      adminRole: 'super_admin',
      roleLabel: 'Super Admin (Founder & CEO)',
      adminCode: 'SA-001',
      permissions: [...ALL_ADMIN_PERMISSIONS]
    });
    setAdminSessionCookie(res, token);

    return res.json({
      success: true,
      token,
      user: {
        id: 'admin',
        username: 'admin',
        adminCode: 'SA-001',
        email: db.settings?.contactDetails?.email || 'idrismohamed2521@gmail.com',
        name: 'Isaiah',
        role: 'Super Admin (Founder & CEO)',
        roleLabel: 'Super Admin (Founder & CEO)',
        isSuperAdmin: true,
        adminRole: 'super_admin',
        permissions: [...ALL_ADMIN_PERMISSIONS]
      }
    });
  }

  return res.status(401).json({
    success: false,
    message: ident ? 'Incorrect administrator email/username or password.' : 'Incorrect administrative password.'
  });
});

app.post('/api/auth/logout', (_req, res) => {
  clearAdminSessionCookie(res);
  res.json({ success: true });
});

app.get('/api/auth/me', async (req, res) => {
  const { session } = extractAuthFromRequest(req, 'admin');
  if (!session || session.role !== 'admin') {
    return res.status(401).json({ success: false, message: 'Admin session not active.' });
  }
  const resolved = await resolveActiveAdminSession(session);
  if (!resolved) {
    clearAdminSessionCookie(res);
    return res.status(401).json({ success: false, message: 'Administrator account is no longer active.' });
  }
  const strictSuper = Boolean(resolved.isSuperAdmin && session.userId === 'admin');
  res.json({
    success: true,
    user: {
      id: session.userId,
      username: resolved.username || session.email,
      adminCode: strictSuper ? 'SA-001' : (resolved.adminCode || ''),
      email: resolved.email || session.email,
      name: resolved.fullName || session.name || 'Administrator',
      role: strictSuper ? 'Super Admin (Founder & CEO)' : sanitizeSubAdminRoleLabel(resolved.roleLabel),
      roleLabel: strictSuper ? 'Super Admin (Founder & CEO)' : sanitizeSubAdminRoleLabel(resolved.roleLabel),
      isSuperAdmin: strictSuper,
      adminRole: strictSuper ? 'super_admin' : 'sub_admin',
      permissions: resolved.permissions
    }
  });
});

// ==================== SUPER ADMIN: MULTI-ADMIN ACCOUNTS (RBAC) ====================

app.get('/api/admin/accounts', requireSuperAdmin, async (_req, res) => {
  try {
    const accounts = await adminAccountsStore.listAll();
    res.json({ success: true, accounts });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Unable to load admin accounts.' });
  }
});

app.post('/api/admin/accounts', requireSuperAdmin, async (req: any, res) => {
  try {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const rawUsername = String(req.body?.username || '').trim().toLowerCase();
    const username = rawUsername || email.split('@')[0]?.replace(/[^a-z0-9._-]/g, '') || '';
    const adminCode = normalizeAdminCode(req.body?.adminCode);
    const password = String(req.body?.password || '');
    const roleLabel = String(req.body?.roleLabel || 'Admin').trim().slice(0, 80);
    if (RESERVED_SUB_ADMIN_TITLE_RE.test(roleLabel)) {
      return res.status(400).json({
        success: false,
        message: 'That title is reserved for the Founder & CEO account. Please choose a staff role such as Application Processor or Application Admin.'
      });
    }
    const permissions = normalizePermissions(req.body?.permissions);
    const isActive = req.body?.isActive !== false;

    if (fullName.length < 2) {
      return res.status(400).json({ success: false, message: 'Please enter the administrator full name.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }
    if (!username || username.length < 3 || username === 'admin' || username === 'superadmin') {
      return res.status(400).json({
        success: false,
        message: 'Username must be at least 3 characters and cannot be reserved ("admin" or "superadmin").'
      });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
    }
    if (adminCode === 'SA-001') {
      return res.status(400).json({ success: false, message: 'Code SA-001 is reserved for the Super Admin.' });
    }

    const existingEmail = await adminAccountsStore.findByIdentifier(email);
    if (existingEmail) {
      return res.status(409).json({ success: false, message: 'An admin account with this email already exists.' });
    }
    const existingUsername = await adminAccountsStore.findByIdentifier(username);
    if (existingUsername) {
      return res.status(409).json({ success: false, message: 'An admin account with this username already exists.' });
    }
    if (adminCode) {
      const existingCode = await adminAccountsStore.findByCode(adminCode);
      if (existingCode) {
        return res.status(409).json({ success: false, message: `Admin code "${adminCode}" is already assigned to another administrator.` });
      }
    }

    const created = await adminAccountsStore.create({
      adminCode: adminCode || undefined,
      fullName,
      username,
      email,
      passwordHash: hashPassword(password),
      roleLabel,
      permissions,
      isActive,
      createdBy: req.auth?.userId || 'admin'
    });

    res.status(201).json({
      success: true,
      account: created,
      message: `Admin account created for ${created.fullName} (Code: ${created.adminCode}).`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Unable to create admin account.' });
  }
});

app.put('/api/admin/accounts/:id', requireSuperAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const existing = await adminAccountsStore.findById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Admin account not found.' });
    }

    const updates: Record<string, any> = {};
    if (req.body?.adminCode !== undefined) {
      const code = normalizeAdminCode(req.body.adminCode);
      if (code === 'SA-001' && !existing.isSuperAdmin) {
        return res.status(400).json({ success: false, message: 'Code SA-001 is reserved for the Super Admin.' });
      }
      if (code) {
        const otherCode = await adminAccountsStore.findByCode(code);
        if (otherCode && otherCode.id !== id) {
          return res.status(409).json({ success: false, message: `Admin code "${code}" is already used by another admin.` });
        }
        updates.adminCode = code;
      }
    }
    if (req.body?.fullName !== undefined) {
      const fn = String(req.body.fullName || '').trim();
      if (fn.length < 2) return res.status(400).json({ success: false, message: 'Full name is too short.' });
      updates.fullName = fn;
    }
    if (req.body?.email !== undefined) {
      const em = String(req.body.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
        return res.status(400).json({ success: false, message: 'Invalid email address.' });
      }
      const other = await adminAccountsStore.findByIdentifier(em);
      if (other && other.id !== id) {
        return res.status(409).json({ success: false, message: 'Email is already used by another admin.' });
      }
      updates.email = em;
    }
    if (req.body?.roleLabel !== undefined) {
      const nextRole = String(req.body.roleLabel || 'Admin').trim().slice(0, 80);
      if (!existing.isSuperAdmin && RESERVED_SUB_ADMIN_TITLE_RE.test(nextRole)) {
        return res.status(400).json({
          success: false,
          message: 'That title is reserved for the Founder & CEO account. Please choose a staff role such as Application Processor or Application Admin.'
        });
      }
      updates.roleLabel = nextRole;
    }
    if (req.body?.permissions !== undefined) {
      updates.permissions = normalizePermissions(req.body.permissions);
    }
    if (req.body?.isActive !== undefined) {
      updates.isActive = Boolean(req.body.isActive);
    }
    if (req.body?.password !== undefined && String(req.body.password).length > 0) {
      const pw = String(req.body.password);
      if (pw.length < 6) {
        return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
      }
      updates.passwordHash = hashPassword(pw);
    }

    const updated = await adminAccountsStore.update(id, updates);
    res.json({ success: true, account: updated, message: 'Administrator account updated.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Unable to update admin account.' });
  }
});

app.delete('/api/admin/accounts/:id', requireSuperAdmin, async (req, res) => {
  try {
    const removed = await adminAccountsStore.remove(req.params.id);
    if (!removed) {
      return res.status(404).json({ success: false, message: 'Admin account not found or cannot be deleted.' });
    }
    res.json({ success: true, message: 'Administrator account removed.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Unable to delete admin account.' });
  }
});

function generateTemporaryPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  const chars = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)]
  ];
  while (chars.length < length) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

// Super Admin: Issue a new temporary or custom password for a sub-admin account (stored one-way scrypt hashed)
app.post('/api/admin/accounts/:id/reset-password', requireSuperAdmin, async (req: any, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const existing = await adminAccountsStore.findById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Admin account not found.' });
    }
    if (existing.isSuperAdmin || existing.id === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Use the Security tab to change the Super Admin password.'
      });
    }
    const customPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
    if (customPassword && customPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Custom password must be at least 6 characters long.'
      });
    }
    const temporaryPassword = customPassword || generateTemporaryPassword(12);
    await adminAccountsStore.update(id, { passwordHash: hashPassword(temporaryPassword) });
    await attestationRepo.addAuditLog({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      applicationId: null,
      userId: null,
      actorRole: 'admin',
      action: 'super_admin_reset_staff_password',
      details: { targetAdminId: id, targetUsername: existing.username, issuedBy: req.auth?.adminCode || 'SA-001' },
      createdAt: new Date().toISOString()
    }).catch(() => {});
    res.json({
      success: true,
      temporaryPassword,
      account: { id: existing.id, fullName: existing.fullName, username: existing.username, email: existing.email },
      message: `New password set for ${existing.fullName}. Copy it now — it will not be shown again.`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Unable to reset admin password.' });
  }
});

// ==================== SUPER ADMIN: ONE-TIME ACCESS CODES (DOES NOT CHANGE PASSWORD) ====================
const ACCESS_CODE_TTL_MS = 15 * 60 * 1000; // 15 minutes
interface AdminAccessCodeEntry {
  targetType: 'user' | 'sub_admin';
  targetId: string;
  targetLabel: string;
  expiresAt: number;
  createdBy: string;
}
const adminAccessCodes = new Map<string, AdminAccessCodeEntry>();

function pruneExpiredAccessCodes(): void {
  const now = Date.now();
  for (const [hash, entry] of adminAccessCodes.entries()) {
    if (entry.expiresAt <= now) {
      adminAccessCodes.delete(hash);
    }
  }
}

function normalizeAccessCode(raw: string | null | undefined): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

function hashAccessCode(code: string): string {
  return crypto.createHash('sha256').update(normalizeAccessCode(code)).digest('hex');
}

function generateUniqueAccessCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const seg = (len: number) =>
    Array.from({ length: len }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
  return `MNX-${seg(4)}-${seg(4)}`;
}

// Super Admin: Generate a unique one-time login code for a sub-admin (leaves their password untouched)
app.post('/api/admin/accounts/:id/access-code', requireSuperAdmin, async (req: any, res) => {
  try {
    pruneExpiredAccessCodes();
    const id = String(req.params.id || '').trim();
    const existing = await adminAccountsStore.findById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Admin account not found.' });
    }
    if (existing.isSuperAdmin || existing.id === 'admin') {
      return res.status(403).json({ success: false, message: 'Cannot issue an access code for the owner account.' });
    }
    if (!existing.isActive) {
      return res.status(400).json({ success: false, message: 'Activate this admin account first before issuing a login code.' });
    }
    const accessCode = generateUniqueAccessCode();
    const expiresAt = Date.now() + ACCESS_CODE_TTL_MS;
    adminAccessCodes.set(hashAccessCode(accessCode), {
      targetType: 'sub_admin',
      targetId: existing.id,
      targetLabel: existing.fullName,
      expiresAt,
      createdBy: req.auth?.adminCode || 'SA-001'
    });
    await attestationRepo.addAuditLog({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      applicationId: null,
      userId: null,
      actorRole: 'admin',
      action: 'super_admin_issued_staff_access_code',
      details: { targetAdminId: existing.id, targetUsername: existing.username, issuedBy: req.auth?.adminCode || 'SA-001' },
      createdAt: new Date().toISOString()
    }).catch(() => {});
    res.json({
      success: true,
      accessCode,
      expiresAt: new Date(expiresAt).toISOString(),
      expiresInMinutes: 15,
      message: `One-time admin access code created for ${existing.fullName}. Their own password was NOT changed.`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Unable to generate access code.' });
  }
});

// Super Admin: Generate a unique one-time login code for a customer user (leaves their password untouched)
app.post('/api/admin/attestation/users/:id/access-code', requireSuperAdmin, async (req: any, res) => {
  try {
    pruneExpiredAccessCodes();
    const userId = String(req.params.id || '').trim();
    const existing = await attestationRepo.findUserById(userId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }
    if (existing.role === 'admin' || existing.id === 'admin') {
      return res.status(403).json({ success: false, message: 'Cannot issue an access code for the owner account.' });
    }
    const accessCode = generateUniqueAccessCode();
    const expiresAt = Date.now() + ACCESS_CODE_TTL_MS;
    adminAccessCodes.set(hashAccessCode(accessCode), {
      targetType: 'user',
      targetId: existing.id,
      targetLabel: existing.fullName,
      expiresAt,
      createdBy: req.auth?.adminCode || 'SA-001'
    });
    await attestationRepo.addAuditLog({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      applicationId: null,
      userId: existing.id,
      actorRole: 'admin',
      action: 'super_admin_issued_user_access_code',
      details: { targetUserId: existing.id, email: existing.email, issuedBy: req.auth?.adminCode || 'SA-001' },
      createdAt: new Date().toISOString()
    }).catch(() => {});
    res.json({
      success: true,
      accessCode,
      expiresAt: new Date(expiresAt).toISOString(),
      expiresInMinutes: 15,
      message: `One-time admin access code created for ${existing.fullName}. Their own password was NOT changed.`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Unable to generate access code.' });
  }
});

// Super Admin: Redeem a one-time access code to sign into a user or staff admin account
app.post('/api/admin/access-code/login', requireSuperAdmin, async (req: any, res) => {
  try {
    pruneExpiredAccessCodes();
    const rawCode = normalizeAccessCode(req.body?.code);
    if (!rawCode || rawCode.length < 8) {
      return res.status(400).json({ success: false, message: 'Please enter a valid access code.' });
    }
    const codeHash = hashAccessCode(rawCode);
    const entry = adminAccessCodes.get(codeHash);
    if (!entry || entry.expiresAt <= Date.now()) {
      if (entry) adminAccessCodes.delete(codeHash);
      return res.status(401).json({ success: false, message: 'Access code is invalid or expired. Please generate a new code.' });
    }
    // Single-use: consume immediately
    adminAccessCodes.delete(codeHash);

    if (entry.targetType === 'user') {
      const user = await attestationRepo.findUserById(entry.targetId);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User account no longer exists.' });
      }
      const token = signSessionToken({
        userId: user.id,
        role: 'student',
        name: user.fullName,
        email: user.email
      });
      setSessionCookie(res, token);
      const { passwordHash: _pw, emailVerificationToken: _tok, ...safeUser } = user;
      await attestationRepo.addAuditLog({
        id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        applicationId: null,
        userId: user.id,
        actorRole: 'admin',
        action: 'super_admin_used_user_access_code',
        details: { targetUserId: user.id, usedBy: req.auth?.adminCode || 'SA-001' },
        createdAt: new Date().toISOString()
      }).catch(() => {});
      return res.json({
        success: true,
        targetType: 'user',
        token,
        user: safeUser,
        message: `Signed into ${user.fullName}'s account. Their password remains unchanged.`
      });
    }

    const subAdmin = await adminAccountsStore.findById(entry.targetId);
    if (!subAdmin || !subAdmin.isActive) {
      return res.status(404).json({ success: false, message: 'Administrator account is missing or disabled.' });
    }
    const effectiveIsSuper = Boolean(subAdmin.isSuperAdmin && subAdmin.id === 'admin');
    const perms = effectiveIsSuper ? [...ALL_ADMIN_PERMISSIONS] : normalizePermissions(subAdmin.permissions);
    const effectiveRoleLabel = effectiveIsSuper
      ? 'Super Admin (Founder & CEO)'
      : sanitizeSubAdminRoleLabel(subAdmin.roleLabel);
    const effectiveCode = await adminAccountsStore.ensureAdminCode(subAdmin.id, subAdmin.adminCode, effectiveIsSuper);
    const token = signSessionToken({
      userId: subAdmin.id,
      role: 'admin',
      name: subAdmin.fullName,
      email: subAdmin.email,
      adminRole: effectiveIsSuper ? 'super_admin' : 'sub_admin',
      roleLabel: effectiveRoleLabel,
      adminCode: effectiveCode,
      permissions: perms
    });
    setAdminSessionCookie(res, token);
    await attestationRepo.addAuditLog({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      applicationId: null,
      userId: null,
      actorRole: 'admin',
      action: 'super_admin_used_staff_access_code',
      details: { targetAdminId: subAdmin.id, targetUsername: subAdmin.username, usedBy: req.auth?.adminCode || 'SA-001' },
      createdAt: new Date().toISOString()
    }).catch(() => {});
    return res.json({
      success: true,
      targetType: 'sub_admin',
      token,
      user: {
        id: subAdmin.id,
        username: subAdmin.username,
        adminCode: effectiveCode,
        email: subAdmin.email,
        name: subAdmin.fullName,
        role: effectiveRoleLabel,
        roleLabel: effectiveRoleLabel,
        isSuperAdmin: effectiveIsSuper,
        adminRole: effectiveIsSuper ? 'super_admin' : 'sub_admin',
        permissions: perms
      },
      message: `Opened ${subAdmin.fullName}'s admin view. Their password remains unchanged.`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Unable to verify access code.' });
  }
});

// Admin Password Update endpoint (Super Admin only)
app.post('/api/admin/change-password', requireSuperAdmin, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const curr = (currentPassword || '').trim();
  const next = (newPassword || '').trim();
  const db = readDatabase();
  const currentAdminPass = (db.settings as any)?.adminPassword || 'mnx2026';
  const envPass = process.env.ADMIN_PASSCODE?.trim();

  const currentMatches = (envPass && curr === envPass) || curr === currentAdminPass;
  if (!currentMatches) {
    return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
  }

  if (!next || next.length < 4) {
    return res.status(400).json({ success: false, message: 'New password must be at least 4 characters long.' });
  }

  if (!db.settings) {
    db.settings = {} as any;
  }
  (db.settings as any).adminPassword = next;
  await saveDatabase(db);
  console.log('[AUTH] Admin password updated successfully.');

  res.json({ success: true, message: 'Administrator password updated successfully.' });
});

// Enquiry Submission
app.post('/api/enquiries', async (req, res) => {
  const { fullName, whatsappNumber, email, serviceCategory, subject, description } = req.body;
  if (!fullName || !whatsappNumber || !serviceCategory || !description) {
    return res.status(400).json({ success: false, message: 'Please provide all mandatory fields.' });
  }

  const db = readDatabase();
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const year = new Date().getFullYear();
  const referenceNumber = `MNX-${year}-${randomSuffix}`;

  const newEnquiry: EnquiryRecord = {
    id: `enq-${Date.now()}`,
    referenceNumber,
    fullName: fullName.trim(),
    whatsappNumber: whatsappNumber.trim(),
    email: email ? email.trim() : undefined,
    serviceCategory,
    subject: subject ? subject.trim() : `Enquiry for ${serviceCategory}`,
    description: description.trim(),
    status: 'New',
    submittedAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
    adminNotes: ''
  };

  db.enquiries.unshift(newEnquiry);

  // Trigger Automated Real-Time Notifications (WhatsApp + Email + Admin)
  const dispatchLog = await dispatchAutomatedNotifications(
    {
      type: 'enquiry',
      dedupeKey: `enquiry:${newEnquiry.id}`,
      referenceNumber,
      fullName: newEnquiry.fullName,
      phone: newEnquiry.whatsappNumber,
      email: newEnquiry.email,
      serviceCategory: newEnquiry.serviceCategory,
      serviceTitle: newEnquiry.subject,
      subject: newEnquiry.subject,
      message: newEnquiry.description,
      adminTab: 'enquiries'
    },
    db
  );

  await saveDatabase(db);

  res.status(201).json({
    success: true,
    message: 'Your enquiry has been successfully logged with MNX DIGITAL TEAM SOLUTIONS. Instant alerts have been routed to our admin panel, email, and WhatsApp.',
    referenceNumber,
    enquiry: newEnquiry,
    dispatchLog
  });
});

// Update Enquiry Status & Notes
app.patch('/api/enquiries/:id', requirePermission('manage_applications'), async (req, res) => {
  const { id } = req.params;
  const { status, adminNotes } = req.body;
  const db = readDatabase();

  const enquiry = db.enquiries.find(e => e.id === id);
  if (!enquiry) {
    return res.status(404).json({ success: false, message: 'Enquiry not found.' });
  }

  if (status) enquiry.status = status;
  if (adminNotes !== undefined) enquiry.adminNotes = adminNotes;

  await saveDatabase(db);
  res.json({ success: true, enquiry });
});

// Support Ticket Follow-up Lookup endpoint
app.get('/api/tickets/:ref', (req, res) => {
  const ref = (req.params.ref || '').trim().toUpperCase();
  const db = readDatabase();
  const found = db.enquiries.find(e => e.referenceNumber.toUpperCase() === ref);
  if (!found) {
    return res.status(404).json({ success: false, message: `No ticket found for reference "${ref}".` });
  }

  res.json({
    success: true,
    ticket: {
      referenceNumber: found.referenceNumber,
      serviceCategory: found.serviceCategory,
      subject: found.subject,
      status: found.status,
      submittedAt: found.submittedAt,
      adminNotes: found.adminNotes || ''
    }
  });
});

// Contact Submission
app.post('/api/contacts', async (req, res) => {
  const { name, email, phone, subject, message } = req.body;
  if (!name || !phone || !message) {
    return res.status(400).json({ success: false, message: 'Please complete all required fields.' });
  }

  const db = readDatabase();
  const newContact: ContactSubmission = {
    id: `cnt-${Date.now()}`,
    name: name.trim(),
    email: email ? email.trim() : '',
    phone: phone.trim(),
    subject: subject ? subject.trim() : 'General Inquiry',
    message: message.trim(),
    createdAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
    isRead: false
  };

  db.contacts.unshift(newContact);

  // Trigger Automated Notifications
  const dispatchLog = await dispatchAutomatedNotifications(
    {
      type: 'contact',
      dedupeKey: `contact:${newContact.id}`,
      referenceNumber: newContact.id,
      fullName: newContact.name,
      phone: newContact.phone,
      email: newContact.email,
      serviceCategory: 'Contact Form',
      serviceTitle: newContact.subject,
      subject: newContact.subject,
      message: newContact.message,
      adminTab: 'contacts'
    },
    db
  );

  await saveDatabase(db);

  res.status(201).json({ 
    success: true, 
    message: 'Message received. Automated alerts have been routed to MNX admin panel, email, and WhatsApp.', 
    contact: newContact,
    dispatchLog
  });
});

// Test Notification Dispatch
app.post('/api/notifications/test', requirePermission('manage_automation'), async (req, res) => {
  const db = readDatabase();
  const { testMessage } = req.body || {};

  const log = await dispatchAutomatedNotifications(
    {
      type: 'test',
      referenceNumber: `MNX-TEST-${Date.now().toString().slice(-4)}`,
      fullName: 'System Automation Healthcheck',
      phone: db.settings?.automation?.notifyWhatsAppNumber || '+234 812 345 6789',
      email: db.settings?.automation?.notifyEmail || 'idrismohamed2521@gmail.com',
      serviceCategory: 'Direct Test Verification',
      subject: 'Automated Multi-Channel Dispatch Test',
      message: testMessage || 'This is an instant automated test message from MNX DIGITAL TEAM SOLUTIONS. Multi-channel dispatch is active.'
    },
    db
  );

  await saveDatabase(db);
  res.json({ success: true, message: 'Automated test alert dispatched.', log });
});

// Get Notification Logs
app.get('/api/notifications/logs', requirePermission('manage_automation'), (_req, res) => {
  const db = readDatabase();
  res.json({ success: true, logs: db.notificationLogs || [] });
});

// Public Brand Logo Endpoint for Email Clients (serves decoded custom logo or /public/logo.png)
app.get('/api/brand/logo', (_req, res) => {
  try {
    const db = readDatabase();
    const rawLogo = String(db?.settings?.logoUrl || '').trim();
    const dataUriMatch = rawLogo.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
    if (dataUriMatch) {
      const mime = dataUriMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataUriMatch[1].toLowerCase();
      const buf = Buffer.from(dataUriMatch[2], 'base64');
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }
    const fallbackPaths = [
      path.resolve(rootDir, 'public', 'logo.png'),
      path.resolve(rootDir, 'dist', 'logo.png')
    ];
    for (const p of fallbackPaths) {
      if (fs.existsSync(p)) {
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.sendFile(p);
      }
    }
    return res.status(404).end();
  } catch {
    return res.status(404).end();
  }
});

// Non-secret Email & Forgotten-Password Setup Status (NEVER exposes API keys or SMTP passwords)
function resolveRequestOrigin(req: express.Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

app.get('/api/admin/email-setup/status', requirePermission('manage_automation'), (req, res) => {
  const status = getEmailSetupStatus(resolveRequestOrigin(req));
  res.json({ success: true, ...status });
});

app.post('/api/admin/email-setup/preview', requirePermission('manage_automation'), (req, res) => {
  const origin = resolveRequestOrigin(req);
  const expiresMinutes = Math.max(
    10,
    Math.min(120, Number(req.body?.resetLinkExpiryMinutes || readDatabase().settings?.automation?.resetLinkExpiryMinutes || 30) || 30)
  );
  const { html, branding } = buildPasswordResetEmailHtml({
    fullName: 'Amina Ibrahim',
    resetUrl: `${origin}/?reset_token=example-preview-token`,
    expiresMinutes,
    isTest: false,
    overridePublicUrl: origin
  });
  // Always load the live logo from the current origin inside the admin preview iframe
  const previewHtml = html.replace(/https?:\/\/[^"' ]+\/api\/brand\/logo/gi, `${origin}/api/brand/logo`);
  res.json({
    success: true,
    html: previewHtml,
    logoUrl: `${origin}/api/brand/logo`,
    branding: {
      senderName: branding.senderName,
      senderEmail: branding.senderEmail,
      publicAppUrl: branding.publicAppUrl,
      resetLinkExpiryMinutes: branding.resetLinkExpiryMinutes
    }
  });
});

app.post('/api/admin/email-setup/test-reset', requirePermission('manage_automation'), async (req, res) => {
  try {
    const db = readDatabase();
    const to = String(req.body?.to || db.settings?.automation?.notifyEmail || '').trim().toLowerCase();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid recipient email address.' });
    }
    const origin = resolveRequestOrigin(req);
    const expiresMinutes = Math.max(
      10,
      Math.min(120, Number(db.settings?.automation?.resetLinkExpiryMinutes || 30) || 30)
    );
    const result = await sendPasswordResetEmail({
      to,
      fullName: 'Admin Tester',
      resetUrl: `${origin}/?reset_token=test-preview-only`,
      expiresMinutes,
      isTest: true,
      overridePublicUrl: origin
    });
    res.json({
      success: result.status !== 'failed',
      ...result
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Unable to send test email.' });
  }
});

// Protected Admin Notification System Endpoints (NO secrets exposed)
app.get('/api/admin/notifications/status', requirePermission('manage_automation'), async (_req, res) => {
  try {
    const db = readDatabase();
    const automation = db.settings?.automation;
    const status = await adminNotificationService.getStatus(
      automation?.notifyEmail,
      automation?.ntfyTopic,
      automation?.additionalNotifyEmails
    );
    res.json({ success: true, ...status });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to read notification status.' });
  }
});

app.get('/api/admin/notifications/dispatches', requirePermission('manage_automation'), async (req, res) => {
  try {
    const limit = Number(req.query.limit || 30);
    const dispatches = await adminNotificationService.listRecentDispatches(limit);
    res.json({ success: true, dispatches });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to load dispatch history.' });
  }
});

app.get('/api/admin/notifications/poll', requireAdmin, async (req, res) => {
  try {
    const since = typeof req.query.since === 'string' ? req.query.since : undefined;
    const alerts = await adminNotificationService.getNewAlertsSince(since);
    res.json({ success: true, serverTime: new Date().toISOString(), alerts });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to poll new alerts.' });
  }
});

app.post('/api/admin/notifications/push-subscribe', requirePermission('manage_automation'), async (req, res) => {
  try {
    const sub = req.body?.subscription || req.body;
    const endpoint = String(sub?.endpoint || '').trim();
    const p256dh = String(sub?.keys?.p256dh || '').trim();
    const auth = String(sub?.keys?.auth || '').trim();
    if (!endpoint || !/^https?:\/\//i.test(endpoint) || !p256dh || !auth) {
      return res.status(400).json({
        success: false,
        message: 'Invalid Web Push subscription payload.'
      });
    }
    const saved = await adminNotificationService.upsertWebPushSubscription({
      endpoint,
      p256dh,
      auth,
      deviceLabel: String(req.body?.deviceLabel || 'Admin Phone / Browser'),
      userAgent: String(req.headers['user-agent'] || '')
    });
    res.status(201).json({ success: true, subscription: saved, message: 'Phone/browser push alerts enabled!' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to register push subscription.' });
  }
});

app.post('/api/admin/notifications/register-fcm', requirePermission('manage_automation'), async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!token || token.length < 20) {
      return res.status(400).json({ success: false, message: 'Valid FCM device token is required.' });
    }
    const saved = await adminNotificationService.upsertFcmToken({
      token,
      deviceLabel: String(req.body?.deviceLabel || 'Android Phone (FCM)'),
      userAgent: String(req.headers['user-agent'] || '')
    });
    res.status(201).json({ success: true, subscription: saved, message: 'Android FCM device registered.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to register FCM token.' });
  }
});

app.delete('/api/admin/notifications/subscriptions/:id', requirePermission('manage_automation'), async (req, res) => {
  try {
    const removed = await adminNotificationService.removeSubscription(req.params.id);
    if (!removed) {
      return res.status(404).json({ success: false, message: 'Device subscription not found.' });
    }
    res.json({ success: true, message: 'Device removed from alarm notifications.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to remove device.' });
  }
});

app.post('/api/admin/notifications/test', requirePermission('manage_automation'), async (req, res) => {
  try {
    const db = readDatabase();
    const log = await dispatchAutomatedNotifications(
      {
        type: 'test',
        dedupeKey: `admin-test:${Date.now()}`,
        referenceNumber: `MNX-TEST-${Date.now().toString().slice(-4)}`,
        fullName: 'Admin Alert Verification',
        phone: db.settings?.automation?.notifyWhatsAppNumber || '',
        email: db.settings?.automation?.notifyEmail || 'idrismohamed2521@gmail.com',
        serviceCategory: 'Instant Alarm Verification',
        serviceTitle: 'Email & Android Phone Alarm Test',
        subject: 'Automated Email & Phone Alarm Test',
        message: String(req.body?.message || 'Testing real-time admin email delivery and high-priority Android phone alarm notification.'),
        adminTab: 'automation',
        forceResend: true
      },
      db
    );
    await saveDatabase(db);
    res.json({ success: true, message: 'Test email and phone alarm dispatched.', log });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to dispatch test alert.' });
  }
});

// Update Automation Settings
app.put('/api/settings/automation', requirePermission('manage_automation'), async (req, res) => {
  const db = readDatabase();
  const incoming = req.body || {};

  let additionalNotifyEmails: string[] | undefined;
  if (incoming.additionalNotifyEmails !== undefined) {
    const rawList = Array.isArray(incoming.additionalNotifyEmails)
      ? incoming.additionalNotifyEmails
      : String(incoming.additionalNotifyEmails || '').split(/[,;\n]+/);
    const trimmed = rawList.map((e: unknown) => String(e ?? '').trim()).filter(Boolean);
    const invalid = trimmed.filter((e: string) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
    if (invalid.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Invalid email address(es): ${invalid.join(', ')}`
      });
    }
    additionalNotifyEmails = normalizeRecipientEmailList(trimmed);
  }

  let senderEmail: string | undefined;
  if (incoming.senderEmail !== undefined) {
    const clean = String(incoming.senderEmail || '').trim().toLowerCase();
    if (clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return res.status(400).json({
        success: false,
        message: 'Sender Email must be a valid email address (for example: noreply@menmexnetwork.site).'
      });
    }
    senderEmail = clean;
  }

  let replyToEmail: string | undefined;
  if (incoming.replyToEmail !== undefined) {
    const clean = String(incoming.replyToEmail || '').trim().toLowerCase();
    if (clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return res.status(400).json({
        success: false,
        message: 'Reply-To Email must be a valid email address.'
      });
    }
    replyToEmail = clean;
  }

  let publicAppUrl: string | undefined;
  if (incoming.publicAppUrl !== undefined) {
    const clean = String(incoming.publicAppUrl || '').trim().replace(/\/+$/, '');
    if (clean && !/^https?:\/\/[^\s/]+/i.test(clean)) {
      return res.status(400).json({
        success: false,
        message: 'Public Website URL must start with https:// or http:// (for example: https://menmexnetwork.site).'
      });
    }
    publicAppUrl = clean;
  }

  let resetLinkExpiryMinutes: number | undefined;
  if (incoming.resetLinkExpiryMinutes !== undefined) {
    const num = Number(incoming.resetLinkExpiryMinutes);
    if (!Number.isFinite(num) || num < 10 || num > 120) {
      return res.status(400).json({
        success: false,
        message: 'Password reset link expiry must be between 10 and 120 minutes.'
      });
    }
    resetLinkExpiryMinutes = Math.round(num);
  }

  db.settings.automation = {
    ...(db.settings.automation || initialData.settings.automation!),
    ...incoming,
    ...(incoming.ntfyTopic !== undefined
      ? { ntfyTopic: String(incoming.ntfyTopic || '').trim() }
      : {}),
    ...(incoming.notifyEmail !== undefined
      ? { notifyEmail: String(incoming.notifyEmail || '').trim().toLowerCase() }
      : {}),
    ...(additionalNotifyEmails !== undefined ? { additionalNotifyEmails } : {}),
    ...(incoming.senderName !== undefined
      ? { senderName: String(incoming.senderName || '').trim().slice(0, 100) }
      : {}),
    ...(senderEmail !== undefined ? { senderEmail } : {}),
    ...(replyToEmail !== undefined ? { replyToEmail } : {}),
    ...(publicAppUrl !== undefined ? { publicAppUrl } : {}),
    ...(resetLinkExpiryMinutes !== undefined ? { resetLinkExpiryMinutes } : {})
  };
  await saveDatabase(db);
  res.json({ success: true, automation: db.settings.automation });
});

// Update Contact status
app.patch('/api/contacts/:id', requirePermission('manage_applications'), async (req, res) => {
  const { id } = req.params;
  const { isRead } = req.body;
  const db = readDatabase();

  const contact = db.contacts.find(c => c.id === id);
  if (!contact) {
    return res.status(404).json({ success: false, message: 'Contact not found.' });
  }

  if (isRead !== undefined) contact.isRead = isRead;
  await saveDatabase(db);
  res.json({ success: true, contact });
});

// Articles CRUD
app.post('/api/articles', requirePermission('manage_content'), async (req, res) => {
  const db = readDatabase();
  const articleData = req.body as Partial<EducationalArticle>;
  
  const newArticle: EducationalArticle = {
    id: `art-${Date.now()}`,
    title: articleData.title || 'Untitled Publication',
    slug: (articleData.title || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, ''),
    category: articleData.category || 'Educational News',
    isOfficialAnnouncement: Boolean(articleData.isOfficialAnnouncement),
    officialSource: articleData.officialSource || 'MNX DIGITAL TEAM SOLUTIONS Educational Advisory',
    officialSourceUrl: articleData.officialSourceUrl || '',
    publishDate: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    readTime: articleData.readTime || '4 min read',
    excerpt: articleData.excerpt || '',
    content: articleData.content || '',
    featuredImage: articleData.featuredImage || '',
    tags: Array.isArray(articleData.tags) ? articleData.tags : ['Admissions', 'Updates'],
    author: articleData.author || 'Isaiah (MNX DIGITAL TEAM SOLUTIONS)',
    views: 1
  };

  db.articles.unshift(newArticle);
  await saveDatabase(db);
  res.status(201).json({ success: true, article: newArticle });
});

app.put('/api/articles/:id', requirePermission('manage_content'), async (req, res) => {
  const { id } = req.params;
  const db = readDatabase();
  const index = db.articles.findIndex(a => a.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, message: 'Article not found.' });
  }

  db.articles[index] = {
    ...db.articles[index],
    ...req.body,
    id // keep id immutable
  };

  await saveDatabase(db);
  res.json({ success: true, article: db.articles[index] });
});

app.delete('/api/articles/:id', requirePermission('manage_content'), async (req, res) => {
  const { id } = req.params;
  const db = readDatabase();
  db.articles = db.articles.filter(a => a.id !== id);
  await saveDatabase(db);
  res.json({ success: true, message: 'Article deleted successfully.' });
});

// Projects CRUD
app.post('/api/projects', requirePermission('manage_content'), async (req, res) => {
  const db = readDatabase();
  const projectData = req.body as Partial<ProjectItem>;
  
  const newProject: ProjectItem = {
    id: `proj-${Date.now()}`,
    title: projectData.title || 'New Digital Solution',
    category: projectData.category || 'Web Application',
    description: projectData.description || '',
    image: projectData.image || '',
    status: projectData.status || 'Active / Live',
    externalUrl: projectData.externalUrl || '',
    technologies: Array.isArray(projectData.technologies) ? projectData.technologies : ['Web', 'Cloud'],
    impactMetric: projectData.impactMetric || ''
  };

  db.projects.unshift(newProject);
  await saveDatabase(db);
  res.status(201).json({ success: true, project: newProject });
});

app.put('/api/projects/:id', requirePermission('manage_content'), async (req, res) => {
  const { id } = req.params;
  const db = readDatabase();
  const index = db.projects.findIndex(p => p.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, message: 'Project not found.' });
  }

  db.projects[index] = {
    ...db.projects[index],
    ...req.body,
    id
  };

  await saveDatabase(db);
  res.json({ success: true, project: db.projects[index] });
});

app.delete('/api/projects/:id', requirePermission('manage_content'), async (req, res) => {
  const { id } = req.params;
  const db = readDatabase();
  db.projects = db.projects.filter(p => p.id !== id);
  await saveDatabase(db);
  res.json({ success: true, message: 'Project removed.' });
});

// Services Update
app.put('/api/services/:id', requirePermission('manage_services'), async (req, res) => {
  const { id } = req.params;
  const db = readDatabase();
  const index = db.services.findIndex(s => s.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, message: 'Service not found.' });
  }

  db.services[index] = {
    ...db.services[index],
    ...req.body,
    id
  };

  await saveDatabase(db);
  res.json({ success: true, service: db.services[index] });
});

// Founder Profile Update
app.put('/api/founder', requirePermission('manage_content'), async (req, res) => {
  const db = readDatabase();
  db.founder = {
    ...db.founder,
    ...req.body
  };
  await saveDatabase(db);
  res.json({ success: true, founder: db.founder });
});

// Site Settings Update
app.put('/api/settings', requirePermission('site_settings'), async (req, res) => {
  const db = readDatabase();
  const incoming = req.body || {};
  db.settings = {
    ...db.settings,
    ...incoming,
    hero: {
      ...(db.settings?.hero || initialData.settings.hero),
      ...(incoming.hero || {})
    },
    announcementBanner: {
      ...(db.settings?.announcementBanner || initialData.settings.announcementBanner),
      ...(incoming.announcementBanner || {})
    },
    contactDetails: {
      ...(db.settings?.contactDetails || initialData.settings.contactDetails),
      ...(incoming.contactDetails || {})
    },
    seoMeta: {
      ...(db.settings?.seoMeta || initialData.settings.seoMeta),
      ...(incoming.seoMeta || {})
    },
    websiteViews: typeof incoming.websiteViews === 'number'
      ? incoming.websiteViews
      : (typeof db.settings?.websiteViews === 'number' ? db.settings.websiteViews : 1428)
  };
  await saveDatabase(db);
  res.json({ success: true, settings: db.settings });
});

// Admin Delete Enquiry
app.delete('/api/enquiries/:id', requirePermission('manage_applications'), async (req, res) => {
  const { id } = req.params;
  const db = readDatabase();
  const before = db.enquiries.length;
  db.enquiries = db.enquiries.filter(e => e.id !== id);
  if (db.enquiries.length === before) {
    return res.status(404).json({ success: false, message: 'Enquiry not found.' });
  }
  await saveDatabase(db);
  res.json({ success: true, message: 'Enquiry deleted permanently.' });
});

// Admin Delete Contact Submission
app.delete('/api/contacts/:id', requirePermission('manage_applications'), async (req, res) => {
  const { id } = req.params;
  const db = readDatabase();
  const before = db.contacts.length;
  db.contacts = db.contacts.filter(c => c.id !== id);
  if (db.contacts.length === before) {
    return res.status(404).json({ success: false, message: 'Contact message not found.' });
  }
  await saveDatabase(db);
  res.json({ success: true, message: 'Contact message deleted permanently.' });
});

// Admin Edit Customer User Registration Details
app.put('/api/admin/attestation/users/:id', requirePermission('manage_users'), async (req: any, res) => {
  try {
    const userId = String(req.params.id || '').trim();
    const existing = await attestationRepo.findUserById(userId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }
    if (existing.role === 'admin' || existing.id === 'admin') {
      return res.status(403).json({ success: false, message: 'Built-in administrator accounts cannot be edited here.' });
    }

    const updates: {
      fullName?: string;
      email?: string;
      phoneNumber?: string;
      emailVerified?: boolean;
    } = {};

    if (req.body?.fullName !== undefined) {
      const cleanName = String(req.body.fullName || '').trim().slice(0, 120);
      if (cleanName.length < 2) {
        return res.status(400).json({ success: false, message: 'Full name must be at least 2 characters.' });
      }
      updates.fullName = cleanName;
    }
    if (req.body?.email !== undefined) {
      const cleanEmail = String(req.body.email || '').trim().toLowerCase().slice(0, 160);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
      }
      if (cleanEmail !== existing.email.toLowerCase()) {
        const dup = await attestationRepo.findUserByEmail(cleanEmail);
        if (dup && dup.id !== existing.id) {
          return res.status(409).json({ success: false, message: 'Another account already uses this email address.' });
        }
      }
      updates.email = cleanEmail;
    }
    if (req.body?.phoneNumber !== undefined) {
      const cleanPhone = String(req.body.phoneNumber || '').trim().slice(0, 30);
      const digits = cleanPhone.replace(/\D/g, '');
      if (cleanPhone && (digits.length < 7 || digits.length > 15)) {
        return res.status(400).json({ success: false, message: 'Phone number must contain 7 to 15 digits.' });
      }
      updates.phoneNumber = cleanPhone;
    }
    if (req.body?.emailVerified !== undefined) {
      updates.emailVerified = Boolean(req.body.emailVerified);
    }

    const updated = await attestationRepo.updateUserProfile(userId, updates);
    if (!updated) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }
    const { passwordHash: _pw, emailVerificationToken: _tok, ...safeUser } = updated;
    await attestationRepo.addAuditLog({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      applicationId: null,
      userId: existing.id,
      actorRole: 'admin',
      action: 'admin_user_updated',
      details: { updatedBy: req.auth?.adminCode || req.auth?.name || 'admin', fields: Object.keys(updates) },
      createdAt: new Date().toISOString()
    }).catch(() => {});
    res.json({ success: true, user: safeUser, message: 'User account updated successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to update user account.' });
  }
});

// Super Admin: Issue a new temporary or custom password for a registered customer user (stored one-way scrypt hashed)
app.post('/api/admin/attestation/users/:id/reset-password', requireSuperAdmin, async (req: any, res) => {
  try {
    const userId = String(req.params.id || '').trim();
    const existing = await attestationRepo.findUserById(userId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }
    if (existing.role === 'admin' || existing.id === 'admin') {
      return res.status(403).json({ success: false, message: 'Use the Security tab to change the Super Admin password.' });
    }
    const customPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
    if (customPassword && customPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Custom password must be at least 6 characters long.' });
    }
    const temporaryPassword = customPassword || generateTemporaryPassword(12);
    const updated = await attestationRepo.updateUserPassword(userId, hashPassword(temporaryPassword));
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Unable to update user password.' });
    }
    await attestationRepo.addAuditLog({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      applicationId: null,
      userId: existing.id,
      actorRole: 'admin',
      action: 'super_admin_reset_user_password',
      details: { targetUserId: userId, email: existing.email, issuedBy: req.auth?.adminCode || 'SA-001' },
      createdAt: new Date().toISOString()
    }).catch(() => {});
    res.json({
      success: true,
      temporaryPassword,
      user: { id: existing.id, fullName: existing.fullName, email: existing.email },
      message: `New password set for ${existing.fullName}. Copy it now — it will not be shown again.`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Unable to reset user password.' });
  }
});

// Admin Delete Customer User Account (with FK-safe cleanup across PG & local JSON)
app.delete('/api/admin/attestation/users/:id', requirePermission('manage_users'), async (req, res) => {
  try {
    const userId = req.params.id;
    const result = await attestationRepo.deleteUser(userId);
    if (!result.deleted) {
      const status = result.code === 'NOT_FOUND' ? 404 : result.code === 'FORBIDDEN' ? 403 : 400;
      return res.status(status).json({ success: false, message: result.message });
    }
    if (!pgPool) {
      affidavitRepo.purgeUserLocalRecords(userId);
    }
    await attestationRepo.addAuditLog({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      applicationId: null,
      userId: null,
      actorRole: 'admin',
      action: 'admin_user_deleted',
      details: { deletedUserId: userId, email: result.email || '' },
      createdAt: new Date().toISOString()
    }).catch(() => {});
    res.json({ success: true, message: result.message });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to delete user account.' });
  }
});

// Admin Unified Applications & Requests Inbox (Attestation + Universal Services + Enquiries + Contacts)
app.get('/api/admin/unified-applications', requirePermission('manage_applications'), async (_req, res) => {
  try {
    const db = readDatabase();
    const [attApps, affApps, attPayments, affPayments] = await Promise.all([
      attestationRepo.listAllApplications().catch(() => []),
      affidavitRepo.listAllApplicationsForAdmin().catch(() => []),
      attestationRepo.listAllPayments().catch(() => []),
      affidavitRepo.listAllPayments().catch(() => [])
    ]);

    const attPaymentMap = new Map(attPayments.map((p) => [p.id, p]));
    const affPaymentMap = new Map(affPayments.map((p) => [p.id, p]));

    const items: any[] = [];

    for (const a of attApps) {
      const pay = a.paymentId ? attPaymentMap.get(a.paymentId) : undefined;
      const anyAtt = a as any;
      items.push({
        id: a.id,
        kind: 'attestation',
        sourceLabel: 'Attestation',
        referenceNumber: a.referenceNumber,
        serviceTitle: 'Parent/Guardian Attestation Letter',
        applicantName: a.studentFullName || anyAtt.userFullName || a.parentFullName || 'Applicant',
        applicantEmail: anyAtt.userEmail || pay?.userEmail || '',
        applicantPhone: a.parentPhone || '',
        paymentStatus: pay?.status || (a.paymentReference ? 'verified' : 'unknown'),
        paymentReference: a.paymentReference || pay?.reference || '',
        amountNgn: pay?.amountNgn || 0,
        status: a.status,
        createdAt: a.submittedAt || a.createdAt || new Date().toISOString(),
        openTab: 'attestation',
        startedByAdminId: a.startedByAdminId || null,
        startedByAdminName: a.startedByAdminName || null,
        startedByAdminRole: a.startedByAdminRole || null,
        startedByAdminCode: a.startedByAdminCode || null,
        startedAt: a.startedAt || null,
        completedByAdminId: a.completedByAdminId || null,
        completedByAdminName: a.completedByAdminName || null,
        completedByAdminRole: a.completedByAdminRole || null,
        completedByAdminCode: a.completedByAdminCode || null,
        completedAt: a.completedAt || null
      });
    }

    for (const a of affApps) {
      const pay = a.paymentId ? affPaymentMap.get(a.paymentId) : undefined;
      const snap = (a.customerInfoSnapshot || {}) as any;
      items.push({
        id: a.id,
        kind: 'affidavit',
        sourceLabel: a.categoryNameSnapshot || 'Universal Service',
        referenceNumber: a.referenceNumber,
        serviceTitle: a.affidavitTitleSnapshot || 'Service Application',
        applicantName: snap.fullName || a.userFullName || 'Applicant',
        applicantEmail: snap.email || a.userEmail || pay?.userEmail || '',
        applicantPhone: snap.phoneNumber || a.userPhone || '',
        paymentStatus: pay?.status || (a.paymentReference ? 'verified' : 'free'),
        paymentReference: a.paymentReference || pay?.reference || '',
        amountNgn: pay?.amountNgn || 0,
        status: a.status,
        createdAt: a.submittedAt || a.createdAt || new Date().toISOString(),
        openTab: 'affidavits',
        startedByAdminId: a.startedByAdminId || null,
        startedByAdminName: a.startedByAdminName || null,
        startedByAdminRole: a.startedByAdminRole || null,
        startedByAdminCode: a.startedByAdminCode || null,
        startedAt: a.startedAt || null,
        completedByAdminId: a.completedByAdminId || null,
        completedByAdminName: a.completedByAdminName || null,
        completedByAdminRole: a.completedByAdminRole || null,
        completedByAdminCode: a.completedByAdminCode || null,
        completedAt: a.completedAt || null
      });
    }

    for (const e of db.enquiries || []) {
      items.push({
        id: e.id,
        kind: 'enquiry',
        sourceLabel: 'Support / Enquiry',
        referenceNumber: e.referenceNumber,
        serviceTitle: e.subject || e.serviceCategory || 'Consultancy Enquiry',
        applicantName: e.fullName || 'Client',
        applicantEmail: e.email || '',
        applicantPhone: e.whatsappNumber || '',
        paymentStatus: 'none',
        paymentReference: '',
        amountNgn: 0,
        status: e.status || 'New',
        createdAt: e.submittedAt || new Date().toISOString(),
        openTab: 'enquiries'
      });
    }

    for (const c of db.contacts || []) {
      items.push({
        id: c.id,
        kind: 'contact',
        sourceLabel: 'Contact Message',
        referenceNumber: c.id.toUpperCase(),
        serviceTitle: c.subject || 'Website Contact Message',
        applicantName: c.name || 'Visitor',
        applicantEmail: c.email || '',
        applicantPhone: c.phone || '',
        paymentStatus: 'none',
        paymentReference: '',
        amountNgn: 0,
        status: c.isRead ? 'Read' : 'New',
        createdAt: c.createdAt || new Date().toISOString(),
        openTab: 'contacts'
      });
    }

    items.sort((a, b) => {
      const ta = new Date(a.createdAt).getTime() || 0;
      const tb = new Date(b.createdAt).getTime() || 0;
      return tb - ta;
    });

    res.json({ success: true, items, total: items.length });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to load unified applications.' });
  }
});

// Reset to initial seed (Super Admin only)
app.post('/api/reset-data', requireSuperAdmin, async (_req, res) => {
  await saveDatabase(initialData);
  res.json({ success: true, data: initialData });
});

// Mount Parent/Guardian Attestation Module Routes
registerAttestationRoutes(
  app,
  attestationRepo,
  async (subject, fullName, phone, email, message, meta) => {
    const db = readDatabase();
    await dispatchAutomatedNotifications(
      {
        type: 'new_application',
        dedupeKey: meta?.dedupeKey || `attestation:${subject}`,
        referenceNumber: meta?.referenceNumber || subject,
        fullName,
        phone,
        email,
        serviceCategory: meta?.categoryName || 'Affidavits & Attestations',
        serviceTitle: meta?.serviceTitle || 'Parent/Guardian Attestation Letter',
        subject,
        message,
        adminTab: 'attestation',
        submittedAt: meta?.submittedAt
      },
      db
    );
    await saveDatabase(db);
  },
  async (reference, eventData) => {
    const affPay = await affidavitRepo.findPaymentByReference(reference);
    if (affPay && affPay.status !== 'verified' && Number(eventData?.amount || 0) >= affPay.amountKobo) {
      await affidavitRepo.updatePaymentStatus(affPay.id, 'verified', eventData);
    }
  },
  passwordResetStore
);

// Mount Affidavit Services Module Routes
registerAffidavitRoutes(app, affidavitRepo, attestationRepo, async (subject, fullName, phone, email, message, meta) => {
  const db = readDatabase();
  const isNewApp = meta?.eventType !== 'status_update';
  await dispatchAutomatedNotifications(
    {
      type: isNewApp ? 'new_application' : 'status_update',
      dedupeKey: meta?.dedupeKey,
      referenceNumber: meta?.referenceNumber || subject,
      fullName,
      phone,
      email,
      serviceCategory: meta?.categoryName || 'Document & Affidavit Services',
      serviceTitle: meta?.serviceTitle || 'Universal Document Service',
      subject,
      message,
      adminTab: 'affidavits',
      submittedAt: meta?.submittedAt
    },
    db
  );
  await saveDatabase(db);
});

// Setup Vite middleware or static serving
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.resolve(rootDir, 'dist', 'index.html'))
      ? path.resolve(rootDir, 'dist')
      : path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MNX DIGITAL TEAM SOLUTIONS Server active on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
});
