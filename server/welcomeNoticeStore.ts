import fs from 'fs';
import path from 'path';
import type pg from 'pg';
import type {
  WelcomeNoticeContent,
  WelcomeNoticePublicPayload,
  WelcomeNoticeRecord
} from '../src/types/welcomeNotice.ts';
import {
  DEFAULT_WELCOME_NOTICE_CONTENT,
  cloneWelcomeNoticeContent,
  sanitizeWelcomeNoticeContent
} from '../src/utils/welcomeNotice.ts';

const LOCAL_FILE = path.resolve(process.cwd(), 'data', 'welcome_notice.json');
const ROW_ID = 'default';

function buildSeedRecord(): WelcomeNoticeRecord {
  const now = new Date().toISOString();
  const base = cloneWelcomeNoticeContent(DEFAULT_WELCOME_NOTICE_CONTENT);
  return {
    draft: cloneWelcomeNoticeContent(base),
    published: cloneWelcomeNoticeContent(base),
    publishedVersion: 1,
    draftUpdatedAt: now,
    draftUpdatedBy: 'System Default',
    publishedAt: now,
    publishedBy: 'System Default',
    updatedAt: now
  };
}

function normalizeRecord(raw: any): WelcomeNoticeRecord {
  if (!raw || typeof raw !== 'object') {
    return buildSeedRecord();
  }
  const now = new Date().toISOString();
  const published = sanitizeWelcomeNoticeContent(raw.published, DEFAULT_WELCOME_NOTICE_CONTENT);
  const draft = sanitizeWelcomeNoticeContent(raw.draft, published);
  const publishedVersion =
    typeof raw.publishedVersion === 'number' && Number.isFinite(raw.publishedVersion) && raw.publishedVersion >= 1
      ? Math.floor(raw.publishedVersion)
      : 1;
  const draftUpdatedBy = typeof raw.draftUpdatedBy === 'string' ? raw.draftUpdatedBy : null;
  const publishedBy = typeof raw.publishedBy === 'string' ? raw.publishedBy : 'System Default';

  // Non-destructive default update: only untouched initial seed switches to every_visit
  const isUntouchedSeed =
    publishedVersion === 1 &&
    publishedBy === 'System Default' &&
    draftUpdatedBy === 'System Default';

  if (isUntouchedSeed && published.displayFrequency === 'once_per_version') {
    published.displayFrequency = 'every_visit';
  }
  if (isUntouchedSeed && draft.displayFrequency === 'once_per_version') {
    draft.displayFrequency = 'every_visit';
  }

  return {
    draft,
    published,
    publishedVersion,
    draftUpdatedAt: typeof raw.draftUpdatedAt === 'string' ? raw.draftUpdatedAt : null,
    draftUpdatedBy,
    publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : now,
    publishedBy,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now
  };
}

export class WelcomeNoticeStore {
  private pool: pg.Pool | null;
  private localCache: WelcomeNoticeRecord;

  constructor(pool: pg.Pool | null) {
    this.pool = pool;
    this.localCache = this.readLocal();
  }

  public setPool(pool: pg.Pool | null): void {
    this.pool = pool;
  }

