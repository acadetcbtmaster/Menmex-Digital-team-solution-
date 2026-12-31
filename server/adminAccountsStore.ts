import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type pg from 'pg';
import {
  ALL_ADMIN_PERMISSIONS,
  normalizePermissions,
  type AdminAccountPublic,
  type AdminPermission
} from '../src/types/adminAuth.ts';

export interface AdminAccountRecord extends AdminAccountPublic {
  passwordHash: string;
}

const LOCAL_FILE = path.resolve(process.cwd(), 'data', 'admin_accounts.json');

function toPublic(rec: AdminAccountRecord): AdminAccountPublic {
  const { passwordHash: _pw, ...safe } = rec;
  return safe;
}

export function normalizeAdminCode(raw: string | null | undefined): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

function mapRow(row: any): AdminAccountRecord {
  return {
    id: String(row.id),
    adminCode: row.admin_code ? String(row.admin_code).trim().toUpperCase() : undefined,
    fullName: String(row.full_name || ''),
    username: String(row.username || ''),
    email: String(row.email || ''),
    passwordHash: String(row.password_hash || ''),
    roleLabel: String(row.role_label || 'Administrator'),
    isSuperAdmin: Boolean(row.is_super_admin),
    permissions: row.is_super_admin
      ? [...ALL_ADMIN_PERMISSIONS]
      : normalizePermissions(Array.isArray(row.permissions) ? row.permissions : []),
    isActive: row.is_active !== false,
    lastLoginAt: row.last_login_at instanceof Date ? row.last_login_at.toISOString() : (row.last_login_at || null),
    createdBy: row.created_by || null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at || ''),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at || '')
  };
}

export class AdminAccountsStore {
  private pool: pg.Pool | null;
  private localCache: AdminAccountRecord[];

  constructor(pool: pg.Pool | null) {
    this.pool = pool;
    this.localCache = this.readLocal();
  }

  public setPool(pool: pg.Pool | null): void {
    this.pool = pool;
  }

