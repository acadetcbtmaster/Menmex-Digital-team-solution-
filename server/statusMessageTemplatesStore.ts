import fs from 'fs';
import path from 'path';
import type pg from 'pg';
import {
  DEFAULT_STATUS_MESSAGE_TEMPLATES,
  sanitizeStatusMessageTemplates,
  type StatusMessageTemplate
} from '../src/types/statusMessages.ts';

const LOCAL_FILE = path.resolve(process.cwd(), 'data', 'status_message_templates.json');
const ROW_ID = 'default';

export class StatusMessageTemplatesStore {
  private pool: pg.Pool | null;
  private localCache: StatusMessageTemplate[];

  constructor(pool: pg.Pool | null) {
    this.pool = pool;
    this.localCache = this.readLocal();
  }

  public setPool(pool: pg.Pool | null): void {
    this.pool = pool;
  }

  private readLocal(): StatusMessageTemplate[] {
    try {
      const dir = path.dirname(LOCAL_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(LOCAL_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf-8'));
        return sanitizeStatusMessageTemplates(parsed);
      }
    } catch (err) {
      console.warn('[STATUS_MESSAGES] Failed to read local store:', err);
    }
    const defaults = DEFAULT_STATUS_MESSAGE_TEMPLATES.map((t) => ({ ...t }));
    this.localCache = defaults;
    this.saveLocal();
    return defaults;
  }

  private saveLocal(): void {
    try {
      const dir = path.dirname(LOCAL_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(LOCAL_FILE, JSON.stringify(this.localCache, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[STATUS_MESSAGES] Failed to save local store:', err);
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
      code === '42P01' ||
      msg.includes('Cannot use a pool after calling end')
    ) {
      console.warn(`[STATUS_MESSAGES] PostgreSQL unavailable (${code || 'pool ended'}); using local fallback.`);
      this.pool = null;
      return;
    }
    throw err;
  }

  public async initialize(): Promise<void> {
    if (!this.pool) return;
    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS status_message_templates (
          id TEXT PRIMARY KEY,
          templates JSONB NOT NULL,
          updated_by TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      const existing = await this.pool.query(
        'SELECT templates FROM status_message_templates WHERE id = $1 LIMIT 1',
        [ROW_ID]
      );
      if (!existing.rows[0]) {
        const seed = sanitizeStatusMessageTemplates(this.localCache);
        await this.pool.query(
          `INSERT INTO status_message_templates (id, templates, updated_by, updated_at)
           VALUES ($1, $2::jsonb, $3, CURRENT_TIMESTAMP)
           ON CONFLICT (id) DO NOTHING`,
          [ROW_ID, JSON.stringify(seed), 'System Default']
        );
      }
    } catch (err: any) {
      console.warn('[STATUS_MESSAGES] Init warning, falling back to local store:', err?.code || err?.message || err);
      this.pool = null;
    }
  }

  public async getTemplates(): Promise<StatusMessageTemplate[]> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          'SELECT templates FROM status_message_templates WHERE id = $1 LIMIT 1',
          [ROW_ID]
        );
        if (res.rows[0]?.templates) {
          return sanitizeStatusMessageTemplates(res.rows[0].templates);
        }
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return sanitizeStatusMessageTemplates(this.localCache);
  }

  public async saveTemplates(
    rawTemplates: unknown,
    updatedBy: string
  ): Promise<StatusMessageTemplate[]> {
    const now = new Date().toISOString();
    const cleaned = sanitizeStatusMessageTemplates(rawTemplates).map((t) => ({
      ...t,
      updatedAt: now
    }));

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO status_message_templates (id, templates, updated_by, updated_at)
           VALUES ($1, $2::jsonb, $3, CURRENT_TIMESTAMP)
           ON CONFLICT (id) DO UPDATE SET
             templates = EXCLUDED.templates,
             updated_by = EXCLUDED.updated_by,
             updated_at = CURRENT_TIMESTAMP`,
          [ROW_ID, JSON.stringify(cleaned), updatedBy || 'Administrator']
        );
        this.localCache = cleaned;
        this.saveLocal();
        return cleaned;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    this.localCache = cleaned;
    this.saveLocal();
    return cleaned;
  }

  public async resetDefaults(updatedBy: string): Promise<StatusMessageTemplate[]> {
    return this.saveTemplates(DEFAULT_STATUS_MESSAGE_TEMPLATES, updatedBy);
  }
}