  private readLocal(): WelcomeNoticeRecord {
    try {
      const dir = path.dirname(LOCAL_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(LOCAL_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf-8'));
        return normalizeRecord(parsed);
      }
    } catch (err) {
      console.warn('[WELCOME_NOTICE] Failed to read local store:', err);
    }
    const seed = buildSeedRecord();
    this.localCache = seed;
    this.saveLocal();
    return seed;
  }

  private saveLocal(): void {
    try {
      const dir = path.dirname(LOCAL_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(LOCAL_FILE, JSON.stringify(this.localCache, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[WELCOME_NOTICE] Failed to save local store:', err);
    }
  }

  private handlePgFailure(err: any): void {
    const code = err?.code || '';
    const msg = String(err?.message || '');
    if (
      code === 'ENOTFOUND' ||
      code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT' ||
      code === 'EAI_AGAIN' ||
      msg.includes('Cannot use a pool after calling end')
    ) {
      console.warn(`[WELCOME_NOTICE] PostgreSQL unavailable (${code || 'pool ended'}); using local fallback.`);
      this.pool = null;
      return;
    }
    throw err;
  }

  public async initialize(): Promise<void> {
    if (!this.pool) return;
    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS welcome_notice_config (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      const existing = await this.pool.query(
        'SELECT data FROM welcome_notice_config WHERE id = $1 LIMIT 1',
        [ROW_ID]
      );

      if (existing.rows.length > 0 && existing.rows[0].data) {
        this.localCache = normalizeRecord(existing.rows[0].data);
        this.saveLocal();
        console.log('[WELCOME_NOTICE] Loaded welcome notice configuration from Cloud PostgreSQL.');
      } else {
        const seed = buildSeedRecord();
        await this.pool.query(
          'INSERT INTO welcome_notice_config (id, data, updated_at) VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP) ON CONFLICT (id) DO NOTHING',
          [ROW_ID, JSON.stringify(seed)]
        );
        this.localCache = seed;
        this.saveLocal();
        console.log('[WELCOME_NOTICE] Seeded default welcome notice in Cloud PostgreSQL.');
      }
    } catch (err: any) {
      this.handlePgFailure(err);
    }
  }

  private async persist(record: WelcomeNoticeRecord): Promise<WelcomeNoticeRecord> {
    this.localCache = record;
    this.saveLocal();

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO welcome_notice_config (id, data, updated_at)
           VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
           ON CONFLICT (id) DO UPDATE
           SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP`,
          [ROW_ID, JSON.stringify(record)]
        );
      } catch (err: any) {
        this.handlePgFailure(err);
      }
    }
    return record;
  }

  public async getRecord(): Promise<WelcomeNoticeRecord> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          'SELECT data FROM welcome_notice_config WHERE id = $1 LIMIT 1',
          [ROW_ID]
        );
        if (res.rows.length > 0 && res.rows[0].data) {
          this.localCache = normalizeRecord(res.rows[0].data);
          return this.localCache;
        }
      } catch (err: any) {
        this.handlePgFailure(err);
      }
    }
    return this.localCache;
  }

  public async getPublicNotice(): Promise<WelcomeNoticePublicPayload> {
    const rec = await this.getRecord();
    if (!rec.published.enabled) {
      return {
        enabled: false,
        publishedVersion: rec.publishedVersion,
        publishedAt: rec.publishedAt,
        notice: null
      };
    }
    return {
      enabled: true,
      publishedVersion: rec.publishedVersion,
      publishedAt: rec.publishedAt,
      notice: rec.published
    };
  }

  public async saveDraft(input: unknown, adminName: string): Promise<WelcomeNoticeRecord> {
    const current = await this.getRecord();
    const sanitizedDraft = sanitizeWelcomeNoticeContent(input, current.draft);
    const now = new Date().toISOString();
    const next: WelcomeNoticeRecord = {
      ...current,
      draft: sanitizedDraft,
      draftUpdatedAt: now,
      draftUpdatedBy: adminName || 'Administrator',
      updatedAt: now
    };
    return this.persist(next);
  }

  public async publishNotice(input: unknown, adminName: string): Promise<WelcomeNoticeRecord> {
    const current = await this.getRecord();
    const source = input && typeof input === 'object' ? input : current.draft;
    const sanitized = sanitizeWelcomeNoticeContent(source, current.published);
    const now = new Date().toISOString();
    const next: WelcomeNoticeRecord = {
      ...current,
      draft: cloneWelcomeNoticeContent(sanitized),
      published: cloneWelcomeNoticeContent(sanitized),
      publishedVersion: current.publishedVersion + 1,
      draftUpdatedAt: now,
      draftUpdatedBy: adminName || 'Administrator',
      publishedAt: now,
      publishedBy: adminName || 'Administrator',
      updatedAt: now
    };
    return this.persist(next);
  }

  public async setEnabledLive(enabled: boolean, adminName: string): Promise<WelcomeNoticeRecord> {
    const current = await this.getRecord();
    const now = new Date().toISOString();
    const next: WelcomeNoticeRecord = {
      ...current,
      draft: {
        ...current.draft,
        enabled
      },
      published: {
        ...current.published,
        enabled
      },
      draftUpdatedAt: now,
      draftUpdatedBy: adminName || 'Administrator',
      updatedAt: now
    };
    return this.persist(next);
  }
}
