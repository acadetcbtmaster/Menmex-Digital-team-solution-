import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type pg from 'pg';

export interface PasswordResetTokenRecord {
  id: string;
  userId: string;
  email: string;
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

const LOCAL_FILE = path.resolve(process.cwd(), 'data', 'password_reset_tokens.json');
const MNX_STORE_KEY = 'password_reset_tokens';
const MAX_TOKENS_KEPT = 500;
const RETENTION_MS = 1000 * 60 * 60 * 24 * 7;

export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function mapRow(row: any): PasswordResetTokenRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    email: String(row.email),
    tokenHash: String(row.token_hash),
    expiresAt: row.expires_at instanceof Date ? row.expires_at.toISOString() : String(row.expires_at),
    usedAt: row.used_at ? (row.used_at instanceof Date ? row.used_at.toISOString() : String(row.used_at)) : null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at)
  };
}

function pruneRecords(list: PasswordResetTokenRecord[]): PasswordResetTokenRecord[] {
  const cutoff = Date.now() - RETENTION_MS;
  return list
    .filter((r) => {
      if (!r || !r.tokenHash) return false;
      const createdMs = new Date(r.createdAt || 0).getTime();
      return !Number.isFinite(createdMs) || createdMs >= cutoff;
    })
    .slice(0, MAX_TOKENS_KEPT);
}

function hashesEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(String(aHex || ''), 'utf-8');
  const b = Buffer.from(String(bHex || ''), 'utf-8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export class PasswordResetStore {
  private pool: pg.Pool | null;
  private localCache: PasswordResetTokenRecord[];
  private tableReady = false;
  private tokensTableDisabled = false;

  constructor(pool: pg.Pool | null) {
    this.pool = pool;
    this.localCache = this.readLocal();
  }

  public setPool(pool: pg.Pool | null): void {
    this.pool = pool;
    this.tableReady = false;
    this.tokensTableDisabled = false;
  }

  public async initialize(): Promise<void> {
    if (!this.pool || this.tokensTableDisabled) return;
    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS password_reset_tokens (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          email TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          expires_at TIMESTAMPTZ NOT NULL,
          used_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await this.pool
        .query('CREATE INDEX IF NOT EXISTS idx_password_reset_token_hash ON password_reset_tokens (token_hash)')
        .catch(() => {});
      await this.pool
        .query('CREATE INDEX IF NOT EXISTS idx_password_reset_user_id ON password_reset_tokens (user_id)')
        .catch(() => {});
      this.tableReady = true;
    } catch (err: any) {
      // Never fail startup or password resets if the dedicated table cannot be created —
      // transparently fall back to mnx_store (PostgreSQL JSONB) and local JSON.
      console.warn(
        '[PASSWORD_RESET] Dedicated table unavailable; using mnx_store/local fallback:',
        err?.code || err?.message || err
      );
      this.tableReady = false;
      this.tokensTableDisabled = true;
    }
  }

  private isPoolDead(err: any): boolean {
    const code = String(err?.code || '');
    const msg = String(err?.message || '');
    return (
      code === 'ENOTFOUND' ||
      code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT' ||
      code === '57P01' ||
      code === '08006' ||
      code === '08003' ||
      msg.includes('Cannot use a pool after calling end') ||
      msg.includes('Connection terminated unexpectedly')
    );
  }

  private async ensurePgTable(): Promise<void> {
    if (!this.pool || this.tableReady || this.tokensTableDisabled) return;
    await this.initialize();
  }

  private readLocal(): PasswordResetTokenRecord[] {
    try {
      const dir = path.dirname(LOCAL_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(LOCAL_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf-8'));
        if (Array.isArray(parsed)) return pruneRecords(parsed);
      }
    } catch (err) {
      console.warn('[PASSWORD_RESET] Could not read local store:', err);
    }
    return [];
  }

  private saveLocal(): void {
    try {
      const dir = path.dirname(LOCAL_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      this.localCache = pruneRecords(this.localCache);
      fs.writeFileSync(LOCAL_FILE, JSON.stringify(this.localCache, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[PASSWORD_RESET] Could not save local store:', err);
    }
  }

  private async readMnxStore(): Promise<PasswordResetTokenRecord[] | null> {
    if (!this.pool) return null;
    try {
      const res = await this.pool.query('SELECT data FROM mnx_store WHERE key = $1 LIMIT 1', [MNX_STORE_KEY]);
      const data = res.rows[0]?.data;
      if (Array.isArray(data)) return pruneRecords(data);
      return [];
    } catch (err: any) {
      console.warn('[PASSWORD_RESET] mnx_store read warning:', err?.code || err?.message || err);
      if (this.isPoolDead(err)) {
        this.pool = null;
      }
      return null;
    }
  }

  private async saveMnxStore(records: PasswordResetTokenRecord[]): Promise<boolean> {
    if (!this.pool) return false;
    try {
      const pruned = pruneRecords(records);
      await this.pool.query(
        `INSERT INTO mnx_store (key, data, updated_at)
         VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
         ON CONFLICT (key) DO UPDATE SET data = $2::jsonb, updated_at = CURRENT_TIMESTAMP`,
        [MNX_STORE_KEY, JSON.stringify(pruned)]
      );
      return true;
    } catch (err: any) {
      console.warn('[PASSWORD_RESET] mnx_store write warning:', err?.code || err?.message || err);
      if (this.isPoolDead(err)) {
        this.pool = null;
      }
      return false;
    }
  }

  public async createToken(params: {
    userId: string;
    email: string;
    ttlMinutes?: number;
  }): Promise<{ rawToken: string; expiresAt: string; expiresMinutes: number }> {
    const expiresMinutes = Math.max(5, Math.min(120, Number(params.ttlMinutes) || 30));
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + expiresMinutes * 60 * 1000).toISOString();
    const rec: PasswordResetTokenRecord = {
      id: `prt-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      userId: String(params.userId),
      email: String(params.email || '').trim().toLowerCase(),
      tokenHash,
      expiresAt,
      usedAt: null,
      createdAt: now.toISOString()
    };

    // Always keep local cache consistent as final safety net
    await this.invalidateOpenTokensForUser(rec.userId);

    // 1) Preferred: dedicated PostgreSQL table `password_reset_tokens`
    if (this.pool && !this.tokensTableDisabled) {
      await this.ensurePgTable();
      if (this.pool && !this.tokensTableDisabled) {
        try {
          await this.pool.query(
            `INSERT INTO password_reset_tokens (id, user_id, email, token_hash, expires_at, used_at, created_at)
             VALUES ($1, $2, $3, $4, $5, NULL, $6)`,
            [rec.id, rec.userId, rec.email, rec.tokenHash, rec.expiresAt, rec.createdAt]
          );
          return { rawToken, expiresAt, expiresMinutes };
        } catch (err: any) {
          console.warn(
            '[PASSWORD_RESET] Dedicated table insert failed; falling back to mnx_store/local:',
            err?.code || err?.message || err
          );
          if (this.isPoolDead(err)) {
            this.pool = null;
          } else {
            this.tokensTableDisabled = true;
          }
        }
      }
    }

    // 2) Durable fallback: existing PostgreSQL table `mnx_store` (key = 'password_reset_tokens')
    if (this.pool) {
      const existing = (await this.readMnxStore()) ?? [];
      const updated = existing.map((r) =>
        r.userId === rec.userId && !r.usedAt ? { ...r, usedAt: now.toISOString() } : r
      );
      updated.unshift(rec);
      const saved = await this.saveMnxStore(updated);
      if (saved) {
        return { rawToken, expiresAt, expiresMinutes };
      }
    }

    // 3) Local JSON fallback (dev / offline mode)
    this.localCache.unshift(rec);
    this.saveLocal();
    return { rawToken, expiresAt, expiresMinutes };
  }

  public async invalidateOpenTokensForUser(userId: string): Promise<void> {
    const cleanUserId = String(userId);
    const nowIso = new Date().toISOString();

    // Dedicated table
    if (this.pool && !this.tokensTableDisabled) {
      await this.ensurePgTable();
      if (this.pool && !this.tokensTableDisabled) {
        try {
          await this.pool.query(
            'UPDATE password_reset_tokens SET used_at = $2 WHERE user_id = $1 AND used_at IS NULL',
            [cleanUserId, nowIso]
          );
        } catch (err: any) {
          console.warn(
            '[PASSWORD_RESET] Dedicated table invalidate warning:',
            err?.code || err?.message || err
          );
          if (this.isPoolDead(err)) {
            this.pool = null;
          } else {
            this.tokensTableDisabled = true;
          }
        }
      }
    }

    // mnx_store fallback (clear any open tokens there too)
    if (this.pool) {
      const existing = await this.readMnxStore();
      if (existing && existing.length > 0) {
        let changed = false;
        const updated = existing.map((r) => {
          if (r.userId === cleanUserId && !r.usedAt) {
            changed = true;
            return { ...r, usedAt: nowIso };
          }
          return r;
        });
        if (changed) {
          await this.saveMnxStore(updated);
        }
      }
    }

    // Local JSON fallback
    let changedLocal = false;
    for (const r of this.localCache) {
      if (r.userId === cleanUserId && !r.usedAt) {
        r.usedAt = nowIso;
        changedLocal = true;
      }
    }
    if (changedLocal) this.saveLocal();
  }

  public async consumeValidToken(rawToken: string): Promise<PasswordResetTokenRecord | null> {
    const clean = String(rawToken || '').trim();
    if (!clean || clean.length < 32) return null;
    const tokenHash = hashResetToken(clean);
    const nowIso = new Date().toISOString();

    // 1) Try dedicated PostgreSQL table
    if (this.pool && !this.tokensTableDisabled) {
      await this.ensurePgTable();
      if (this.pool && !this.tokensTableDisabled) {
        try {
          const res = await this.pool.query(
            `UPDATE password_reset_tokens
             SET used_at = $2
             WHERE token_hash = $1
               AND used_at IS NULL
               AND expires_at > NOW()
             RETURNING *`,
            [tokenHash, nowIso]
          );
          if (res.rows[0]) return mapRow(res.rows[0]);
        } catch (err: any) {
          console.warn(
            '[PASSWORD_RESET] Dedicated table consume warning:',
            err?.code || err?.message || err
          );
          if (this.isPoolDead(err)) {
            this.pool = null;
          } else {
            this.tokensTableDisabled = true;
          }
        }
      }
    }

    // 2) Try mnx_store (PostgreSQL JSONB fallback)
    if (this.pool) {
      const existing = await this.readMnxStore();
      if (existing && existing.length > 0) {
        const idx = existing.findIndex((r) => !r.usedAt && hashesEqual(r.tokenHash, tokenHash));
        if (idx !== -1) {
          const match = existing[idx];
          if (new Date(match.expiresAt).getTime() > Date.now()) {
            existing[idx] = { ...match, usedAt: nowIso };
            await this.saveMnxStore(existing);
            return match;
          }
          return null;
        }
      }
    }

    // 3) Try local JSON fallback
    const idx = this.localCache.findIndex((r) => !r.usedAt && hashesEqual(r.tokenHash, tokenHash));
    if (idx === -1) return null;
    const match = this.localCache[idx];
    if (new Date(match.expiresAt).getTime() <= Date.now()) {
      return null;
    }
    match.usedAt = nowIso;
    this.saveLocal();
    return match;
  }
}
