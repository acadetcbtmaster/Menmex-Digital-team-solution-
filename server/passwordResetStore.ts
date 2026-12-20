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

export class PasswordResetStore {
  private pool: pg.Pool | null;
  private localCache: PasswordResetTokenRecord[];

  constructor(pool: pg.Pool | null) {
    this.pool = pool;
    this.localCache = this.readLocal();
  }

  private tableReady = false;

  public setPool(pool: pg.Pool | null): void {
    this.pool = pool;
    this.tableReady = false;
  }

  public async initialize(): Promise<void> {
    if (!this.pool) return;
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
      await this.pool.query(
        'CREATE INDEX IF NOT EXISTS idx_password_reset_token_hash ON password_reset_tokens (token_hash)'
      ).catch(() => {});
      await this.pool.query(
        'CREATE INDEX IF NOT EXISTS idx_password_reset_user_id ON password_reset_tokens (user_id)'
      ).catch(() => {});
      this.tableReady = true;
    } catch (err: any) {
      console.warn('[PASSWORD_RESET] Init warning, falling back to local store:', err?.code || err?.message || err);
      this.pool = null;
      this.tableReady = false;
    }
  }

  private async ensurePgTable(): Promise<void> {
    if (!this.pool || this.tableReady) return;
    await this.initialize();
  }

  private readLocal(): PasswordResetTokenRecord[] {
    try {
      const dir = path.dirname(LOCAL_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(LOCAL_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf-8'));
        if (Array.isArray(parsed)) return parsed;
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
      // Prune old records to keep file small
      const cutoff = Date.now() - 1000 * 60 * 60 * 24 * 7;
      this.localCache = this.localCache
        .filter((r) => new Date(r.createdAt).getTime() >= cutoff)
        .slice(0, 500);
      fs.writeFileSync(LOCAL_FILE, JSON.stringify(this.localCache, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[PASSWORD_RESET] Could not save local store:', err);
    }
  }

  private handlePgFailure(err: any): void {
    const code = err?.code || '';
    const msg = String(err?.message || '');
    if (
      code === 'ENOTFOUND' ||
      code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT' ||
      code === '42P01' ||
      code === '57P01' ||
      code === '08006' ||
      code === '08003' ||
      msg.includes('Cannot use a pool after calling end') ||
      msg.includes('Connection terminated unexpectedly')
    ) {
      console.warn(`[PASSWORD_RESET] PostgreSQL unavailable (${code || 'pool error'}); using local fallback.`);
      this.pool = null;
      this.tableReady = false;
      return;
    }
    throw err;
  }

  public async createToken(params: {
    userId: string;
    email: string;
    ttlMinutes?: number;
  }): Promise<{ rawToken: string; expiresAt: string; expiresMinutes: number }> {
    const expiresMinutes = Math.max(5, Math.min(120, params.ttlMinutes ?? 30));
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + expiresMinutes * 60 * 1000).toISOString();
    const rec: PasswordResetTokenRecord = {
      id: `prt-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      userId: params.userId,
      email: params.email.trim().toLowerCase(),
      tokenHash,
      expiresAt,
      usedAt: null,
      createdAt: now.toISOString()
    };

    await this.ensurePgTable();

    // Invalidate any previously issued unused tokens for this user
    await this.invalidateOpenTokensForUser(params.userId);

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO password_reset_tokens (id, user_id, email, token_hash, expires_at, used_at, created_at)
           VALUES ($1, $2, $3, $4, $5, NULL, $6)`,
          [rec.id, rec.userId, rec.email, rec.tokenHash, rec.expiresAt, rec.createdAt]
        );
        return { rawToken, expiresAt, expiresMinutes };
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    this.localCache.unshift(rec);
    this.saveLocal();
    return { rawToken, expiresAt, expiresMinutes };
  }

  public async invalidateOpenTokensForUser(userId: string): Promise<void> {
    const nowIso = new Date().toISOString();
    if (this.pool) {
      try {
        await this.pool.query(
          'UPDATE password_reset_tokens SET used_at = $2 WHERE user_id = $1 AND used_at IS NULL',
          [userId, nowIso]
        );
        return;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    let changed = false;
    for (const r of this.localCache) {
      if (r.userId === userId && !r.usedAt) {
        r.usedAt = nowIso;
        changed = true;
      }
    }
    if (changed) this.saveLocal();
  }

  public async consumeValidToken(rawToken: string): Promise<PasswordResetTokenRecord | null> {
    const clean = String(rawToken || '').trim();
    if (!clean || clean.length < 32) return null;
    const tokenHash = hashResetToken(clean);
    const nowIso = new Date().toISOString();

    await this.ensurePgTable();

    if (this.pool) {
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
        return res.rows[0] ? mapRow(res.rows[0]) : null;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.localCache.findIndex((r) => {
      if (r.usedAt) return false;
      const a = Buffer.from(r.tokenHash, 'utf-8');
      const b = Buffer.from(tokenHash, 'utf-8');
      if (a.length !== b.length) return false;
      return crypto.timingSafeEqual(a, b);
    });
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