  private readLocal(): AdminAccountRecord[] {
    try {
      const dir = path.dirname(LOCAL_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(LOCAL_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf-8'));
        if (Array.isArray(parsed)) {
          return parsed.map((item) => ({
            ...item,
            permissions: item.isSuperAdmin
              ? [...ALL_ADMIN_PERMISSIONS]
              : normalizePermissions(item.permissions)
          }));
        }
      }
    } catch (err) {
      console.warn('[ADMIN_ACCOUNTS] Failed to read local store:', err);
    }
    return [];
  }

  private saveLocal(): void {
    try {
      const dir = path.dirname(LOCAL_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(LOCAL_FILE, JSON.stringify(this.localCache, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[ADMIN_ACCOUNTS] Failed to save local store:', err);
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
      msg.includes('Cannot use a pool after calling end')
    ) {
      console.warn(`[ADMIN_ACCOUNTS] PostgreSQL unavailable (${code || 'pool ended'}); using local fallback.`);
      this.pool = null;
      return;
    }
    throw err;
  }

  public async initialize(): Promise<void> {
    if (!this.pool) return;
    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS admin_accounts (
          id TEXT PRIMARY KEY,
          admin_code TEXT,
          full_name TEXT NOT NULL,
          username TEXT NOT NULL UNIQUE,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role_label TEXT NOT NULL DEFAULT 'Administrator',
          is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
          permissions JSONB NOT NULL DEFAULT '["view_overview"]'::jsonb,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          last_login_at TIMESTAMPTZ,
          created_by TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await this.pool.query(
        'ALTER TABLE admin_accounts ADD COLUMN IF NOT EXISTS admin_code TEXT;'
      ).catch(() => {});
      await this.pool.query(
        'CREATE INDEX IF NOT EXISTS idx_admin_accounts_email_lower ON admin_accounts (LOWER(email))'
      ).catch(() => {});
      await this.pool.query(
        'CREATE INDEX IF NOT EXISTS idx_admin_accounts_username_lower ON admin_accounts (LOWER(username))'
      ).catch(() => {});
      await this.pool.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_accounts_code_upper ON admin_accounts (UPPER(admin_code)) WHERE admin_code IS NOT NULL AND admin_code <> \'\''
      ).catch(() => {});

      // Backfill any legacy admin records missing a unique code
      const existingRows = await this.pool.query('SELECT id, admin_code, is_super_admin FROM admin_accounts ORDER BY created_at ASC');
      const used = new Set<string>(['SA-001']);
      for (const r of existingRows.rows) {
        const c = normalizeAdminCode(r.admin_code);
        if (c) used.add(c);
      }
      let nextSeq = 1;
      for (const r of existingRows.rows) {
        if (!normalizeAdminCode(r.admin_code)) {
          let candidate = r.is_super_admin ? 'SA-001' : '';
          if (!candidate) {
            while (used.has(`ADM-${String(nextSeq).padStart(3, '0')}`)) nextSeq++;
            candidate = `ADM-${String(nextSeq).padStart(3, '0')}`;
            nextSeq++;
          }
          used.add(candidate);
          await this.pool.query('UPDATE admin_accounts SET admin_code = $2 WHERE id = $1', [r.id, candidate]).catch(() => {});
        }
      }
    } catch (err: any) {
      console.warn('[ADMIN_ACCOUNTS] Init warning, falling back to local store:', err?.code || err?.message || err);
      this.pool = null;
    }

    // Backfill local cache too
    this.ensureLocalAdminCodes();
  }

  private ensureLocalAdminCodes(): void {
    let changed = false;
    const used = new Set<string>(['SA-001']);
    for (const acc of this.localCache) {
      const c = normalizeAdminCode(acc.adminCode);
      if (c) used.add(c);
    }
    let nextSeq = 1;
    for (const acc of this.localCache) {
      if (!normalizeAdminCode(acc.adminCode)) {
        let candidate = acc.isSuperAdmin ? 'SA-001' : '';
        if (!candidate) {
          while (used.has(`ADM-${String(nextSeq).padStart(3, '0')}`)) nextSeq++;
          candidate = `ADM-${String(nextSeq).padStart(3, '0')}`;
          nextSeq++;
        }
        acc.adminCode = candidate;
        used.add(candidate);
        changed = true;
      }
    }
    if (changed) this.saveLocal();
  }

  public async generateNextAdminCode(): Promise<string> {
    const existing = await this.listAll();
    const used = new Set<string>(['SA-001']);
    for (const acc of existing) {
      const c = normalizeAdminCode(acc.adminCode);
      if (c) used.add(c);
    }
    let seq = 1;
    while (used.has(`ADM-${String(seq).padStart(3, '0')}`)) {
      seq++;
    }
    return `ADM-${String(seq).padStart(3, '0')}`;
  }

  public async ensureAdminCode(id: string, currentCode: string | null | undefined, isSuperAdmin: boolean): Promise<string> {
    const normalized = normalizeAdminCode(currentCode);
    if (normalized) return normalized;
    const assigned = isSuperAdmin ? 'SA-001' : await this.generateNextAdminCode();
    try {
      await this.update(id, { adminCode: assigned });
    } catch {
      // Return generated code even if persistence temporarily fails
    }
    return assigned;
  }

  public async findByCode(adminCode: string): Promise<AdminAccountRecord | null> {
    const clean = normalizeAdminCode(adminCode);
    if (!clean) return null;
    if (this.pool) {
      try {
        const res = await this.pool.query(
          'SELECT * FROM admin_accounts WHERE UPPER(admin_code) = $1 LIMIT 1',
          [clean]
        );
        return res.rows[0] ? mapRow(res.rows[0]) : null;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return this.localCache.find((a) => normalizeAdminCode(a.adminCode) === clean) || null;
  }

  public async listAll(): Promise<AdminAccountPublic[]> {
    if (this.pool) {
      try {
        const res = await this.pool.query('SELECT * FROM admin_accounts ORDER BY created_at DESC');
        return res.rows.map((r) => toPublic(mapRow(r)));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return [...this.localCache]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .map(toPublic);
  }

  public async findById(id: string): Promise<AdminAccountRecord | null> {
    if (this.pool) {
      try {
        const res = await this.pool.query('SELECT * FROM admin_accounts WHERE id = $1 LIMIT 1', [id]);
        return res.rows[0] ? mapRow(res.rows[0]) : null;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return this.localCache.find((a) => a.id === id) || null;
  }

  public async findByIdentifier(identifier: string): Promise<AdminAccountRecord | null> {
    const clean = identifier.trim().toLowerCase();
    if (!clean) return null;
    if (this.pool) {
      try {
        const res = await this.pool.query(
          'SELECT * FROM admin_accounts WHERE LOWER(email) = $1 OR LOWER(username) = $1 LIMIT 1',
          [clean]
        );
        return res.rows[0] ? mapRow(res.rows[0]) : null;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return (
      this.localCache.find(
        (a) => a.email.toLowerCase() === clean || a.username.toLowerCase() === clean
      ) || null
    );
  }

  public async create(params: {
    adminCode?: string;
    fullName: string;
    username: string;
    email: string;
    passwordHash: string;
    roleLabel: string;
    permissions: AdminPermission[];
    isActive?: boolean;
    createdBy?: string;
  }): Promise<AdminAccountPublic> {
    const now = new Date().toISOString();
    const resolvedCode = normalizeAdminCode(params.adminCode) || (await this.generateNextAdminCode());
    const record: AdminAccountRecord = {
      id: `adm-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      adminCode: resolvedCode,
      fullName: params.fullName.trim(),
      username: params.username.trim().toLowerCase(),
      email: params.email.trim().toLowerCase(),
      passwordHash: params.passwordHash,
      roleLabel: params.roleLabel.trim() || 'Administrator',
      isSuperAdmin: false,
      permissions: normalizePermissions(params.permissions),
      isActive: params.isActive !== false,
      lastLoginAt: null,
      createdBy: params.createdBy || 'admin',
      createdAt: now,
      updatedAt: now
    };

    if (this.pool) {
      try {
        const res = await this.pool.query(
          `INSERT INTO admin_accounts (
            id, admin_code, full_name, username, email, password_hash, role_label, is_super_admin,
            permissions, is_active, last_login_at, created_by, created_at, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,FALSE,$8::jsonb,$9,NULL,$10,$11,$12)
          RETURNING *`,
          [
            record.id,
            record.adminCode,
            record.fullName,
            record.username,
            record.email,
            record.passwordHash,
            record.roleLabel,
            JSON.stringify(record.permissions),
            record.isActive,
            record.createdBy,
            record.createdAt,
            record.updatedAt
          ]
        );
        return toPublic(mapRow(res.rows[0]));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    this.localCache.unshift(record);
    this.saveLocal();
    return toPublic(record);
  }

  public async update(
    id: string,
    updates: Partial<{
      adminCode: string;
      fullName: string;
      username: string;
      email: string;
      passwordHash: string;
      roleLabel: string;
      permissions: AdminPermission[];
      isActive: boolean;
    }>
  ): Promise<AdminAccountPublic | null> {
    const existing = await this.findById(id);
    if (!existing) return null;
    const now = new Date().toISOString();

    const nextCode =
      updates.adminCode !== undefined
        ? normalizeAdminCode(updates.adminCode) || existing.adminCode || (await this.generateNextAdminCode())
        : existing.adminCode || (await this.generateNextAdminCode());

    const next: AdminAccountRecord = {
      ...existing,
      adminCode: nextCode,
      fullName: updates.fullName !== undefined ? updates.fullName.trim() : existing.fullName,
      username: updates.username !== undefined ? updates.username.trim().toLowerCase() : existing.username,
      email: updates.email !== undefined ? updates.email.trim().toLowerCase() : existing.email,
      passwordHash: updates.passwordHash !== undefined ? updates.passwordHash : existing.passwordHash,
      roleLabel: updates.roleLabel !== undefined ? updates.roleLabel.trim() || 'Administrator' : existing.roleLabel,
      permissions:
        existing.isSuperAdmin
          ? [...ALL_ADMIN_PERMISSIONS]
          : updates.permissions !== undefined
          ? normalizePermissions(updates.permissions)
          : existing.permissions,
      isActive:
        existing.isSuperAdmin
          ? true
          : updates.isActive !== undefined
          ? Boolean(updates.isActive)
          : existing.isActive,
      updatedAt: now
    };

    if (this.pool) {
      try {
        const res = await this.pool.query(
          `UPDATE admin_accounts SET
            admin_code = $2,
            full_name = $3,
            username = $4,
            email = $5,
            password_hash = $6,
            role_label = $7,
            permissions = $8::jsonb,
            is_active = $9,
            updated_at = $10
          WHERE id = $1
          RETURNING *`,
          [
            id,
            next.adminCode,
            next.fullName,
            next.username,
            next.email,
            next.passwordHash,
            next.roleLabel,
            JSON.stringify(next.permissions),
            next.isActive,
            now
          ]
        );
        return res.rows[0] ? toPublic(mapRow(res.rows[0])) : null;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.localCache.findIndex((a) => a.id === id);
    if (idx !== -1) {
      this.localCache[idx] = next;
      this.saveLocal();
    }
    return toPublic(next);
  }

  public async touchLastLogin(id: string): Promise<void> {
    const now = new Date().toISOString();
    if (this.pool) {
      try {
        await this.pool.query('UPDATE admin_accounts SET last_login_at = $2 WHERE id = $1', [id, now]);
        return;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    const idx = this.localCache.findIndex((a) => a.id === id);
    if (idx !== -1) {
      this.localCache[idx].lastLoginAt = now;
      this.saveLocal();
    }
  }

  public async remove(id: string): Promise<boolean> {
    const existing = await this.findById(id);
    if (!existing || existing.isSuperAdmin) return false;

    if (this.pool) {
      try {
        const res = await this.pool.query('DELETE FROM admin_accounts WHERE id = $1 AND is_super_admin = FALSE', [id]);
        return (res.rowCount || 0) > 0;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const before = this.localCache.length;
    this.localCache = this.localCache.filter((a) => a.id !== id);
    if (this.localCache.length !== before) {
      this.saveLocal();
      return true;
    }
    return false;
  }
}
