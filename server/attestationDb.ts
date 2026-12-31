import fs from 'fs';
import path from 'path';
import type pg from 'pg';
import {
  AttestationApplicationRecord,
  AttestationServiceConfig,
  AttestationTemplateRecord,
  ApplicationAuditLogRecord,
  ApplicationReviewRecord,
  DocumentCategoryRecord,
  GeneratedDocumentRecord,
  GeneratedDocumentSummary,
  ServicePaymentRecord,
  UserProfileRecord
} from '../src/types/attestation.ts';

interface LocalAttestationStore {
  userProfiles: UserProfileRecord[];
  documentCategories: DocumentCategoryRecord[];
  services: AttestationServiceConfig[];
  servicePayments: ServicePaymentRecord[];
  applications: AttestationApplicationRecord[];
  templates: AttestationTemplateRecord[];
  reviews: ApplicationReviewRecord[];
  generatedDocuments: GeneratedDocumentRecord[];
  auditLogs: ApplicationAuditLogRecord[];
}

const DEFAULT_CATEGORIES: DocumentCategoryRecord[] = [
  {
    id: 'cat-affidavits-attestations',
    slug: 'affidavits-attestations',
    title: 'AFFIDAVITS & ATTESTATIONS',
    description:
      'Access different affidavit and attestation services for your personal, educational and administrative needs.',
    iconName: 'FileCheck2',
    sortOrder: 1,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'cat-academic-clearance-documents',
    slug: 'academic-clearance-documents',
    title: 'ACADEMIC & CLEARANCE DOCUMENTS',
    description:
      'Official academic, civil registration, clearance, and personal identification document processing services.',
    iconName: 'GraduationCap',
    sortOrder: 2,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

const DEFAULT_SERVICE: AttestationServiceConfig = {
  id: 'svc-attestation-01',
  slug: 'parent-guardian-attestation',
  categoryId: 'cat-affidavits-attestations',
  title: 'Parent/Guardian Attestation Letter',
  description:
    'Official, professionally formatted Parent/Guardian Attestation Letter for university, polytechnic, college of education, scholarship, and institutional documentation across Nigeria and abroad.',
  requirements: [
    'Registered student account with verified email and active phone number',
    'Complete institutional recipient details (Institution Name, Recipient Designation such as The Registrar, Address, City, State)',
    'Student full name and official Registration / Matriculation / UTME number',
    'Parent or Guardian full name, relationship (Biological Father, Biological Mother, or Guardian), phone number, and residential address',
    'Successful online processing fee confirmation before unlocking the form'
  ],
  processingInfo:
    'Estimated processing time is approximately 5 minutes after submission. Every submitted application undergoes automatic validation followed by mandatory human administrator verification before the official A4 PDF is unlocked for download.',
  estimatedMinutes: 5,
  feeNgn: 5000,
  currency: 'NGN',
  iconName: 'FileText',
  availabilityStatus: 'available',
  sortOrder: 1,
  isActive: true,
  whatsappContactEnabled: true,
  whatsappContactRequired: false,
  autoApproveEnabled: false,
  autoApproveDelayMinutes: 2,
  updatedAt: new Date().toISOString()
};

const DEFAULT_DOCUMENT_SERVICES: AttestationServiceConfig[] = [
  DEFAULT_SERVICE,
  {
    id: 'svc-doc-age-02',
    slug: 'declaration-of-age-affidavit',
    categoryId: 'cat-affidavits-attestations',
    title: 'Declaration of Age Affidavit',
    description:
      'Sworn statutory declaration of date and place of birth for academic admission, NYSC, and official clearance.',
    requirements: [],
    processingInfo: 'This document service is currently being configured by MenMex administrators.',
    estimatedMinutes: 10,
    feeNgn: 0,
    currency: 'NGN',
    iconName: 'CalendarCheck',
    availabilityStatus: 'coming_soon',
    sortOrder: 2,
    isActive: true,
    updatedAt: new Date().toISOString()
  },
  {
    id: 'svc-doc-name-03',
    slug: 'change-of-name-affidavit',
    categoryId: 'cat-affidavits-attestations',
    title: 'Change of Name Affidavit',
    description:
      'Official affidavit supporting formal name correction, rearrangement, or update across institutional records.',
    requirements: [],
    processingInfo: 'This document service is currently being configured by MenMex administrators.',
    estimatedMinutes: 10,
    feeNgn: 0,
    currency: 'NGN',
    iconName: 'BadgeCheck',
    availabilityStatus: 'coming_soon',
    sortOrder: 3,
    isActive: true,
    updatedAt: new Date().toISOString()
  },
  {
    id: 'svc-doc-rel-04',
    slug: 'proof-of-relationship-attestation',
    categoryId: 'cat-affidavits-attestations',
    title: 'Proof of Relationship Attestation',
    description:
      'Formal attestation confirming family, next-of-kin, or sponsorship relationship for scholarships and administrative checks.',
    requirements: [],
    processingInfo: 'This document service is currently being configured by MenMex administrators.',
    estimatedMinutes: 10,
    feeNgn: 0,
    currency: 'NGN',
    iconName: 'Users',
    availabilityStatus: 'coming_soon',
    sortOrder: 4,
    isActive: true,
    updatedAt: new Date().toISOString()
  },
  {
    id: 'svc-doc-other-05',
    slug: 'other-attestation-letters',
    categoryId: 'cat-affidavits-attestations',
    title: 'Other Attestation Letters',
    description:
      'Custom institutional, sponsorship, or personal attestation letters processed upon administrative configuration.',
    requirements: [],
    processingInfo: 'This document service is currently being configured by MenMex administrators.',
    estimatedMinutes: 15,
    feeNgn: 0,
    currency: 'NGN',
    iconName: 'Files',
    availabilityStatus: 'coming_soon',
    sortOrder: 5,
    isActive: true,
    updatedAt: new Date().toISOString()
  }
];

const DEFAULT_TEMPLATE: AttestationTemplateRecord = {
  id: 'tpl-attestation-v1',
  templateKey: 'parent-guardian-v1',
  title: 'Official Parent/Guardian Attestation Letter',
  bannerTopText: 'PARENT/GUARDIAN ATTESTATION LETTER',
  bannerSecondText: 'LETTER OF PARENT/GUARDIAN ATTESTATION',
  paragraphOne:
    'I, [PARENT/GUARDIAN FULL NAME], being the [RELATIONSHIP] of [STUDENT FULL NAME], with Registration Number [REGISTRATION NUMBER], hereby solemnly attest that the information and personal particulars provided by my child/ward to the institution are true, accurate and correct to the best of my knowledge and belief.',
  paragraphTwo:
    'I further affirm that I acknowledge and accept responsibility for the authenticity of the information supplied and undertake to provide any necessary clarification or supporting documentation if required by the institution.',
  paragraphThree:
    'I make this attestation voluntarily and in good faith for official documentation and administrative purposes.',
  closingText: 'Thank you for your consideration.',
  updatedAt: new Date().toISOString()
};

const LOCAL_FILE = path.resolve(process.cwd(), 'data', 'attestation_db.json');

function mergeServicesWithDefaults(existingServices: AttestationServiceConfig[], isFresh: boolean): AttestationServiceConfig[] {
  const normalized: AttestationServiceConfig[] = existingServices.map((svc) => ({
    ...svc,
    categoryId: svc.categoryId || 'cat-affidavits-attestations',
    iconName: svc.iconName || 'FileText',
    availabilityStatus: svc.availabilityStatus || 'available',
    sortOrder: typeof svc.sortOrder === 'number' ? svc.sortOrder : 1
  }));
  const existingSlugs = new Set(normalized.map((s) => s.slug));
  const seedList = isFresh ? DEFAULT_DOCUMENT_SERVICES : [DEFAULT_SERVICE];
  for (const defSvc of seedList) {
    if (!existingSlugs.has(defSvc.slug)) {
      normalized.push(defSvc);
    }
  }
  return normalized.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
}

function readLocalFile(): LocalAttestationStore {
  try {
    if (fs.existsSync(LOCAL_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf-8'));
      const hasServices = Array.isArray(parsed.services) && parsed.services.length > 0;
      const existingServices = hasServices
        ? parsed.services
        : [...DEFAULT_DOCUMENT_SERVICES];
      return {
        userProfiles: Array.isArray(parsed.userProfiles) ? parsed.userProfiles : [],
        documentCategories: (() => {
          const existingCats: DocumentCategoryRecord[] =
            Array.isArray(parsed.documentCategories) && parsed.documentCategories.length > 0
              ? [...parsed.documentCategories]
              : [...DEFAULT_CATEGORIES];
          const hasAcademicClearance = existingCats.some(
            (c) =>
              c.id === 'cat-academic-clearance-documents' ||
              c.slug === 'academic-clearance-documents' ||
              /academic\s*&?\s*clearance/i.test(c.title || '')
          );
          if (!hasAcademicClearance) {
            existingCats.push(DEFAULT_CATEGORIES[1]);
          }
          return existingCats;
        })(),
        services: mergeServicesWithDefaults(existingServices, !hasServices),
        servicePayments: Array.isArray(parsed.servicePayments) ? parsed.servicePayments : [],
        applications: Array.isArray(parsed.applications) ? parsed.applications : [],
        templates:
          Array.isArray(parsed.templates) && parsed.templates.length > 0
            ? parsed.templates
            : [DEFAULT_TEMPLATE],
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
        generatedDocuments: Array.isArray(parsed.generatedDocuments) ? parsed.generatedDocuments : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : []
      };
    }
  } catch (err) {
    console.error('[ATTESTATION DB] Error reading local fallback file:', err);
  }
  return {
    userProfiles: [],
    documentCategories: [...DEFAULT_CATEGORIES],
    services: [...DEFAULT_DOCUMENT_SERVICES],
    servicePayments: [],
    applications: [],
    templates: [DEFAULT_TEMPLATE],
    reviews: [],
    generatedDocuments: [],
    auditLogs: []
  };
}

function writeLocalFile(store: LocalAttestationStore): void {
  try {
    const dir = path.dirname(LOCAL_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(LOCAL_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.error('[ATTESTATION DB] Error saving local fallback file:', err);
  }
}

export class AttestationRepository {
  private pgPool: pg.Pool | null;
  private localStore: LocalAttestationStore;

  constructor(pgPool: pg.Pool | null) {
    this.pgPool = pgPool;
    this.localStore = readLocalFile();
  }

  public isPostgresActive(): boolean {
    return Boolean(this.pgPool);
  }

  public setPool(pool: pg.Pool | null): void {
    this.pgPool = pool;
    if (!this.pgPool) {
      writeLocalFile(this.localStore);
    }
  }

  public async initialize(): Promise<void> {
    if (!this.pgPool) {
      writeLocalFile(this.localStore);
      console.log('[ATTESTATION DB] Local JSON store ready at data/attestation_db.json');
      return;
    }

    try {
      const migrationPath = path.resolve(process.cwd(), 'migrations', '001_attestation_module.sql');
      const sql = fs.readFileSync(migrationPath, 'utf-8');
      await this.pgPool.query(sql);

      // Non-destructive seed for default document categories
      for (const cat of DEFAULT_CATEGORIES) {
        await this.pgPool.query(
          `INSERT INTO document_categories (id, slug, title, description, icon_name, sort_order, is_active, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           ON CONFLICT (slug) DO NOTHING`,
          [cat.id, cat.slug, cat.title, cat.description, cat.iconName, cat.sortOrder, cat.isActive]
        );
      }

      // Non-destructive seed for document services (only seed optional defaults on empty services table)
      const existingServiceCountRes = await this.pgPool.query('SELECT COUNT(*)::int AS cnt FROM services');
      const isFreshServicesTable = Number(existingServiceCountRes.rows[0]?.cnt || 0) === 0;
      const servicesToSeed = isFreshServicesTable ? DEFAULT_DOCUMENT_SERVICES : [DEFAULT_SERVICE];
      for (const svc of servicesToSeed) {
        await this.pgPool.query(
          `INSERT INTO services (
            id, slug, category_id, title, description, requirements, processing_info,
            estimated_minutes, fee_ngn, currency, icon_name, availability_status, sort_order, is_active, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13, $14, CURRENT_TIMESTAMP)
          ON CONFLICT (slug) DO NOTHING`,
          [
            svc.id,
            svc.slug,
            svc.categoryId || 'cat-affidavits-attestations',
            svc.title,
            svc.description,
            JSON.stringify(svc.requirements),
            svc.processingInfo,
            svc.estimatedMinutes,
            svc.feeNgn,
            svc.currency,
            svc.iconName || 'FileText',
            svc.availabilityStatus || 'available',
            svc.sortOrder ?? 1,
            svc.isActive
          ]
        );
      }

      // Ensure legacy parent-guardian-attestation row has category & availability populated cleanly
      await this.pgPool.query(
        `UPDATE services
         SET category_id = COALESCE(category_id, 'cat-affidavits-attestations'),
             availability_status = COALESCE(availability_status, 'available'),
             icon_name = COALESCE(icon_name, 'FileText'),
             sort_order = COALESCE(sort_order, 1)
         WHERE slug = 'parent-guardian-attestation'`
      );

      // Non-destructive seed for default template
      await this.pgPool.query(
        `INSERT INTO attestation_templates (id, template_key, title, banner_top_text, banner_second_text, paragraph_one, paragraph_two, paragraph_three, closing_text, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)
         ON CONFLICT (template_key) DO NOTHING`,
        [
          DEFAULT_TEMPLATE.id,
          DEFAULT_TEMPLATE.templateKey,
          DEFAULT_TEMPLATE.title,
          DEFAULT_TEMPLATE.bannerTopText,
          DEFAULT_TEMPLATE.bannerSecondText,
          DEFAULT_TEMPLATE.paragraphOne,
          DEFAULT_TEMPLATE.paragraphTwo,
          DEFAULT_TEMPLATE.paragraphThree,
          DEFAULT_TEMPLATE.closingText
        ]
      );

      // Self-healing schema extensions for WhatsApp Contact & Auto-Approve / Email Delivery
      await this.pgPool.query(`
        ALTER TABLE services
          ADD COLUMN IF NOT EXISTS whatsapp_contact_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          ADD COLUMN IF NOT EXISTS whatsapp_contact_required BOOLEAN NOT NULL DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS auto_approve_enabled BOOLEAN NOT NULL DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS auto_approve_delay_minutes INTEGER NOT NULL DEFAULT 2;
      `);
      await this.pgPool.query(`
        ALTER TABLE attestation_applications
          ADD COLUMN IF NOT EXISTS whatsapp_number TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS auto_approve_due_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS auto_approved BOOLEAN NOT NULL DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS auto_email_status TEXT,
          ADD COLUMN IF NOT EXISTS auto_email_sent_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS auto_email_recipient TEXT,
          ADD COLUMN IF NOT EXISTS auto_email_error TEXT,
          ADD COLUMN IF NOT EXISTS started_by_admin_id TEXT,
          ADD COLUMN IF NOT EXISTS started_by_admin_name TEXT,
          ADD COLUMN IF NOT EXISTS started_by_admin_role TEXT,
          ADD COLUMN IF NOT EXISTS started_by_admin_code TEXT,
          ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS completed_by_admin_id TEXT,
          ADD COLUMN IF NOT EXISTS completed_by_admin_name TEXT,
          ADD COLUMN IF NOT EXISTS completed_by_admin_role TEXT,
          ADD COLUMN IF NOT EXISTS completed_by_admin_code TEXT,
          ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
      `);

      console.log('[ATTESTATION DB] PostgreSQL relational schema & seeds verified.');
    } catch (err: any) {
      console.warn(
        `[ATTESTATION DB] PostgreSQL unavailable (${err?.code || err?.message}), using local JSON store at data/attestation_db.json`
      );
      this.pgPool = null;
      writeLocalFile(this.localStore);
    }
  }

  // ==================== USER PROFILES ====================

  public async findUserByEmail(email: string): Promise<UserProfileRecord | null> {
    const cleanEmail = email.trim().toLowerCase();
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM user_profiles WHERE LOWER(email) = $1 LIMIT 1',
        [cleanEmail]
      );
      return res.rows[0] ? this.mapUser(res.rows[0]) : null;
    }
    return this.localStore.userProfiles.find(u => u.email.toLowerCase() === cleanEmail) || null;
  }

  public async findUserById(id: string): Promise<UserProfileRecord | null> {
    if (this.pgPool) {
      const res = await this.pgPool.query('SELECT * FROM user_profiles WHERE id = $1 LIMIT 1', [id]);
      return res.rows[0] ? this.mapUser(res.rows[0]) : null;
    }
    return this.localStore.userProfiles.find(u => u.id === id) || null;
  }

  public async findUserByVerificationToken(token: string): Promise<UserProfileRecord | null> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM user_profiles WHERE email_verification_token = $1 LIMIT 1',
        [token]
      );
      return res.rows[0] ? this.mapUser(res.rows[0]) : null;
    }
    return this.localStore.userProfiles.find(u => u.emailVerificationToken === token) || null;
  }

  public async createUser(user: UserProfileRecord): Promise<UserProfileRecord> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `INSERT INTO user_profiles (
          id, full_name, email, phone_number, password_hash, email_verified, email_verification_token, profile_photo_url, role, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *`,
        [
          user.id,
          user.fullName,
          user.email.toLowerCase(),
          user.phoneNumber,
          user.passwordHash || '',
          user.emailVerified,
          user.emailVerificationToken || null,
          user.profilePhotoUrl || '',
          user.role,
          user.createdAt,
          user.updatedAt
        ]
      );
      return this.mapUser(res.rows[0]);
    }
    this.localStore.userProfiles.unshift(user);
    writeLocalFile(this.localStore);
    return user;
  }

  public async updateUserProfile(
    id: string,
    updates: Partial<Pick<UserProfileRecord, 'fullName' | 'email' | 'phoneNumber' | 'profilePhotoUrl' | 'emailVerified' | 'emailVerificationToken'>>
  ): Promise<UserProfileRecord | null> {
    const now = new Date().toISOString();
    const normalizedEmail = updates.email !== undefined ? updates.email.trim().toLowerCase() : undefined;
    if (this.pgPool) {
      const existing = await this.findUserById(id);
      if (!existing) return null;
      const res = await this.pgPool.query(
        `UPDATE user_profiles SET
          full_name = $2,
          email = $3,
          phone_number = $4,
          profile_photo_url = $5,
          email_verified = $6,
          email_verification_token = $7,
          updated_at = $8
         WHERE id = $1
         RETURNING *`,
        [
          id,
          updates.fullName ?? existing.fullName,
          normalizedEmail ?? existing.email,
          updates.phoneNumber ?? existing.phoneNumber,
          updates.profilePhotoUrl !== undefined ? updates.profilePhotoUrl : existing.profilePhotoUrl || '',
          updates.emailVerified !== undefined ? updates.emailVerified : existing.emailVerified,
          updates.emailVerificationToken !== undefined
            ? updates.emailVerificationToken
            : existing.emailVerificationToken || null,
          now
        ]
      );
      return res.rows[0] ? this.mapUser(res.rows[0]) : null;
    }

    const idx = this.localStore.userProfiles.findIndex(u => u.id === id);
    if (idx === -1) return null;
    this.localStore.userProfiles[idx] = {
      ...this.localStore.userProfiles[idx],
      ...updates,
      ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
      updatedAt: now
    };
    writeLocalFile(this.localStore);
    return this.localStore.userProfiles[idx];
  }

  public async updateUserPassword(id: string, passwordHash: string): Promise<boolean> {
    const now = new Date().toISOString();
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'UPDATE user_profiles SET password_hash = $2, updated_at = $3 WHERE id = $1',
        [id, passwordHash, now]
      );
      return (res.rowCount || 0) > 0;
    }
    const idx = this.localStore.userProfiles.findIndex(u => u.id === id);
    if (idx === -1) return false;
    this.localStore.userProfiles[idx] = {
      ...this.localStore.userProfiles[idx],
      passwordHash,
      updatedAt: now
    };
    writeLocalFile(this.localStore);
    return true;
  }

  public async ensureCustomerUser(auth: {
    userId: string;
    role: 'student' | 'admin';
    name?: string;
    email?: string;
  }): Promise<UserProfileRecord | null> {
    const byId = await this.findUserById(auth.userId);
    if (byId) return byId;

    const cleanEmail = (auth.email || '').trim().toLowerCase();
    if (auth.role === 'student' && cleanEmail) {
      const byEmail = await this.findUserByEmail(cleanEmail);
      if (byEmail) return byEmail;
      return null;
    }

    if (auth.role === 'admin') {
      const now = new Date().toISOString();
      const emailCollision = cleanEmail ? await this.findUserByEmail(cleanEmail) : null;
      const safeDbEmail =
        cleanEmail && !emailCollision ? cleanEmail : `${auth.userId.replace(/[^a-zA-Z0-9_-]/g, '_')}@menmex.internal`;

      const adminProfile: UserProfileRecord = {
        id: auth.userId,
        fullName: (auth.name || 'Isaiah (MNX)').trim(),
        email: safeDbEmail,
        phoneNumber: '07053157243',
        passwordHash: '',
        emailVerified: true,
        emailVerificationToken: null,
        profilePhotoUrl: '',
        role: 'admin',
        createdAt: now,
        updatedAt: now
      };

      if (this.pgPool) {
        await this.pgPool.query(
          `INSERT INTO user_profiles (
            id, full_name, email, phone_number, password_hash, email_verified, email_verification_token, profile_photo_url, role, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
          ON CONFLICT (id) DO NOTHING`,
          [
            adminProfile.id,
            adminProfile.fullName,
            adminProfile.email,
            adminProfile.phoneNumber,
            '',
            true,
            null,
            '',
            'admin',
            now,
            now
          ]
        );
        return (await this.findUserById(auth.userId)) || adminProfile;
      }

      this.localStore.userProfiles.push(adminProfile);
      writeLocalFile(this.localStore);
      return adminProfile;
    }

    return null;
  }

  public async listUsers(includeAdmins = false): Promise<UserProfileRecord[]> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        includeAdmins
          ? 'SELECT * FROM user_profiles ORDER BY created_at DESC'
          : "SELECT * FROM user_profiles WHERE role = 'student' ORDER BY created_at DESC"
      );
      return res.rows.map(r => this.mapUser(r));
    }
    return [...this.localStore.userProfiles]
      .filter(u => includeAdmins || u.role === 'student')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  // ==================== DOCUMENT CATEGORIES & SERVICES CATALOG ====================

  public async listDocumentCategories(includeInactive = false): Promise<DocumentCategoryRecord[]> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        includeInactive
          ? 'SELECT * FROM document_categories ORDER BY sort_order ASC, created_at ASC'
          : 'SELECT * FROM document_categories WHERE is_active = TRUE ORDER BY sort_order ASC, created_at ASC'
      );
      return res.rows.map(r => this.mapCategory(r));
    }
    return [...this.localStore.documentCategories]
      .filter(c => includeInactive || c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public async createDocumentCategory(cat: DocumentCategoryRecord): Promise<DocumentCategoryRecord> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `INSERT INTO document_categories (id, slug, title, description, icon_name, sort_order, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          cat.id,
          cat.slug,
          cat.title,
          cat.description,
          cat.iconName,
          cat.sortOrder,
          cat.isActive,
          cat.createdAt,
          cat.updatedAt
        ]
      );
      return this.mapCategory(res.rows[0]);
    }
    this.localStore.documentCategories.push(cat);
    writeLocalFile(this.localStore);
    return cat;
  }

  public async updateDocumentCategory(
    id: string,
    updates: Partial<Pick<DocumentCategoryRecord, 'title' | 'description' | 'iconName' | 'sortOrder' | 'isActive'>>
  ): Promise<DocumentCategoryRecord | null> {
    const now = new Date().toISOString();
    if (this.pgPool) {
      const existingRes = await this.pgPool.query('SELECT * FROM document_categories WHERE id = $1 LIMIT 1', [id]);
      if (!existingRes.rows[0]) return null;
      const existing = this.mapCategory(existingRes.rows[0]);
      const res = await this.pgPool.query(
        `UPDATE document_categories SET
          title = $2,
          description = $3,
          icon_name = $4,
          sort_order = $5,
          is_active = $6,
          updated_at = $7
         WHERE id = $1
         RETURNING *`,
        [
          id,
          updates.title ?? existing.title,
          updates.description ?? existing.description,
          updates.iconName ?? existing.iconName,
          updates.sortOrder !== undefined ? updates.sortOrder : existing.sortOrder,
          updates.isActive !== undefined ? updates.isActive : existing.isActive,
          now
        ]
      );
      return res.rows[0] ? this.mapCategory(res.rows[0]) : null;
    }
    const idx = this.localStore.documentCategories.findIndex(c => c.id === id);
    if (idx === -1) return null;
    this.localStore.documentCategories[idx] = {
      ...this.localStore.documentCategories[idx],
      ...updates,
      updatedAt: now
    };
    writeLocalFile(this.localStore);
    return this.localStore.documentCategories[idx];
  }

  public async listDocumentServices(includeInactive = false): Promise<AttestationServiceConfig[]> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        includeInactive
          ? 'SELECT * FROM services ORDER BY sort_order ASC, title ASC'
          : 'SELECT * FROM services WHERE is_active = TRUE ORDER BY sort_order ASC, title ASC'
      );
      return res.rows.map(r => this.mapService(r));
    }
    return [...this.localStore.services]
      .filter(s => includeInactive || s.isActive)
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }

  public async createDocumentService(service: AttestationServiceConfig): Promise<AttestationServiceConfig> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `INSERT INTO services (
          id, slug, category_id, title, description, requirements, processing_info,
          estimated_minutes, fee_ngn, currency, icon_name, availability_status, sort_order, is_active, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        RETURNING *`,
        [
          service.id,
          service.slug,
          service.categoryId || 'cat-affidavits-attestations',
          service.title,
          service.description,
          JSON.stringify(service.requirements || []),
          service.processingInfo || '',
          service.estimatedMinutes || 5,
          service.feeNgn || 0,
          service.currency || 'NGN',
          service.iconName || 'FileText',
          service.availabilityStatus || 'coming_soon',
          service.sortOrder ?? 10,
          service.isActive,
          service.updatedAt
        ]
      );
      return this.mapService(res.rows[0]);
    }
    this.localStore.services.push(service);
    writeLocalFile(this.localStore);
    return service;
  }

  public async updateDocumentService(
    id: string,
    updates: Partial<
      Pick<
        AttestationServiceConfig,
        | 'categoryId'
        | 'title'
        | 'description'
        | 'requirements'
        | 'processingInfo'
        | 'estimatedMinutes'
        | 'feeNgn'
        | 'iconName'
        | 'availabilityStatus'
        | 'sortOrder'
        | 'isActive'
      >
    >
  ): Promise<AttestationServiceConfig | null> {
    const now = new Date().toISOString();
    if (this.pgPool) {
      const existingRes = await this.pgPool.query('SELECT * FROM services WHERE id = $1 LIMIT 1', [id]);
      if (!existingRes.rows[0]) return null;
      const existing = this.mapService(existingRes.rows[0]);
      const next: AttestationServiceConfig = {
        ...existing,
        ...updates,
        updatedAt: now
      };
      const res = await this.pgPool.query(
        `UPDATE services SET
          category_id = $2,
          title = $3,
          description = $4,
          requirements = $5::jsonb,
          processing_info = $6,
          estimated_minutes = $7,
          fee_ngn = $8,
          icon_name = $9,
          availability_status = $10,
          sort_order = $11,
          is_active = $12,
          updated_at = $13
         WHERE id = $1
         RETURNING *`,
        [
          id,
          next.categoryId || 'cat-affidavits-attestations',
          next.title,
          next.description,
          JSON.stringify(next.requirements || []),
          next.processingInfo,
          next.estimatedMinutes,
          next.feeNgn,
          next.iconName || 'FileText',
          next.availabilityStatus || 'available',
          next.sortOrder ?? 1,
          next.isActive,
          now
        ]
      );
      return res.rows[0] ? this.mapService(res.rows[0]) : null;
    }

    const idx = this.localStore.services.findIndex(s => s.id === id);
    if (idx === -1) return null;
    this.localStore.services[idx] = {
      ...this.localStore.services[idx],
      ...updates,
      updatedAt: now
    };
    writeLocalFile(this.localStore);
    return this.localStore.services[idx];
  }

  public async deleteDocumentService(id: string): Promise<{ deleted: boolean; code?: string; message: string }> {
    if (this.pgPool) {
      const svcRes = await this.pgPool.query('SELECT * FROM services WHERE id = $1 LIMIT 1', [id]);
      if (!svcRes.rows[0]) {
        return { deleted: false, code: 'NOT_FOUND', message: 'Document service not found.' };
      }
      const svc = this.mapService(svcRes.rows[0]);
      if (svc.slug === 'parent-guardian-attestation') {
        return {
          deleted: false,
          code: 'PROTECTED',
          message: 'Core Parent/Guardian Attestation service cannot be deleted.'
        };
      }
      const refPay = await this.pgPool.query('SELECT COUNT(*)::int AS cnt FROM service_payments WHERE service_id = $1', [id]);
      const refApp = await this.pgPool.query('SELECT COUNT(*)::int AS cnt FROM attestation_applications WHERE service_id = $1', [id]);
      if (Number(refPay.rows[0]?.cnt || 0) > 0 || Number(refApp.rows[0]?.cnt || 0) > 0) {
        return {
          deleted: false,
          code: 'IN_USE',
          message: 'This service has linked payments or applications. Mark it Unavailable instead.'
        };
      }
      await this.pgPool.query('DELETE FROM services WHERE id = $1', [id]);
      return { deleted: true, message: `"${svc.title}" deleted successfully.` };
    }

    const svc = this.localStore.services.find(s => s.id === id);
    if (!svc) {
      return { deleted: false, code: 'NOT_FOUND', message: 'Document service not found.' };
    }
    if (svc.slug === 'parent-guardian-attestation') {
      return {
        deleted: false,
        code: 'PROTECTED',
        message: 'Core Parent/Guardian Attestation service cannot be deleted.'
      };
    }
    const inUse =
      this.localStore.servicePayments.some(p => p.serviceId === id) ||
      this.localStore.applications.some(a => a.serviceId === id);
    if (inUse) {
      return {
        deleted: false,
        code: 'IN_USE',
        message: 'This service has linked payments or applications. Mark it Unavailable instead.'
      };
    }
    this.localStore.services = this.localStore.services.filter(s => s.id !== id);
    writeLocalFile(this.localStore);
    return { deleted: true, message: `"${svc.title}" deleted successfully.` };
  }

  public async deleteDocumentCategory(id: string): Promise<{ deleted: boolean; code?: string; message: string; deletedServicesCount?: number }> {
    if (this.pgPool) {
      const catRes = await this.pgPool.query('SELECT * FROM document_categories WHERE id = $1 LIMIT 1', [id]);
      if (!catRes.rows[0]) {
        return { deleted: false, code: 'NOT_FOUND', message: 'Document category not found.' };
      }
      const cat = this.mapCategory(catRes.rows[0]);
      if (cat.id === 'cat-affidavits-attestations' || cat.slug === 'affidavits-attestations') {
        return {
          deleted: false,
          code: 'PROTECTED',
          message: 'Core default category cannot be deleted. You may edit or hide it instead.'
        };
      }
      const childRes = await this.pgPool.query('SELECT * FROM services WHERE category_id = $1', [id]);
      const children = childRes.rows.map(r => this.mapService(r));
      if (children.some(c => c.slug === 'parent-guardian-attestation')) {
        return {
          deleted: false,
          code: 'PROTECTED',
          message: 'Move Parent/Guardian Attestation out of this category before deleting it.'
        };
      }
      for (const child of children) {
        const refPay = await this.pgPool.query('SELECT COUNT(*)::int AS cnt FROM service_payments WHERE service_id = $1', [child.id]);
        const refApp = await this.pgPool.query('SELECT COUNT(*)::int AS cnt FROM attestation_applications WHERE service_id = $1', [child.id]);
        if (Number(refPay.rows[0]?.cnt || 0) > 0 || Number(refApp.rows[0]?.cnt || 0) > 0) {
          return {
            deleted: false,
            code: 'IN_USE',
            message: `Service "${child.title}" in this category has linked payments or applications.`
          };
        }
      }
      if (children.length > 0) {
        await this.pgPool.query('DELETE FROM services WHERE category_id = $1', [id]);
      }
      await this.pgPool.query('DELETE FROM document_categories WHERE id = $1', [id]);
      return {
        deleted: true,
        message: `Category "${cat.title}" deleted${children.length > 0 ? ` along with ${children.length} unused document service(s)` : ''}.`,
        deletedServicesCount: children.length
      };
    }

    const cat = this.localStore.documentCategories.find(c => c.id === id);
    if (!cat) {
      return { deleted: false, code: 'NOT_FOUND', message: 'Document category not found.' };
    }
    if (cat.id === 'cat-affidavits-attestations' || cat.slug === 'affidavits-attestations') {
      return {
        deleted: false,
        code: 'PROTECTED',
        message: 'Core default category cannot be deleted. You may edit or hide it instead.'
      };
    }
    const children = this.localStore.services.filter(s => (s.categoryId || 'cat-affidavits-attestations') === id);
    if (children.some(c => c.slug === 'parent-guardian-attestation')) {
      return {
        deleted: false,
        code: 'PROTECTED',
        message: 'Move Parent/Guardian Attestation out of this category before deleting it.'
      };
    }
    for (const child of children) {
      const inUse =
        this.localStore.servicePayments.some(p => p.serviceId === child.id) ||
        this.localStore.applications.some(a => a.serviceId === child.id);
      if (inUse) {
        return {
          deleted: false,
          code: 'IN_USE',
          message: `Service "${child.title}" in this category has linked payments or applications.`
        };
      }
    }
    const childIds = new Set(children.map(c => c.id));
    this.localStore.services = this.localStore.services.filter(s => !childIds.has(s.id));
    this.localStore.documentCategories = this.localStore.documentCategories.filter(c => c.id !== id);
    writeLocalFile(this.localStore);
    return {
      deleted: true,
      message: `Category "${cat.title}" deleted${children.length > 0 ? ` along with ${children.length} unused document service(s)` : ''}.`,
      deletedServicesCount: children.length
    };
  }

  public async getAttestationService(): Promise<AttestationServiceConfig> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM services WHERE slug = $1 LIMIT 1',
        ['parent-guardian-attestation']
      );
      if (res.rows[0]) return this.mapService(res.rows[0]);
      return DEFAULT_SERVICE;
    }
    return (
      this.localStore.services.find(s => s.slug === 'parent-guardian-attestation') ||
      DEFAULT_SERVICE
    );
  }

  public async updateAttestationService(
    updates: Partial<
      Pick<
        AttestationServiceConfig,
        | 'feeNgn'
        | 'description'
        | 'processingInfo'
        | 'estimatedMinutes'
        | 'isActive'
        | 'requirements'
        | 'whatsappContactEnabled'
        | 'whatsappContactRequired'
        | 'autoApproveEnabled'
        | 'autoApproveDelayMinutes'
      >
    >
  ): Promise<AttestationServiceConfig> {
    const existing = await this.getAttestationService();
    const now = new Date().toISOString();
    const next: AttestationServiceConfig = {
      ...existing,
      ...updates,
      whatsappContactEnabled:
        updates.whatsappContactEnabled !== undefined
          ? Boolean(updates.whatsappContactEnabled)
          : (existing.whatsappContactEnabled ?? true),
      whatsappContactRequired:
        updates.whatsappContactRequired !== undefined
          ? Boolean(updates.whatsappContactRequired)
          : Boolean(existing.whatsappContactRequired),
      autoApproveEnabled:
        updates.autoApproveEnabled !== undefined
          ? Boolean(updates.autoApproveEnabled)
          : Boolean(existing.autoApproveEnabled),
      autoApproveDelayMinutes:
        updates.autoApproveDelayMinutes !== undefined
          ? Math.max(0, Math.min(1440, Math.round(Number(updates.autoApproveDelayMinutes))))
          : Math.max(0, Math.min(1440, Math.round(Number(existing.autoApproveDelayMinutes ?? 2)))),
      updatedAt: now
    };

    if (this.pgPool) {
      const res = await this.pgPool.query(
        `UPDATE services SET
          description = $2,
          requirements = $3::jsonb,
          processing_info = $4,
          estimated_minutes = $5,
          fee_ngn = $6,
          is_active = $7,
          whatsapp_contact_enabled = $8,
          whatsapp_contact_required = $9,
          auto_approve_enabled = $10,
          auto_approve_delay_minutes = $11,
          updated_at = $12
         WHERE slug = $1
         RETURNING *`,
        [
          'parent-guardian-attestation',
          next.description,
          JSON.stringify(next.requirements),
          next.processingInfo,
          next.estimatedMinutes,
          next.feeNgn,
          next.isActive,
          next.whatsappContactEnabled ?? true,
          Boolean(next.whatsappContactRequired),
          Boolean(next.autoApproveEnabled),
          next.autoApproveDelayMinutes ?? 2,
          now
        ]
      );
      return res.rows[0] ? this.mapService(res.rows[0]) : next;
    }

    const idx = this.localStore.services.findIndex(s => s.slug === 'parent-guardian-attestation');
    if (idx === -1) {
      this.localStore.services.push(next);
    } else {
      this.localStore.services[idx] = next;
    }
    writeLocalFile(this.localStore);
    return next;
  }

  public async getDefaultTemplate(): Promise<AttestationTemplateRecord> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM attestation_templates WHERE template_key = $1 LIMIT 1',
        ['parent-guardian-v1']
      );
      if (res.rows[0]) return this.mapTemplate(res.rows[0]);
    }
    return this.localStore.templates[0] || DEFAULT_TEMPLATE;
  }

  // ==================== PAYMENTS ====================

  public async createPayment(payment: ServicePaymentRecord): Promise<ServicePaymentRecord> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `INSERT INTO service_payments (
          id, user_id, service_id, reference, gateway, amount_kobo, amount_ngn, currency, status, gateway_response, verified_at, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12)
        RETURNING *`,
        [
          payment.id,
          payment.userId,
          payment.serviceId,
          payment.reference,
          payment.gateway,
          payment.amountKobo,
          payment.amountNgn,
          payment.currency,
          payment.status,
          payment.gatewayResponse ? JSON.stringify(payment.gatewayResponse) : null,
          payment.verifiedAt || null,
          payment.createdAt
        ]
      );
      return this.mapPayment(res.rows[0]);
    }
    this.localStore.servicePayments.unshift(payment);
    writeLocalFile(this.localStore);
    return payment;
  }

  public async findPaymentByReference(reference: string): Promise<ServicePaymentRecord | null> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM service_payments WHERE reference = $1 LIMIT 1',
        [reference]
      );
      return res.rows[0] ? this.mapPayment(res.rows[0]) : null;
    }
    return this.localStore.servicePayments.find(p => p.reference === reference) || null;
  }

  public async findPaymentById(id: string): Promise<ServicePaymentRecord | null> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM service_payments WHERE id = $1 LIMIT 1',
        [id]
      );
      return res.rows[0] ? this.mapPayment(res.rows[0]) : null;
    }
    return this.localStore.servicePayments.find(p => p.id === id) || null;
  }

  public async updatePaymentStatus(
    id: string,
    status: ServicePaymentRecord['status'],
    gatewayResponse?: Record<string, unknown>
  ): Promise<ServicePaymentRecord | null> {
    const verifiedAt = status === 'verified' ? new Date().toISOString() : null;
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `UPDATE service_payments SET
          status = $2,
          gateway_response = COALESCE($3::jsonb, gateway_response),
          verified_at = COALESCE($4, verified_at)
         WHERE id = $1
         RETURNING *`,
        [id, status, gatewayResponse ? JSON.stringify(gatewayResponse) : null, verifiedAt]
      );
      return res.rows[0] ? this.mapPayment(res.rows[0]) : null;
    }

    const idx = this.localStore.servicePayments.findIndex(p => p.id === id);
    if (idx === -1) return null;
    this.localStore.servicePayments[idx] = {
      ...this.localStore.servicePayments[idx],
      status,
      gatewayResponse: gatewayResponse || this.localStore.servicePayments[idx].gatewayResponse,
      verifiedAt: verifiedAt || this.localStore.servicePayments[idx].verifiedAt
    };
    writeLocalFile(this.localStore);
    return this.localStore.servicePayments[idx];
  }

  public async listPaymentsByUser(userId: string): Promise<ServicePaymentRecord[]> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM service_payments WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
      return res.rows.map(r => this.mapPayment(r));
    }
    return this.localStore.servicePayments
      .filter(p => p.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public async listAllPayments(): Promise<(ServicePaymentRecord & { userFullName?: string; userEmail?: string })[]> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `SELECT sp.*, up.full_name AS user_full_name, up.email AS user_email
         FROM service_payments sp
         LEFT JOIN user_profiles up ON sp.user_id = up.id
         ORDER BY sp.created_at DESC`
      );
      return res.rows.map(r => ({
        ...this.mapPayment(r),
        userFullName: r.user_full_name || '',
        userEmail: r.user_email || ''
      }));
    }
    return [...this.localStore.servicePayments]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(p => {
        const u = this.localStore.userProfiles.find(user => user.id === p.userId);
        return {
          ...p,
          userFullName: u?.fullName || '',
          userEmail: u?.email || ''
        };
      });
  }

  public async deletePayment(
    id: string,
    options?: { cascade?: boolean }
  ): Promise<{ deleted: boolean; code?: string; message: string; deletedAppRef?: string }> {
    const cascade = Boolean(options?.cascade);
    if (this.pgPool) {
      const existing = await this.findPaymentById(id);
      if (!existing) {
        return { deleted: false, code: 'NOT_FOUND', message: 'Payment record not found.' };
      }
      const linkedApp = await this.findApplicationByPaymentId(id);
      if (linkedApp) {
        if (!cascade) {
          return {
            deleted: false,
            code: 'LINKED',
            message: `Payment ${existing.reference} is linked to application ${linkedApp.referenceNumber}. Confirm cascade delete to remove both.`
          };
        }
        await this.pgPool.query('UPDATE application_audit_logs SET application_id = NULL WHERE application_id = $1', [linkedApp.id]);
        await this.pgPool.query('DELETE FROM application_reviews WHERE application_id = $1', [linkedApp.id]);
        await this.pgPool.query('DELETE FROM generated_documents WHERE application_id = $1', [linkedApp.id]);
        await this.pgPool.query('DELETE FROM attestation_applications WHERE id = $1', [linkedApp.id]);
      }
      await this.pgPool.query('DELETE FROM service_payments WHERE id = $1', [id]);
      return {
        deleted: true,
        deletedAppRef: linkedApp?.referenceNumber,
        message: linkedApp
          ? `Payment ${existing.reference} and linked application ${linkedApp.referenceNumber} deleted.`
          : `Payment ${existing.reference} deleted.`
      };
    }

    const existing = this.localStore.servicePayments.find(p => p.id === id);
    if (!existing) {
      return { deleted: false, code: 'NOT_FOUND', message: 'Payment record not found.' };
    }
    const linkedApp = this.localStore.applications.find(a => a.paymentId === id);
    if (linkedApp) {
      if (!cascade) {
        return {
          deleted: false,
          code: 'LINKED',
          message: `Payment ${existing.reference} is linked to application ${linkedApp.referenceNumber}. Confirm cascade delete to remove both.`
        };
      }
      this.localStore.applications = this.localStore.applications.filter(a => a.id !== linkedApp.id);
      this.localStore.generatedDocuments = this.localStore.generatedDocuments.filter(d => d.applicationId !== linkedApp.id);
      this.localStore.reviews = this.localStore.reviews.filter(r => r.applicationId !== linkedApp.id);
    }
    this.localStore.servicePayments = this.localStore.servicePayments.filter(p => p.id !== id);
    writeLocalFile(this.localStore);
    return {
      deleted: true,
      deletedAppRef: linkedApp?.referenceNumber,
      message: linkedApp
        ? `Payment ${existing.reference} and linked application ${linkedApp.referenceNumber} deleted.`
        : `Payment ${existing.reference} deleted.`
    };
  }

  public async deleteUser(id: string): Promise<{ deleted: boolean; code?: string; email?: string; message: string }> {
    const existing = await this.findUserById(id);
    if (!existing) {
      return { deleted: false, code: 'NOT_FOUND', message: 'User account not found.' };
    }
    if (existing.role === 'admin') {
      return { deleted: false, code: 'FORBIDDEN', message: 'Administrator accounts cannot be deleted.' };
    }

    if (this.pgPool) {
      // Nullify audit log refs
      await this.pgPool.query('UPDATE application_audit_logs SET user_id = NULL WHERE user_id = $1', [id]).catch(() => {});

      // Delete attestation child records & apps owned by this user
      const attApps = await this.pgPool.query('SELECT id FROM attestation_applications WHERE user_id = $1', [id]);
      for (const row of attApps.rows) {
        await this.pgPool.query('UPDATE application_audit_logs SET application_id = NULL WHERE application_id = $1', [row.id]).catch(() => {});
        await this.pgPool.query('DELETE FROM application_reviews WHERE application_id = $1', [row.id]).catch(() => {});
        await this.pgPool.query('DELETE FROM generated_documents WHERE application_id = $1', [row.id]).catch(() => {});
      }
      await this.pgPool.query('DELETE FROM attestation_applications WHERE user_id = $1', [id]);
      await this.pgPool.query('DELETE FROM service_payments WHERE user_id = $1', [id]);

      // Delete affidavit / universal service records owned by this user (if tables exist)
      await this.pgPool.query('DELETE FROM affidavit_manual_deliveries WHERE user_id = $1', [id]).catch(() => {});
      await this.pgPool.query('DELETE FROM affidavit_documents WHERE user_id = $1', [id]).catch(() => {});
      await this.pgPool.query('DELETE FROM affidavit_applications WHERE user_id = $1', [id]).catch(() => {});
      await this.pgPool.query('DELETE FROM affidavit_payments WHERE user_id = $1', [id]).catch(() => {});
      await this.pgPool.query('DELETE FROM customer_affidavit_profiles WHERE user_id = $1', [id]).catch(() => {});

      await this.pgPool.query('DELETE FROM user_profiles WHERE id = $1', [id]);
      return {
        deleted: true,
        email: existing.email,
        message: `User account ${existing.fullName || existing.email} deleted permanently.`
      };
    }

    const removedAppIds = new Set(this.localStore.applications.filter(a => a.userId === id).map(a => a.id));
    this.localStore.applications = this.localStore.applications.filter(a => a.userId !== id);
    this.localStore.generatedDocuments = this.localStore.generatedDocuments.filter(d => !removedAppIds.has(d.applicationId));
    this.localStore.reviews = this.localStore.reviews.filter(r => !removedAppIds.has(r.applicationId));
    this.localStore.servicePayments = this.localStore.servicePayments.filter(p => p.userId !== id);
    this.localStore.userProfiles = this.localStore.userProfiles.filter(u => u.id !== id);
    writeLocalFile(this.localStore);
    return {
      deleted: true,
      email: existing.email,
      message: `User account ${existing.fullName || existing.email} deleted permanently.`
    };
  }

  // ==================== APPLICATIONS ====================

  public async generateNextApplicationReference(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `ATT-${year}-`;
    let count = 0;

    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT COUNT(*)::int AS cnt FROM attestation_applications WHERE reference_number LIKE $1',
        [`${prefix}%`]
      );
      count = res.rows[0]?.cnt || 0;
    } else {
      count = this.localStore.applications.filter(a => a.referenceNumber.startsWith(prefix)).length;
    }

    let seq = count + 1;
    let candidate = `${prefix}${String(seq).padStart(6, '0')}`;
    while (await this.findApplicationByReference(candidate)) {
      seq += 1;
      candidate = `${prefix}${String(seq).padStart(6, '0')}`;
    }
    return candidate;
  }

  public async findApplicationByPaymentId(paymentId: string): Promise<AttestationApplicationRecord | null> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM attestation_applications WHERE payment_id = $1 LIMIT 1',
        [paymentId]
      );
      return res.rows[0] ? this.mapApplication(res.rows[0]) : null;
    }
    return this.localStore.applications.find(a => a.paymentId === paymentId) || null;
  }

  public async findApplicationByReference(referenceNumber: string): Promise<AttestationApplicationRecord | null> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM attestation_applications WHERE reference_number = $1 LIMIT 1',
        [referenceNumber]
      );
      return res.rows[0] ? this.mapApplication(res.rows[0]) : null;
    }
    return this.localStore.applications.find(a => a.referenceNumber === referenceNumber) || null;
  }

  public async findApplicationById(id: string): Promise<AttestationApplicationRecord | null> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `SELECT a.*, up.email AS student_email, up.phone_number AS student_phone,
                sp.reference AS payment_reference, sp.status AS payment_status, sp.amount_ngn AS payment_amount_ngn
         FROM attestation_applications a
         LEFT JOIN user_profiles up ON a.user_id = up.id
         LEFT JOIN service_payments sp ON a.payment_id = sp.id
         WHERE a.id = $1 LIMIT 1`,
        [id]
      );
      if (!res.rows[0]) return null;
      const app = this.mapApplication(res.rows[0]);
      app.latestDocument = await this.getLatestDocumentSummary(app.id);
      return app;
    }
    const found = this.localStore.applications.find(a => a.id === id);
    if (!found) return null;
    return this.enrichLocalApplication(found);
  }

  public async createApplication(app: AttestationApplicationRecord): Promise<AttestationApplicationRecord> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `INSERT INTO attestation_applications (
          id, reference_number, user_id, service_id, payment_id, status,
          institution_name, recipient_designation, institution_address, institution_city, institution_state,
          student_full_name, registration_number,
          parent_full_name, relationship_type, parent_phone, whatsapp_number, parent_address,
          declaration_confirmed, validation_report, correction_note, rejection_reason,
          submitted_at, reviewed_at, approved_at,
          auto_approve_due_at, auto_approved, auto_email_status, auto_email_sent_at, auto_email_recipient, auto_email_error,
          created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11,
          $12, $13,
          $14, $15, $16, $17, $18,
          $19, $20::jsonb, $21, $22,
          $23, $24, $25,
          $26, $27, $28, $29, $30, $31,
          $32, $33
        ) RETURNING *`,
        [
          app.id,
          app.referenceNumber,
          app.userId,
          app.serviceId,
          app.paymentId,
          app.status,
          app.institutionName,
          app.recipientDesignation,
          app.institutionAddress,
          app.institutionCity,
          app.institutionState,
          app.studentFullName,
          app.registrationNumber,
          app.parentFullName,
          app.relationshipType,
          app.parentPhone,
          app.whatsappNumber || '',
          app.parentAddress,
          app.declarationConfirmed,
          app.validationReport ? JSON.stringify(app.validationReport) : null,
          app.correctionNote || null,
          app.rejectionReason || null,
          app.submittedAt || null,
          app.reviewedAt || null,
          app.approvedAt || null,
          app.autoApproveDueAt || null,
          Boolean(app.autoApproved),
          app.autoEmailStatus || null,
          app.autoEmailSentAt || null,
          app.autoEmailRecipient || null,
          app.autoEmailError || null,
          app.createdAt,
          app.updatedAt
        ]
      );
      return this.mapApplication(res.rows[0]);
    }

    this.localStore.applications.unshift(app);
    writeLocalFile(this.localStore);
    return this.enrichLocalApplication(app);
  }

  public async updateApplication(
    id: string,
    updates: Partial<AttestationApplicationRecord>
  ): Promise<AttestationApplicationRecord | null> {
    const existing = await this.findApplicationById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const merged: AttestationApplicationRecord = {
      ...existing,
      ...updates,
      id: existing.id,
      referenceNumber: existing.referenceNumber,
      userId: existing.userId,
      paymentId: existing.paymentId,
      updatedAt: now
    };

    if (this.pgPool) {
      const res = await this.pgPool.query(
        `UPDATE attestation_applications SET
          status = $2,
          institution_name = $3,
          recipient_designation = $4,
          institution_address = $5,
          institution_city = $6,
          institution_state = $7,
          student_full_name = $8,
          registration_number = $9,
          parent_full_name = $10,
          relationship_type = $11,
          parent_phone = $12,
          whatsapp_number = $13,
          parent_address = $14,
          declaration_confirmed = $15,
          validation_report = $16::jsonb,
          correction_note = $17,
          rejection_reason = $18,
          submitted_at = $19,
          reviewed_at = $20,
          approved_at = $21,
          auto_approve_due_at = $22,
          auto_approved = $23,
          auto_email_status = $24,
          auto_email_sent_at = $25,
          auto_email_recipient = $26,
          auto_email_error = $27,
          started_by_admin_id = $28,
          started_by_admin_name = $29,
          started_by_admin_role = $30,
          started_by_admin_code = $31,
          started_at = $32,
          completed_by_admin_id = $33,
          completed_by_admin_name = $34,
          completed_by_admin_role = $35,
          completed_by_admin_code = $36,
          completed_at = $37,
          updated_at = $38
         WHERE id = $1
         RETURNING *`,
        [
          id,
          merged.status,
          merged.institutionName,
          merged.recipientDesignation,
          merged.institutionAddress,
          merged.institutionCity,
          merged.institutionState,
          merged.studentFullName,
          merged.registrationNumber,
          merged.parentFullName,
          merged.relationshipType,
          merged.parentPhone,
          merged.whatsappNumber || '',
          merged.parentAddress,
          merged.declarationConfirmed,
          merged.validationReport ? JSON.stringify(merged.validationReport) : null,
          merged.correctionNote ?? null,
          merged.rejectionReason ?? null,
          merged.submittedAt ?? null,
          merged.reviewedAt ?? null,
          merged.approvedAt ?? null,
          merged.autoApproveDueAt ?? null,
          Boolean(merged.autoApproved),
          merged.autoEmailStatus ?? null,
          merged.autoEmailSentAt ?? null,
          merged.autoEmailRecipient ?? null,
          merged.autoEmailError ?? null,
          merged.startedByAdminId ?? null,
          merged.startedByAdminName ?? null,
          merged.startedByAdminRole ?? null,
          merged.startedByAdminCode ?? null,
          merged.startedAt ?? null,
          merged.completedByAdminId ?? null,
          merged.completedByAdminName ?? null,
          merged.completedByAdminRole ?? null,
          merged.completedByAdminCode ?? null,
          merged.completedAt ?? null,
          now
        ]
      );
      return res.rows[0] ? (await this.findApplicationById(id)) : null;
    }

    const idx = this.localStore.applications.findIndex(a => a.id === id);
    if (idx === -1) return null;
    this.localStore.applications[idx] = merged;
    writeLocalFile(this.localStore);
    return this.enrichLocalApplication(merged);
  }

  public async recordApplicationStartedByAdmin(
    id: string,
    actor: { id: string; name: string; role: string; code: string }
  ): Promise<AttestationApplicationRecord | null> {
    const existing = await this.findApplicationById(id);
    if (!existing) return null;
    if (existing.startedByAdminId || existing.startedByAdminName) {
      return existing;
    }
    const now = new Date().toISOString();
    if (this.pgPool) {
      await this.pgPool.query(
        `UPDATE attestation_applications SET
          started_by_admin_id = COALESCE(started_by_admin_id, $2),
          started_by_admin_name = COALESCE(started_by_admin_name, $3),
          started_by_admin_role = COALESCE(started_by_admin_role, $4),
          started_by_admin_code = COALESCE(started_by_admin_code, $5),
          started_at = COALESCE(started_at, $6::timestamptz)
         WHERE id = $1 AND started_by_admin_id IS NULL`,
        [id, actor.id, actor.name, actor.role, actor.code, now]
      );
      return await this.findApplicationById(id);
    }
    const idx = this.localStore.applications.findIndex(a => a.id === id);
    if (idx !== -1 && !this.localStore.applications[idx].startedByAdminId) {
      this.localStore.applications[idx] = {
        ...this.localStore.applications[idx],
        startedByAdminId: actor.id,
        startedByAdminName: actor.name,
        startedByAdminRole: actor.role,
        startedByAdminCode: actor.code,
        startedAt: now
      };
      writeLocalFile(this.localStore);
    }
    return await this.findApplicationById(id);
  }

  public async listDueAutoApproveApplications(nowIso: string): Promise<AttestationApplicationRecord[]> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `SELECT a.*, up.email AS student_email, up.phone_number AS student_phone,
                sp.reference AS payment_reference, sp.status AS payment_status, sp.amount_ngn AS payment_amount_ngn
         FROM attestation_applications a
         LEFT JOIN user_profiles up ON a.user_id = up.id
         LEFT JOIN service_payments sp ON a.payment_id = sp.id
         WHERE a.auto_approve_due_at IS NOT NULL
           AND a.auto_approve_due_at <= $1::timestamptz
           AND a.status IN ('Submitted', 'Processing', 'Under Review')
           AND sp.status = 'verified'
         ORDER BY a.auto_approve_due_at ASC
         LIMIT 20`,
        [nowIso]
      );
      return res.rows.map(r => this.mapApplication(r));
    }

    const nowMs = new Date(nowIso).getTime();
    return this.localStore.applications
      .filter(a => {
        if (!a.autoApproveDueAt) return false;
        if (!['Submitted', 'Processing', 'Under Review'].includes(a.status)) return false;
        const payment = this.localStore.servicePayments.find(p => p.id === a.paymentId);
        if (!payment || payment.status !== 'verified') return false;
        const dueMs = new Date(a.autoApproveDueAt).getTime();
        return !Number.isNaN(dueMs) && dueMs <= nowMs;
      })
      .map(a => this.enrichLocalApplication(a));
  }

  public async listApplicationsByUser(userId: string): Promise<AttestationApplicationRecord[]> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `SELECT a.*, up.email AS student_email, up.phone_number AS student_phone,
                sp.reference AS payment_reference, sp.status AS payment_status, sp.amount_ngn AS payment_amount_ngn
         FROM attestation_applications a
         LEFT JOIN user_profiles up ON a.user_id = up.id
         LEFT JOIN service_payments sp ON a.payment_id = sp.id
         WHERE a.user_id = $1
         ORDER BY a.updated_at DESC`,
        [userId]
      );
      const apps = res.rows.map(r => this.mapApplication(r));
      for (const app of apps) {
        app.latestDocument = await this.getLatestDocumentSummary(app.id);
      }
      return apps;
    }

    return this.localStore.applications
      .filter(a => a.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(a => this.enrichLocalApplication(a));
  }

  public async listAllApplications(filters?: {
    search?: string;
    status?: string;
  }): Promise<AttestationApplicationRecord[]> {
    const search = (filters?.search || '').trim().toLowerCase();
    const status = (filters?.status || '').trim();

    if (this.pgPool) {
      const conditions: string[] = [];
      const params: unknown[] = [];
      if (status && status !== 'All') {
        params.push(status);
        conditions.push(`a.status = $${params.length}`);
      }
      if (search) {
        params.push(`%${search}%`);
        const p = `$${params.length}`;
        conditions.push(
          `(LOWER(a.student_full_name) LIKE ${p} OR LOWER(a.reference_number) LIKE ${p} OR LOWER(up.full_name) LIKE ${p} OR LOWER(a.parent_full_name) LIKE ${p})`
        );
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const res = await this.pgPool.query(
        `SELECT a.*, up.email AS student_email, up.phone_number AS student_phone,
                sp.reference AS payment_reference, sp.status AS payment_status, sp.amount_ngn AS payment_amount_ngn
         FROM attestation_applications a
         LEFT JOIN user_profiles up ON a.user_id = up.id
         LEFT JOIN service_payments sp ON a.payment_id = sp.id
         ${whereClause}
         ORDER BY a.updated_at DESC`,
        params
      );
      const apps = res.rows.map(r => this.mapApplication(r));
      for (const app of apps) {
        app.latestDocument = await this.getLatestDocumentSummary(app.id);
      }
      return apps;
    }

    return this.localStore.applications
      .filter(a => {
        if (status && status !== 'All' && a.status !== status) return false;
        if (search) {
          const u = this.localStore.userProfiles.find(usr => usr.id === a.userId);
          const haystack = `${a.studentFullName} ${a.referenceNumber} ${a.parentFullName} ${u?.fullName || ''}`.toLowerCase();
          if (!haystack.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(a => this.enrichLocalApplication(a));
  }

  public async deleteApplication(id: string): Promise<{ deleted: boolean; referenceNumber?: string; message: string }> {
    if (this.pgPool) {
      const existing = await this.findApplicationById(id);
      if (!existing) {
        return { deleted: false, message: 'Attestation application not found.' };
      }
      await this.pgPool.query('UPDATE application_audit_logs SET application_id = NULL WHERE application_id = $1', [id]);
      await this.pgPool.query('DELETE FROM application_reviews WHERE application_id = $1', [id]);
      await this.pgPool.query('DELETE FROM generated_documents WHERE application_id = $1', [id]);
      await this.pgPool.query('DELETE FROM attestation_applications WHERE id = $1', [id]);
      return {
        deleted: true,
        referenceNumber: existing.referenceNumber,
        message: `Application ${existing.referenceNumber} deleted permanently.`
      };
    }

    const existing = this.localStore.applications.find(a => a.id === id);
    if (!existing) {
      return { deleted: false, message: 'Attestation application not found.' };
    }
    this.localStore.applications = this.localStore.applications.filter(a => a.id !== id);
    this.localStore.reviews = this.localStore.reviews.filter(r => r.applicationId !== id);
    this.localStore.generatedDocuments = this.localStore.generatedDocuments.filter(d => d.applicationId !== id);
    this.localStore.auditLogs = this.localStore.auditLogs.map(l =>
      l.applicationId === id ? { ...l, applicationId: null } : l
    );
    writeLocalFile(this.localStore);
    return {
      deleted: true,
      referenceNumber: existing.referenceNumber,
      message: `Application ${existing.referenceNumber} deleted permanently.`
    };
  }

  // ==================== REVIEWS, DOCUMENTS & AUDIT LOGS ====================

  public async addReview(review: ApplicationReviewRecord): Promise<ApplicationReviewRecord> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `INSERT INTO application_reviews (
          id, application_id, reviewer_id, reviewer_name, action, reason, notes, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *`,
        [
          review.id,
          review.applicationId,
          review.reviewerId,
          review.reviewerName,
          review.action,
          review.reason || null,
          review.notes || null,
          review.createdAt
        ]
      );
      return this.mapReview(res.rows[0]);
    }
    this.localStore.reviews.unshift(review);
    writeLocalFile(this.localStore);
    return review;
  }

  public async listReviewsByApplication(applicationId: string): Promise<ApplicationReviewRecord[]> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM application_reviews WHERE application_id = $1 ORDER BY created_at DESC',
        [applicationId]
      );
      return res.rows.map(r => this.mapReview(r));
    }
    return this.localStore.reviews
      .filter(r => r.applicationId === applicationId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public async getNextDocumentVersion(applicationId: string): Promise<number> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT COALESCE(MAX(version), 0)::int AS max_ver FROM generated_documents WHERE application_id = $1',
        [applicationId]
      );
      return (res.rows[0]?.max_ver || 0) + 1;
    }
    const max = this.localStore.generatedDocuments
      .filter(d => d.applicationId === applicationId)
      .reduce((acc, d) => Math.max(acc, d.version), 0);
    return max + 1;
  }

  public async saveGeneratedDocument(doc: GeneratedDocumentRecord): Promise<GeneratedDocumentSummary> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `INSERT INTO generated_documents (
          id, application_id, document_reference, version, file_name, mime_type, pdf_base64, sha256_checksum, generated_by, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id, application_id, document_reference, version, file_name, mime_type, sha256_checksum, generated_by, created_at`,
        [
          doc.id,
          doc.applicationId,
          doc.documentReference,
          doc.version,
          doc.fileName,
          doc.mimeType,
          doc.pdfBase64,
          doc.sha256Checksum,
          doc.generatedBy,
          doc.createdAt
        ]
      );
      return this.mapDocSummary(res.rows[0]);
    }
    this.localStore.generatedDocuments.unshift(doc);
    writeLocalFile(this.localStore);
    const { pdfBase64: _omit, ...summary } = doc;
    return summary;
  }

  public async getLatestDocumentSummary(applicationId: string): Promise<GeneratedDocumentSummary | null> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `SELECT id, application_id, document_reference, version, file_name, mime_type, sha256_checksum, generated_by, created_at
         FROM generated_documents
         WHERE application_id = $1
         ORDER BY version DESC LIMIT 1`,
        [applicationId]
      );
      return res.rows[0] ? this.mapDocSummary(res.rows[0]) : null;
    }
    const docs = this.localStore.generatedDocuments
      .filter(d => d.applicationId === applicationId)
      .sort((a, b) => b.version - a.version);
    if (!docs[0]) return null;
    const { pdfBase64: _omit, ...summary } = docs[0];
    return summary;
  }

  public async getLatestDocumentWithData(applicationId: string): Promise<GeneratedDocumentRecord | null> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `SELECT * FROM generated_documents
         WHERE application_id = $1
         ORDER BY version DESC LIMIT 1`,
        [applicationId]
      );
      return res.rows[0] ? this.mapDocFull(res.rows[0]) : null;
    }
    const docs = this.localStore.generatedDocuments
      .filter(d => d.applicationId === applicationId)
      .sort((a, b) => b.version - a.version);
    return docs[0] || null;
  }

  public async listDocumentVersions(applicationId: string): Promise<GeneratedDocumentSummary[]> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        `SELECT id, application_id, document_reference, version, file_name, mime_type, sha256_checksum, generated_by, created_at
         FROM generated_documents
         WHERE application_id = $1
         ORDER BY version DESC`,
        [applicationId]
      );
      return res.rows.map(r => this.mapDocSummary(r));
    }
    return this.localStore.generatedDocuments
      .filter(d => d.applicationId === applicationId)
      .sort((a, b) => b.version - a.version)
      .map(({ pdfBase64: _omit, ...summary }) => summary);
  }

  public async addAuditLog(entry: ApplicationAuditLogRecord): Promise<void> {
    if (this.pgPool) {
      try {
        await this.pgPool.query(
          `INSERT INTO application_audit_logs (
            id, application_id, user_id, actor_role, action, details, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
          [
            entry.id,
            entry.applicationId || null,
            entry.userId || null,
            entry.actorRole,
            entry.action,
            JSON.stringify(entry.details || {}),
            entry.createdAt
          ]
        );
      } catch (err: any) {
        if (err?.code === '23503' && entry.applicationId) {
          await this.pgPool.query(
            `INSERT INTO application_audit_logs (
              id, application_id, user_id, actor_role, action, details, created_at
            ) VALUES ($1, NULL, $2, $3, $4, $5::jsonb, $6)`,
            [
              entry.id,
              entry.userId || null,
              entry.actorRole,
              entry.action,
              JSON.stringify({ ...(entry.details || {}), targetApplicationId: entry.applicationId }),
              entry.createdAt
            ]
          );
        } else {
          throw err;
        }
      }
      return;
    }
    this.localStore.auditLogs.unshift(entry);
    if (this.localStore.auditLogs.length > 500) {
      this.localStore.auditLogs = this.localStore.auditLogs.slice(0, 500);
    }
    writeLocalFile(this.localStore);
  }

  public async listAuditLogsByApplication(applicationId: string): Promise<ApplicationAuditLogRecord[]> {
    if (this.pgPool) {
      const res = await this.pgPool.query(
        'SELECT * FROM application_audit_logs WHERE application_id = $1 ORDER BY created_at DESC LIMIT 100',
        [applicationId]
      );
      return res.rows.map(r => this.mapAuditLog(r));
    }
    return this.localStore.auditLogs
      .filter(l => l.applicationId === applicationId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  // ==================== ROW MAPPERS ====================

  private enrichLocalApplication(app: AttestationApplicationRecord): AttestationApplicationRecord {
    const u = this.localStore.userProfiles.find(user => user.id === app.userId);
    const p = this.localStore.servicePayments.find(pay => pay.id === app.paymentId);
    const docs = this.localStore.generatedDocuments
      .filter(d => d.applicationId === app.id)
      .sort((a, b) => b.version - a.version);
    const latestDoc = docs[0]
      ? (({ pdfBase64: _omit, ...s }) => s)(docs[0])
      : null;

    return {
      ...app,
      studentEmail: u?.email || app.studentEmail,
      studentPhone: u?.phoneNumber || app.studentPhone,
      paymentReference: p?.reference || app.paymentReference,
      paymentStatus: p?.status || app.paymentStatus,
      paymentAmountNgn: p?.amountNgn || app.paymentAmountNgn,
      latestDocument: latestDoc
    };
  }

  private mapUser(row: any): UserProfileRecord {
    return {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phoneNumber: row.phone_number,
      passwordHash: row.password_hash,
      emailVerified: Boolean(row.email_verified),
      emailVerificationToken: row.email_verification_token,
      profilePhotoUrl: row.profile_photo_url || '',
      role: row.role,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString()
    };
  }

  private mapCategory(row: any): DocumentCategoryRecord {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      iconName: row.icon_name || 'FileCheck2',
      sortOrder: Number(row.sort_order ?? 1),
      isActive: Boolean(row.is_active),
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString()
    };
  }

  private mapService(row: any): AttestationServiceConfig {
    return {
      id: row.id,
      slug: row.slug,
      categoryId: row.category_id || 'cat-affidavits-attestations',
      title: row.title,
      description: row.description,
      requirements: Array.isArray(row.requirements) ? row.requirements : [],
      processingInfo: row.processing_info,
      estimatedMinutes: Number(row.estimated_minutes || 5),
      feeNgn: Number(row.fee_ngn ?? 5000),
      currency: row.currency || 'NGN',
      iconName: row.icon_name || 'FileText',
      availabilityStatus: row.availability_status || 'available',
      sortOrder: Number(row.sort_order ?? 1),
      isActive: Boolean(row.is_active),
      whatsappContactEnabled:
        row.whatsapp_contact_enabled === undefined ? true : Boolean(row.whatsapp_contact_enabled),
      whatsappContactRequired:
        row.whatsapp_contact_required === undefined ? false : Boolean(row.whatsapp_contact_required),
      autoApproveEnabled:
        row.auto_approve_enabled === undefined ? false : Boolean(row.auto_approve_enabled),
      autoApproveDelayMinutes:
        row.auto_approve_delay_minutes === undefined || row.auto_approve_delay_minutes === null
          ? 2
          : Math.max(0, Number(row.auto_approve_delay_minutes)),
      updatedAt: new Date(row.updated_at).toISOString()
    };
  }

  private mapTemplate(row: any): AttestationTemplateRecord {
    return {
      id: row.id,
      templateKey: row.template_key,
      title: row.title,
      bannerTopText: row.banner_top_text,
      bannerSecondText: row.banner_second_text,
      paragraphOne: row.paragraph_one,
      paragraphTwo: row.paragraph_two,
      paragraphThree: row.paragraph_three,
      closingText: row.closing_text,
      updatedAt: new Date(row.updated_at).toISOString()
    };
  }

  private mapPayment(row: any): ServicePaymentRecord {
    return {
      id: row.id,
      userId: row.user_id,
      serviceId: row.service_id,
      reference: row.reference,
      gateway: row.gateway,
      amountKobo: Number(row.amount_kobo),
      amountNgn: Number(row.amount_ngn),
      currency: row.currency || 'NGN',
      status: row.status,
      gatewayResponse: row.gateway_response || null,
      verifiedAt: row.verified_at ? new Date(row.verified_at).toISOString() : null,
      createdAt: new Date(row.created_at).toISOString()
    };
  }

  private mapApplication(row: any): AttestationApplicationRecord {
    return {
      id: row.id,
      referenceNumber: row.reference_number,
      userId: row.user_id,
      serviceId: row.service_id,
      paymentId: row.payment_id,
      status: row.status,
      institutionName: row.institution_name || '',
      recipientDesignation: row.recipient_designation || '',
      institutionAddress: row.institution_address || '',
      institutionCity: row.institution_city || '',
      institutionState: row.institution_state || '',
      studentFullName: row.student_full_name || '',
      registrationNumber: row.registration_number || '',
      parentFullName: row.parent_full_name || '',
      relationshipType: row.relationship_type || 'Biological Father',
      parentPhone: row.parent_phone || '',
      whatsappNumber: row.whatsapp_number || '',
      parentAddress: row.parent_address || '',
      declarationConfirmed: Boolean(row.declaration_confirmed),
      validationReport: row.validation_report || null,
      correctionNote: row.correction_note || null,
      rejectionReason: row.rejection_reason || null,
      submittedAt: row.submitted_at ? new Date(row.submitted_at).toISOString() : null,
      reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
      approvedAt: row.approved_at ? new Date(row.approved_at).toISOString() : null,
      autoApproveDueAt: row.auto_approve_due_at ? new Date(row.auto_approve_due_at).toISOString() : null,
      autoApproved: Boolean(row.auto_approved),
      autoEmailStatus: row.auto_email_status || null,
      autoEmailSentAt: row.auto_email_sent_at ? new Date(row.auto_email_sent_at).toISOString() : null,
      autoEmailRecipient: row.auto_email_recipient || null,
      autoEmailError: row.auto_email_error || null,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      studentEmail: row.student_email || undefined,
      studentPhone: row.student_phone || undefined,
      paymentReference: row.payment_reference || undefined,
      paymentStatus: row.payment_status || undefined,
      paymentAmountNgn: row.payment_amount_ngn ? Number(row.payment_amount_ngn) : undefined,
      startedByAdminId: row.started_by_admin_id || null,
      startedByAdminName: row.started_by_admin_name || null,
      startedByAdminRole: row.started_by_admin_role || null,
      startedByAdminCode: row.started_by_admin_code || null,
      startedAt: row.started_at ? new Date(row.started_at).toISOString() : null,
      completedByAdminId: row.completed_by_admin_id || null,
      completedByAdminName: row.completed_by_admin_name || null,
      completedByAdminRole: row.completed_by_admin_role || null,
      completedByAdminCode: row.completed_by_admin_code || null,
      completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null
    };
  }

  private mapReview(row: any): ApplicationReviewRecord {
    return {
      id: row.id,
      applicationId: row.application_id,
      reviewerId: row.reviewer_id,
      reviewerName: row.reviewer_name,
      action: row.action,
      reason: row.reason || null,
      notes: row.notes || null,
      createdAt: new Date(row.created_at).toISOString()
    };
  }

  private mapDocSummary(row: any): GeneratedDocumentSummary {
    return {
      id: row.id,
      applicationId: row.application_id,
      documentReference: row.document_reference,
      version: Number(row.version),
      fileName: row.file_name,
      mimeType: row.mime_type,
      sha256Checksum: row.sha256_checksum,
      generatedBy: row.generated_by,
      createdAt: new Date(row.created_at).toISOString()
    };
  }

  private mapDocFull(row: any): GeneratedDocumentRecord {
    return {
      ...this.mapDocSummary(row),
      pdfBase64: row.pdf_base64
    };
  }

  private mapAuditLog(row: any): ApplicationAuditLogRecord {
    return {
      id: row.id,
      applicationId: row.application_id || null,
      userId: row.user_id || null,
      actorRole: row.actor_role,
      action: row.action,
      details: row.details || {},
      createdAt: new Date(row.created_at).toISOString()
    };
  }
}
