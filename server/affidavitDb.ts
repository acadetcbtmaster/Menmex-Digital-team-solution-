import fs from 'fs';
import path from 'path';
import type pg from 'pg';
import { AFFIDAVIT_CATALOG_SEED } from './affidavitCatalogSeed.ts';
import type {
  AffidavitAnswerRecord,
  AffidavitApplicationRecord,
  AffidavitDocumentRecord,
  AffidavitFieldConfig,
  AffidavitPaymentRecord,
  AffidavitPaymentStatus,
  AffidavitServiceRecord,
  AffidavitStatus,
  AffidavitStatusHistoryRecord,
  CustomerAffidavitProfile
} from '../src/types/affidavit.ts';

interface LocalAffidavitStore {
  customerProfiles: CustomerAffidavitProfile[];
  services: AffidavitServiceRecord[];
  fieldConfigs: AffidavitFieldConfig[];
  applications: AffidavitApplicationRecord[];
  answers: AffidavitAnswerRecord[];
  documents: AffidavitDocumentRecord[];
  statusHistory: AffidavitStatusHistoryRecord[];
  payments: AffidavitPaymentRecord[];
  pricingMigratedV2?: boolean;
  catalogSeeded?: boolean;
}

export class AffidavitRepository {
  private pool: pg.Pool | null;
  private localFile: string;
  private store: LocalAffidavitStore;

  constructor(pool: pg.Pool | null) {
    this.pool = pool;
    this.localFile = path.resolve(process.cwd(), 'data', 'affidavit_db.json');
    this.store = this.loadLocalStore();
  }

  public setPool(pool: pg.Pool | null): void {
    this.pool = pool;
  }

  public isPostgres(): boolean {
    return Boolean(this.pool);
  }

  private createEmptySeededStore(): LocalAffidavitStore {
    const services: AffidavitServiceRecord[] = AFFIDAVIT_CATALOG_SEED.map(({ fields: _f, ...svc }) => ({ ...svc }));
    const fieldConfigs: AffidavitFieldConfig[] = AFFIDAVIT_CATALOG_SEED.flatMap((svc) => svc.fields || []);
    return {
      customerProfiles: [],
      services,
      fieldConfigs,
      applications: [],
      answers: [],
      documents: [],
      statusHistory: [],
      payments: [],
      pricingMigratedV2: true,
      catalogSeeded: true
    };
  }

  private loadLocalStore(): LocalAffidavitStore {
    try {
      const dir = path.dirname(this.localFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (fs.existsSync(this.localFile)) {
        const raw = JSON.parse(fs.readFileSync(this.localFile, 'utf-8'));
        const seeded = this.createEmptySeededStore();
        const existingServices: AffidavitServiceRecord[] = Array.isArray(raw.services) ? raw.services : [];
        const existingFields: AffidavitFieldConfig[] = Array.isArray(raw.fieldConfigs) ? raw.fieldConfigs : [];

        const shouldSeedCatalog = !raw.catalogSeeded && existingServices.length === 0;
        const shouldUpgradeSeedPricing = !raw.pricingMigratedV2;
        const svcMap = new Map(
          existingServices.map((s) => {
            if (shouldUpgradeSeedPricing && Number(s.feeNgn || 0) === 0 && !s.paymentRequired) {
              return [s.id, { ...s, feeNgn: 5000, paymentRequired: true }];
            }
            return [s.id, s];
          })
        );
        if (shouldSeedCatalog) {
          for (const seedSvc of seeded.services) {
            if (!svcMap.has(seedSvc.id)) {
              svcMap.set(seedSvc.id, seedSvc);
            }
          }
        }

        const fldMap = new Map(existingFields.map((f) => [f.id, f]));
        if (shouldSeedCatalog) {
          for (const seedFld of seeded.fieldConfigs) {
            if (!fldMap.has(seedFld.id)) {
              fldMap.set(seedFld.id, seedFld);
            }
          }
        }

        const migrated: LocalAffidavitStore = {
          customerProfiles: Array.isArray(raw.customerProfiles) ? raw.customerProfiles : [],
          services: Array.from(svcMap.values()).sort((a, b) => a.numberOrder - b.numberOrder),
          fieldConfigs: Array.from(fldMap.values()).sort((a, b) => a.sortOrder - b.sortOrder),
          applications: Array.isArray(raw.applications) ? raw.applications : [],
          answers: Array.isArray(raw.answers) ? raw.answers : [],
          documents: Array.isArray(raw.documents) ? raw.documents : [],
          statusHistory: Array.isArray(raw.statusHistory) ? raw.statusHistory : [],
          payments: Array.isArray(raw.payments) ? raw.payments : [],
          pricingMigratedV2: true,
          catalogSeeded: true
        };
        if (shouldUpgradeSeedPricing || !raw.catalogSeeded) {
          this.saveLocalStore(migrated);
        }
        return migrated;
      }
    } catch (err) {
      console.warn('[AFFIDAVIT_DB] Could not load local store, initializing defaults:', err);
    }
    const fresh = this.createEmptySeededStore();
    this.saveLocalStore(fresh);
    return fresh;
  }

  private saveLocalStore(nextStore?: LocalAffidavitStore): void {
    if (nextStore) this.store = nextStore;
    try {
      const dir = path.dirname(this.localFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.localFile, JSON.stringify(this.store, null, 2), 'utf-8');
    } catch (err) {
      console.error('[AFFIDAVIT_DB] Failed to save local store:', err);
    }
  }

  private handlePgFailure(err: any): void {
    const code = err?.code || '';
    if (code === 'ENOTFOUND' || code === 'ECONNREFUSED' || code === 'ETIMEDOUT') {
      console.warn(`[AFFIDAVIT_DB] PostgreSQL unreachable (${code}); falling back cleanly to local store.`);
      const badPool = this.pool;
      this.pool = null;
      badPool?.end().catch(() => {});
      return;
    }
    throw err;
  }

  public async initialize(): Promise<void> {
    if (!this.pool) {
      this.saveLocalStore();
      return;
    }

    try {
      const preCheck = await this.pool.query("SELECT to_regclass('public.affidavit_payments') AS existing");
      const paymentsTableExisted = Boolean(preCheck.rows?.[0]?.existing);

      const migrationPath = path.resolve(process.cwd(), 'migrations', '002_affidavit_module.sql');
      if (fs.existsSync(migrationPath)) {
        const sql = fs.readFileSync(migrationPath, 'utf-8');
        await this.pool.query(sql);
      }

      if (!paymentsTableExisted) {
        await this.pool.query(
          'UPDATE affidavit_services SET fee_ngn = 5000, payment_required = TRUE WHERE fee_ngn = 0 AND payment_required = FALSE'
        );
      }

      const countRes = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM affidavit_services');
      const existingServiceCount = Number(countRes.rows?.[0]?.cnt || 0);

      if (existingServiceCount === 0) {
        for (const svc of AFFIDAVIT_CATALOG_SEED) {
          await this.pool.query(
            `INSERT INTO affidavit_services (
              id, number_order, slug, title, description, instructions, category_group,
              required_customer_fields, required_document_types,
              requires_passport_photo, requires_signature, fee_ngn, payment_required, is_active
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
            ON CONFLICT (id) DO NOTHING`,
            [
              svc.id,
              svc.numberOrder,
              svc.slug,
              svc.title,
              svc.description,
              svc.instructions,
              svc.categoryGroup,
              JSON.stringify(svc.requiredCustomerFields),
              JSON.stringify(svc.requiredDocumentTypes),
              svc.requiresPassportPhoto,
              svc.requiresSignature,
              svc.feeNgn,
              svc.paymentRequired,
              svc.isActive
            ]
          );

          for (const fld of svc.fields || []) {
            await this.pool.query(
              `INSERT INTO affidavit_field_configs (
                id, affidavit_service_id, field_key, label, field_type,
                placeholder, help_text, options, is_required, sort_order
              ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
              ON CONFLICT (affidavit_service_id, field_key) DO NOTHING`,
              [
                fld.id,
                svc.id,
                fld.fieldKey,
                fld.label,
                fld.fieldType,
                fld.placeholder || '',
                fld.helpText || '',
                JSON.stringify(fld.options || []),
                fld.isRequired,
                fld.sortOrder
              ]
            );
          }
        }
      }

      console.log('[AFFIDAVIT_DB] PostgreSQL tables & Affidavit catalog initialized.');
    } catch (err: any) {
      console.warn('[AFFIDAVIT_DB] PostgreSQL init error, engaging local JSON fallback:', err?.message || err);
      this.pool = null;
      this.saveLocalStore();
    }
  }

  private mapServiceRow(row: any, fields: AffidavitFieldConfig[]): AffidavitServiceRecord {
    return {
      id: row.id,
      numberOrder: Number(row.number_order),
      slug: row.slug,
      title: row.title,
      description: row.description,
      instructions: row.instructions,
      categoryGroup: row.category_group || 'General & Personal',
      requiredCustomerFields: Array.isArray(row.required_customer_fields) ? row.required_customer_fields : [],
      requiredDocumentTypes: Array.isArray(row.required_document_types) ? row.required_document_types : [],
      requiresPassportPhoto: Boolean(row.requires_passport_photo),
      requiresSignature: Boolean(row.requires_signature),
      feeNgn: Number(row.fee_ngn || 0),
      paymentRequired: Boolean(row.payment_required),
      isActive: Boolean(row.is_active),
      updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at || ''),
      fields
    };
  }

  private mapFieldRow(row: any): AffidavitFieldConfig {
    return {
      id: row.id,
      affidavitServiceId: row.affidavit_service_id,
      fieldKey: row.field_key,
      label: row.label,
      fieldType: row.field_type,
      placeholder: row.placeholder || '',
      helpText: row.help_text || '',
      options: Array.isArray(row.options) ? row.options : [],
      isRequired: Boolean(row.is_required),
      sortOrder: Number(row.sort_order || 1)
    };
  }

  private mapCustomerProfileRow(row: any): CustomerAffidavitProfile {
    return {
      userId: row.user_id,
      firstName: row.first_name || '',
      middleName: row.middle_name || '',
      surname: row.surname || '',
      dateOfBirth: row.date_of_birth || '',
      gender: row.gender || '',
      maritalStatus: row.marital_status || '',
      occupation: row.occupation || '',
      phoneNumber: row.phone_number || '',
      email: row.email || '',
      residentialAddress: row.residential_address || '',
      nationality: row.nationality || 'Nigerian',
      stateOfOrigin: row.state_of_origin || '',
      lga: row.lga || '',
      townOfOrigin: row.town_of_origin || '',
      idType: row.id_type || 'NIN',
      idNumber: row.id_number || '',
      passportPhotoDocId: row.passport_photo_doc_id || null,
      signatureDocId: row.signature_doc_id || null,
      updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at || '')
    };
  }

  private mapDocumentRow(row: any): AffidavitDocumentRecord {
    return {
      id: row.id,
      applicationId: row.application_id || null,
      userId: row.user_id,
      documentCategory: row.document_category,
      originalFileName: row.original_file_name,
      storedRelativePath: row.stored_relative_path,
      mimeType: row.mime_type,
      fileSize: Number(row.file_size || 0),
      sha256Checksum: row.sha256_checksum,
      uploadedByRole: row.uploaded_by_role === 'admin' ? 'admin' : 'student',
      isFinalProcessed: Boolean(row.is_final_processed),
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at || '')
    };
  }

  public async listServices(includeInactive = false): Promise<AffidavitServiceRecord[]> {
    if (this.pool) {
      try {
        const svcRes = await this.pool.query(
          includeInactive
            ? 'SELECT * FROM affidavit_services ORDER BY number_order ASC'
            : 'SELECT * FROM affidavit_services WHERE is_active = TRUE ORDER BY number_order ASC'
        );
        const fldRes = await this.pool.query('SELECT * FROM affidavit_field_configs ORDER BY sort_order ASC');
        const fieldsByService = new Map<string, AffidavitFieldConfig[]>();
        for (const r of fldRes.rows) {
          const fld = this.mapFieldRow(r);
          const list = fieldsByService.get(fld.affidavitServiceId) || [];
          list.push(fld);
          fieldsByService.set(fld.affidavitServiceId, list);
        }
        return svcRes.rows.map((r) => this.mapServiceRow(r, fieldsByService.get(r.id) || []));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    return this.store.services
      .filter((s) => includeInactive || s.isActive)
      .sort((a, b) => a.numberOrder - b.numberOrder)
      .map((s) => ({
        ...s,
        fields: this.store.fieldConfigs
          .filter((f) => f.affidavitServiceId === s.id)
          .sort((a, b) => a.sortOrder - b.sortOrder)
      }));
  }

  public async getServiceByIdOrSlug(idOrSlug: string): Promise<AffidavitServiceRecord | null> {
    const clean = idOrSlug.trim();
    if (this.pool) {
      try {
        const svcRes = await this.pool.query(
          'SELECT * FROM affidavit_services WHERE id = $1 OR slug = $1 LIMIT 1',
          [clean]
        );
        if (svcRes.rows.length === 0) return null;
        const svcRow = svcRes.rows[0];
        const fldRes = await this.pool.query(
          'SELECT * FROM affidavit_field_configs WHERE affidavit_service_id = $1 ORDER BY sort_order ASC',
          [svcRow.id]
        );
        return this.mapServiceRow(svcRow, fldRes.rows.map((r) => this.mapFieldRow(r)));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const svc = this.store.services.find((s) => s.id === clean || s.slug === clean);
    if (!svc) return null;
    return {
      ...svc,
      fields: this.store.fieldConfigs
        .filter((f) => f.affidavitServiceId === svc.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
    };
  }

  public async updateServiceMetadata(
    id: string,
    updates: Partial<AffidavitServiceRecord>
  ): Promise<AffidavitServiceRecord | null> {
    const existing = await this.getServiceByIdOrSlug(id);
    if (!existing) return null;

    const merged: AffidavitServiceRecord = {
      ...existing,
      title: updates.title !== undefined ? String(updates.title).trim() : existing.title,
      description: updates.description !== undefined ? String(updates.description).trim() : existing.description,
      instructions: updates.instructions !== undefined ? String(updates.instructions).trim() : existing.instructions,
      categoryGroup: updates.categoryGroup !== undefined ? String(updates.categoryGroup).trim() : existing.categoryGroup,
      requiredCustomerFields: Array.isArray(updates.requiredCustomerFields)
        ? updates.requiredCustomerFields
        : existing.requiredCustomerFields,
      requiredDocumentTypes: Array.isArray(updates.requiredDocumentTypes)
        ? updates.requiredDocumentTypes
        : existing.requiredDocumentTypes,
      requiresPassportPhoto:
        updates.requiresPassportPhoto !== undefined
          ? Boolean(updates.requiresPassportPhoto)
          : existing.requiresPassportPhoto,
      requiresSignature:
        updates.requiresSignature !== undefined ? Boolean(updates.requiresSignature) : existing.requiresSignature,
      feeNgn: updates.feeNgn !== undefined ? Math.max(0, Number(updates.feeNgn) || 0) : existing.feeNgn,
      paymentRequired:
        updates.paymentRequired !== undefined ? Boolean(updates.paymentRequired) : existing.paymentRequired,
      isActive: updates.isActive !== undefined ? Boolean(updates.isActive) : existing.isActive,
      updatedAt: new Date().toISOString()
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE affidavit_services SET
            title = $2, description = $3, instructions = $4, category_group = $5,
            required_customer_fields = $6, required_document_types = $7,
            requires_passport_photo = $8, requires_signature = $9,
            fee_ngn = $10, payment_required = $11, is_active = $12, updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
          [
            id,
            merged.title,
            merged.description,
            merged.instructions,
            merged.categoryGroup,
            JSON.stringify(merged.requiredCustomerFields),
            JSON.stringify(merged.requiredDocumentTypes),
            merged.requiresPassportPhoto,
            merged.requiresSignature,
            merged.feeNgn,
            merged.paymentRequired,
            merged.isActive
          ]
        );
        return await this.getServiceByIdOrSlug(id);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.store.services.findIndex((s) => s.id === id);
    if (idx !== -1) {
      const { fields: _f, ...rest } = merged;
      this.store.services[idx] = rest;
      this.saveLocalStore();
    }
    return await this.getServiceByIdOrSlug(id);
  }

  public async bulkUpdatePricing(feeNgn: number, paymentRequired: boolean): Promise<AffidavitServiceRecord[]> {
    const cleanFee = Math.max(0, Math.round(Number(feeNgn) || 0));
    const reqPayment = Boolean(paymentRequired) && cleanFee > 0;

    if (this.pool) {
      try {
        await this.pool.query(
          'UPDATE affidavit_services SET fee_ngn = $1, payment_required = $2, updated_at = CURRENT_TIMESTAMP',
          [cleanFee, reqPayment]
        );
        return await this.listServices(true);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const now = new Date().toISOString();
    this.store.services = this.store.services.map((s) => ({
      ...s,
      feeNgn: cleanFee,
      paymentRequired: reqPayment,
      updatedAt: now
    }));
    this.saveLocalStore();
    return await this.listServices(true);
  }

  public async createService(
    input: Partial<AffidavitServiceRecord> & { fields?: Omit<AffidavitFieldConfig, 'affidavitServiceId'>[] }
  ): Promise<AffidavitServiceRecord> {
    const cleanTitle = String(input.title || '').trim();
    const baseSlug =
      cleanTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64) || `affidavit-${Date.now()}`;

    const existingList = await this.listServices(true);
    const maxOrder = existingList.reduce((max, s) => Math.max(max, Number(s.numberOrder || 0)), 0);
    const slugExists = (candidate: string) => existingList.some((s) => s.slug === candidate);
    let uniqueSlug = baseSlug;
    if (slugExists(uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const id = `aff-custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const now = new Date().toISOString();
    const cleanFee = Math.max(0, Math.round(Number(input.feeNgn ?? 5000) || 0));
    const reqCustomer = Array.isArray(input.requiredCustomerFields) && input.requiredCustomerFields.length > 0
      ? input.requiredCustomerFields
      : (['firstName', 'surname', 'phoneNumber', 'email', 'residentialAddress'] as AffidavitServiceRecord['requiredCustomerFields']);
    const reqDocs =
      Array.isArray(input.requiredDocumentTypes) && input.requiredDocumentTypes.length > 0
        ? input.requiredDocumentTypes
        : [
            {
              categoryKey: 'valid_id',
              label: 'Valid Identification Card (NIN / Voter Card / International Passport)',
              required: false
            }
          ];

    const newService: AffidavitServiceRecord = {
      id,
      numberOrder: input.numberOrder ? Math.max(1, Math.round(Number(input.numberOrder))) : maxOrder + 1,
      slug: uniqueSlug,
      title: cleanTitle,
      description: String(input.description || `${cleanTitle} legal documentation processing.`).trim(),
      instructions: String(
        input.instructions || 'Complete your customer profile, fill all required details, and upload any supporting document.'
      ).trim(),
      categoryGroup: String(input.categoryGroup || 'General & Personal').trim() || 'General & Personal',
      requiredCustomerFields: reqCustomer,
      requiredDocumentTypes: reqDocs,
      requiresPassportPhoto: Boolean(input.requiresPassportPhoto),
      requiresSignature: Boolean(input.requiresSignature),
      feeNgn: cleanFee,
      paymentRequired: input.paymentRequired !== undefined ? Boolean(input.paymentRequired) && cleanFee > 0 : cleanFee > 0,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      updatedAt: now
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO affidavit_services (
            id, number_order, slug, title, description, instructions, category_group,
            required_customer_fields, required_document_types,
            requires_passport_photo, requires_signature, fee_ngn, payment_required, is_active
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [
            newService.id,
            newService.numberOrder,
            newService.slug,
            newService.title,
            newService.description,
            newService.instructions,
            newService.categoryGroup,
            JSON.stringify(newService.requiredCustomerFields),
            JSON.stringify(newService.requiredDocumentTypes),
            newService.requiresPassportPhoto,
            newService.requiresSignature,
            newService.feeNgn,
            newService.paymentRequired,
            newService.isActive
          ]
        );
        if (Array.isArray(input.fields) && input.fields.length > 0) {
          await this.replaceServiceFields(newService.id, input.fields);
        }
        return (await this.getServiceByIdOrSlug(newService.id)) || newService;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    this.store.services.push(newService);
    this.store.catalogSeeded = true;
    this.saveLocalStore();
    if (Array.isArray(input.fields) && input.fields.length > 0) {
      await this.replaceServiceFields(newService.id, input.fields);
    }
    return (await this.getServiceByIdOrSlug(newService.id)) || newService;
  }

  public async deleteService(
    id: string
  ): Promise<{ deleted: boolean; code?: 'NOT_FOUND' | 'IN_USE'; message: string }> {
    const existing = await this.getServiceByIdOrSlug(id);
    if (!existing) {
      return { deleted: false, code: 'NOT_FOUND', message: 'Affidavit type not found.' };
    }

    if (this.pool) {
      try {
        const appRes = await this.pgPoolCount('affidavit_applications', existing.id);
        const payRes = await this.pgPoolCount('affidavit_payments', existing.id);
        if (appRes > 0 || payRes > 0) {
          return {
            deleted: false,
            code: 'IN_USE',
            message: `Cannot delete "${existing.title}" because ${payRes} payment(s) or ${appRes} application(s) reference it. Uncheck "Active Service" to hide it instead.`
          };
        }
        await this.pool.query('DELETE FROM affidavit_field_configs WHERE affidavit_service_id = $1', [existing.id]);
        await this.pool.query('DELETE FROM affidavit_services WHERE id = $1', [existing.id]);
        return { deleted: true, message: `"${existing.title}" deleted successfully.` };
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const appCount = this.store.applications.filter((a) => a.affidavitServiceId === existing.id).length;
    const payCount = this.store.payments.filter((p) => p.affidavitServiceId === existing.id).length;
    if (appCount > 0 || payCount > 0) {
      return {
        deleted: false,
        code: 'IN_USE',
        message: `Cannot delete "${existing.title}" because ${payCount} payment(s) or ${appCount} application(s) reference it. Uncheck "Active Service" to hide it instead.`
      };
    }

    this.store.fieldConfigs = this.store.fieldConfigs.filter((f) => f.affidavitServiceId !== existing.id);
    this.store.services = this.store.services.filter((s) => s.id !== existing.id);
    this.store.catalogSeeded = true;
    this.saveLocalStore();
    return { deleted: true, message: `"${existing.title}" deleted successfully.` };
  }

  private async pgPoolCount(table: 'affidavit_applications' | 'affidavit_payments', serviceId: string): Promise<number> {
    if (!this.pool) return 0;
    const sql =
      table === 'affidavit_applications'
        ? 'SELECT COUNT(*)::int AS cnt FROM affidavit_applications WHERE affidavit_service_id = $1'
        : 'SELECT COUNT(*)::int AS cnt FROM affidavit_payments WHERE affidavit_service_id = $1';
    const res = await this.pool.query(sql, [serviceId]);
    return Number(res.rows?.[0]?.cnt || 0);
  }

  public async replaceServiceFields(
    serviceId: string,
    fields: Omit<AffidavitFieldConfig, 'affidavitServiceId'>[]
  ): Promise<AffidavitFieldConfig[]> {
    const cleanFields: AffidavitFieldConfig[] = fields.map((f, index) => ({
      id: f.id && f.id.trim() ? f.id.trim() : `${serviceId}-fld-${Date.now()}-${index + 1}`,
      affidavitServiceId: serviceId,
      fieldKey: (f.fieldKey || f.label || `field_${index + 1}`)
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '') || `field_${index + 1}`,
      label: String(f.label || `Field ${index + 1}`).trim(),
      fieldType: ['text', 'textarea', 'date', 'select', 'tel', 'number'].includes(f.fieldType)
        ? f.fieldType
        : 'text',
      placeholder: f.placeholder || '',
      helpText: f.helpText || '',
      options: Array.isArray(f.options) ? f.options : [],
      isRequired: Boolean(f.isRequired),
      sortOrder: index + 1
    }));

    if (this.pool) {
      try {
        await this.pool.query('DELETE FROM affidavit_field_configs WHERE affidavit_service_id = $1', [serviceId]);
        for (const fld of cleanFields) {
          await this.pool.query(
            `INSERT INTO affidavit_field_configs (
              id, affidavit_service_id, field_key, label, field_type,
              placeholder, help_text, options, is_required, sort_order
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
            [
              fld.id,
              serviceId,
              fld.fieldKey,
              fld.label,
              fld.fieldType,
              fld.placeholder || '',
              fld.helpText || '',
              JSON.stringify(fld.options || []),
              fld.isRequired,
              fld.sortOrder
            ]
          );
        }
        return cleanFields;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    this.store.fieldConfigs = [
      ...this.store.fieldConfigs.filter((f) => f.affidavitServiceId !== serviceId),
      ...cleanFields
    ];
    this.saveLocalStore();
    return cleanFields;
  }

  public async getCustomerProfile(
    userId: string,
    fallbackUser?: { fullName?: string; email?: string; phoneNumber?: string }
  ): Promise<CustomerAffidavitProfile> {
    if (this.pool) {
      try {
        const res = await this.pool.query('SELECT * FROM affidavit_customer_profiles WHERE user_id = $1 LIMIT 1', [
          userId
        ]);
        if (res.rows.length > 0) {
          return this.mapCustomerProfileRow(res.rows[0]);
        }
      } catch (err) {
        this.handlePgFailure(err);
      }
    } else {
      const found = this.store.customerProfiles.find((p) => p.userId === userId);
      if (found) return found;
    }

    const parts = (fallbackUser?.fullName || '').trim().split(/\s+/).filter(Boolean);
    const firstName = parts[0] || '';
    const surname = parts.length > 1 ? parts[parts.length - 1] : '';
    const middleName = parts.length > 2 ? parts.slice(1, -1).join(' ') : '';

    return {
      userId,
      firstName,
      middleName,
      surname,
      dateOfBirth: '',
      gender: '',
      maritalStatus: '',
      occupation: '',
      phoneNumber: fallbackUser?.phoneNumber || '',
      email: fallbackUser?.email || '',
      residentialAddress: '',
      nationality: 'Nigerian',
      stateOfOrigin: '',
      lga: '',
      townOfOrigin: '',
      idType: 'NIN',
      idNumber: '',
      passportPhotoDocId: null,
      signatureDocId: null,
      updatedAt: new Date().toISOString()
    };
  }

  public async upsertCustomerProfile(
    userId: string,
    incoming: Partial<CustomerAffidavitProfile>,
    fallbackUser?: { fullName?: string; email?: string; phoneNumber?: string }
  ): Promise<CustomerAffidavitProfile> {
    const existing = await this.getCustomerProfile(userId, fallbackUser);
    const merged: CustomerAffidavitProfile = {
      ...existing,
      firstName: incoming.firstName !== undefined ? String(incoming.firstName).trim() : existing.firstName,
      middleName: incoming.middleName !== undefined ? String(incoming.middleName).trim() : existing.middleName,
      surname: incoming.surname !== undefined ? String(incoming.surname).trim() : existing.surname,
      dateOfBirth: incoming.dateOfBirth !== undefined ? String(incoming.dateOfBirth).trim() : existing.dateOfBirth,
      gender: incoming.gender !== undefined ? String(incoming.gender).trim() : existing.gender,
      maritalStatus:
        incoming.maritalStatus !== undefined ? String(incoming.maritalStatus).trim() : existing.maritalStatus,
      occupation: incoming.occupation !== undefined ? String(incoming.occupation).trim() : existing.occupation,
      phoneNumber: incoming.phoneNumber !== undefined ? String(incoming.phoneNumber).trim() : existing.phoneNumber,
      email: incoming.email !== undefined ? String(incoming.email).trim() : existing.email,
      residentialAddress:
        incoming.residentialAddress !== undefined
          ? String(incoming.residentialAddress).trim()
          : existing.residentialAddress,
      nationality: incoming.nationality !== undefined ? String(incoming.nationality).trim() : existing.nationality,
      stateOfOrigin:
        incoming.stateOfOrigin !== undefined ? String(incoming.stateOfOrigin).trim() : existing.stateOfOrigin,
      lga: incoming.lga !== undefined ? String(incoming.lga).trim() : existing.lga,
      townOfOrigin: incoming.townOfOrigin !== undefined ? String(incoming.townOfOrigin).trim() : existing.townOfOrigin,
      idType: incoming.idType !== undefined ? String(incoming.idType).trim() : existing.idType,
      idNumber: incoming.idNumber !== undefined ? String(incoming.idNumber).trim() : existing.idNumber,
      passportPhotoDocId:
        incoming.passportPhotoDocId !== undefined ? incoming.passportPhotoDocId : existing.passportPhotoDocId,
      signatureDocId: incoming.signatureDocId !== undefined ? incoming.signatureDocId : existing.signatureDocId,
      userId,
      updatedAt: new Date().toISOString()
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO affidavit_customer_profiles (
            user_id, first_name, middle_name, surname, date_of_birth, gender, marital_status,
            occupation, phone_number, email, residential_address, nationality, state_of_origin,
            lga, town_of_origin, id_type, id_number, passport_photo_doc_id, signature_doc_id, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,CURRENT_TIMESTAMP)
          ON CONFLICT (user_id) DO UPDATE SET
            first_name = EXCLUDED.first_name,
            middle_name = EXCLUDED.middle_name,
            surname = EXCLUDED.surname,
            date_of_birth = EXCLUDED.date_of_birth,
            gender = EXCLUDED.gender,
            marital_status = EXCLUDED.marital_status,
            occupation = EXCLUDED.occupation,
            phone_number = EXCLUDED.phone_number,
            email = EXCLUDED.email,
            residential_address = EXCLUDED.residential_address,
            nationality = EXCLUDED.nationality,
            state_of_origin = EXCLUDED.state_of_origin,
            lga = EXCLUDED.lga,
            town_of_origin = EXCLUDED.town_of_origin,
            id_type = EXCLUDED.id_type,
            id_number = EXCLUDED.id_number,
            passport_photo_doc_id = EXCLUDED.passport_photo_doc_id,
            signature_doc_id = EXCLUDED.signature_doc_id,
            updated_at = CURRENT_TIMESTAMP`,
          [
            merged.userId,
            merged.firstName,
            merged.middleName,
            merged.surname,
            merged.dateOfBirth,
            merged.gender,
            merged.maritalStatus,
            merged.occupation,
            merged.phoneNumber,
            merged.email,
            merged.residentialAddress,
            merged.nationality,
            merged.stateOfOrigin,
            merged.lga,
            merged.townOfOrigin,
            merged.idType,
            merged.idNumber,
            merged.passportPhotoDocId || null,
            merged.signatureDocId || null
          ]
        );
        return await this.getCustomerProfile(userId, fallbackUser);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.store.customerProfiles.findIndex((p) => p.userId === userId);
    if (idx !== -1) this.store.customerProfiles[idx] = merged;
    else this.store.customerProfiles.push(merged);
    this.saveLocalStore();
    return merged;
  }

  public async saveDocumentRecord(doc: AffidavitDocumentRecord): Promise<AffidavitDocumentRecord> {
    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO affidavit_documents (
            id, application_id, user_id, document_category, original_file_name,
            stored_relative_path, mime_type, file_size, sha256_checksum,
            uploaded_by_role, is_final_processed
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            doc.id,
            doc.applicationId || null,
            doc.userId,
            doc.documentCategory,
            doc.originalFileName,
            doc.storedRelativePath || '',
            doc.mimeType,
            doc.fileSize,
            doc.sha256Checksum,
            doc.uploadedByRole,
            doc.isFinalProcessed
          ]
        );
        return doc;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    this.store.documents.unshift(doc);
    this.saveLocalStore();
    return doc;
  }

  public async getDocumentById(docId: string): Promise<AffidavitDocumentRecord | null> {
    if (this.pool) {
      try {
        const res = await this.pool.query('SELECT * FROM affidavit_documents WHERE id = $1 LIMIT 1', [docId]);
        if (res.rows.length === 0) return null;
        return this.mapDocumentRow(res.rows[0]);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return this.store.documents.find((d) => d.id === docId) || null;
  }

  public async listDocumentsForUser(userId: string): Promise<AffidavitDocumentRecord[]> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          'SELECT * FROM affidavit_documents WHERE user_id = $1 ORDER BY created_at DESC',
          [userId]
        );
        return res.rows.map((r) => this.mapDocumentRow(r));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return this.store.documents.filter((d) => d.userId === userId);
  }

  public async deleteDocumentRecord(docId: string): Promise<void> {
    if (this.pool) {
      try {
        await this.pool.query('DELETE FROM affidavit_documents WHERE id = $1', [docId]);
        return;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    this.store.documents = this.store.documents.filter((d) => d.id !== docId);
    this.saveLocalStore();
  }

  public async linkDocumentsToApplication(docIds: string[], applicationId: string, userId: string): Promise<void> {
    const unique = Array.from(new Set(docIds.filter(Boolean)));
    if (unique.length === 0) return;

    if (this.pool) {
      try {
        await this.pool.query(
          'UPDATE affidavit_documents SET application_id = $1 WHERE id = ANY($2::text[]) AND user_id = $3',
          [applicationId, unique, userId]
        );
        return;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    for (const d of this.store.documents) {
      if (unique.includes(d.id) && d.userId === userId) {
        d.applicationId = applicationId;
      }
    }
    this.saveLocalStore();
  }

  private mapPaymentRow(row: any): AffidavitPaymentRecord {
    return {
      id: row.id,
      userId: row.user_id ?? row.userId,
      affidavitServiceId: row.affidavit_service_id ?? row.affidavitServiceId,
      affidavitTitle: row.affidavit_title ?? row.affidavitTitle ?? undefined,
      reference: row.reference,
      gateway: 'paystack',
      amountKobo: Number(row.amount_kobo ?? row.amountKobo ?? 0),
      amountNgn: Number(row.amount_ngn ?? row.amountNgn ?? 0),
      currency: 'NGN',
      status: row.status,
      applicationId: row.application_id ?? row.applicationId ?? null,
      gatewayResponse: row.gateway_response ?? row.gatewayResponse ?? null,
      verifiedAt:
        row.verified_at instanceof Date ? row.verified_at.toISOString() : (row.verified_at ?? row.verifiedAt ?? null),
      createdAt:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? row.createdAt ?? '')
    };
  }

  public async createPayment(payment: AffidavitPaymentRecord): Promise<AffidavitPaymentRecord> {
    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO affidavit_payments (
            id, user_id, affidavit_service_id, reference, gateway,
            amount_kobo, amount_ngn, currency, status, application_id, gateway_response, verified_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            payment.id,
            payment.userId,
            payment.affidavitServiceId,
            payment.reference,
            payment.gateway,
            payment.amountKobo,
            payment.amountNgn,
            payment.currency,
            payment.status,
            payment.applicationId || null,
            payment.gatewayResponse ? JSON.stringify(payment.gatewayResponse) : null,
            payment.verifiedAt || null
          ]
        );
        return (await this.findPaymentById(payment.id)) || payment;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    this.store.payments.unshift(payment);
    this.saveLocalStore();
    return payment;
  }

  public async findPaymentById(id: string): Promise<AffidavitPaymentRecord | null> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          `SELECT p.*, s.title AS affidavit_title
           FROM affidavit_payments p
           LEFT JOIN affidavit_services s ON s.id = p.affidavit_service_id
           WHERE p.id = $1 LIMIT 1`,
          [id]
        );
        if (res.rows.length === 0) return null;
        return this.mapPaymentRow(res.rows[0]);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    const found = this.store.payments.find((p) => p.id === id);
    if (!found) return null;
    const svc = this.store.services.find((s) => s.id === found.affidavitServiceId);
    return { ...found, affidavitTitle: found.affidavitTitle || svc?.title };
  }

  public async findPaymentByReference(reference: string): Promise<AffidavitPaymentRecord | null> {
    const clean = reference.trim();
    if (this.pool) {
      try {
        const res = await this.pool.query(
          `SELECT p.*, s.title AS affidavit_title
           FROM affidavit_payments p
           LEFT JOIN affidavit_services s ON s.id = p.affidavit_service_id
           WHERE p.reference = $1 LIMIT 1`,
          [clean]
        );
        if (res.rows.length === 0) return null;
        return this.mapPaymentRow(res.rows[0]);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    const found = this.store.payments.find((p) => p.reference === clean);
    if (!found) return null;
    const svc = this.store.services.find((s) => s.id === found.affidavitServiceId);
    return { ...found, affidavitTitle: found.affidavitTitle || svc?.title };
  }

  public async updatePaymentStatus(
    paymentId: string,
    status: AffidavitPaymentStatus,
    gatewayResponse?: Record<string, unknown> | null
  ): Promise<AffidavitPaymentRecord | null> {
    const verifiedAt = status === 'verified' ? new Date().toISOString() : null;
    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE affidavit_payments SET
            status = $2,
            gateway_response = COALESCE($3, gateway_response),
            verified_at = COALESCE($4, verified_at)
           WHERE id = $1`,
          [paymentId, status, gatewayResponse ? JSON.stringify(gatewayResponse) : null, verifiedAt]
        );
        return await this.findPaymentById(paymentId);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.store.payments.findIndex((p) => p.id === paymentId);
    if (idx === -1) return null;
    this.store.payments[idx] = {
      ...this.store.payments[idx],
      status,
      gatewayResponse: gatewayResponse !== undefined ? gatewayResponse : this.store.payments[idx].gatewayResponse,
      verifiedAt: verifiedAt || this.store.payments[idx].verifiedAt
    };
    this.saveLocalStore();
    return await this.findPaymentById(paymentId);
  }

  public async findAvailableVerifiedPaymentForService(
    userId: string,
    affidavitServiceId: string
  ): Promise<AffidavitPaymentRecord | null> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          `SELECT p.*, s.title AS affidavit_title
           FROM affidavit_payments p
           LEFT JOIN affidavit_services s ON s.id = p.affidavit_service_id
           WHERE p.user_id = $1
             AND p.affidavit_service_id = $2
             AND p.status = 'verified'
             AND (p.application_id IS NULL OR p.application_id = '')
           ORDER BY p.verified_at DESC NULLS LAST, p.created_at DESC
           LIMIT 1`,
          [userId, affidavitServiceId]
        );
        if (res.rows.length === 0) return null;
        return this.mapPaymentRow(res.rows[0]);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const match = this.store.payments.find(
      (p) =>
        p.userId === userId &&
        p.affidavitServiceId === affidavitServiceId &&
        p.status === 'verified' &&
        !p.applicationId
    );
    if (!match) return null;
    const svc = this.store.services.find((s) => s.id === match.affidavitServiceId);
    return { ...match, affidavitTitle: match.affidavitTitle || svc?.title };
  }

  public async linkPaymentToApplication(paymentId: string, applicationId: string): Promise<void> {
    if (this.pool) {
      try {
        await this.pool.query('UPDATE affidavit_payments SET application_id = $2 WHERE id = $1', [
          paymentId,
          applicationId
        ]);
        return;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.store.payments.findIndex((p) => p.id === paymentId);
    if (idx !== -1) {
      this.store.payments[idx].applicationId = applicationId;
      this.saveLocalStore();
    }
  }

  public async listPaymentsByUser(userId: string): Promise<AffidavitPaymentRecord[]> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          `SELECT p.*, s.title AS affidavit_title
           FROM affidavit_payments p
           LEFT JOIN affidavit_services s ON s.id = p.affidavit_service_id
           WHERE p.user_id = $1
           ORDER BY p.created_at DESC`,
          [userId]
        );
        return res.rows.map((r) => this.mapPaymentRow(r));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    return this.store.payments
      .filter((p) => p.userId === userId)
      .map((p) => {
        const svc = this.store.services.find((s) => s.id === p.affidavitServiceId);
        return { ...p, affidavitTitle: p.affidavitTitle || svc?.title };
      });
  }

  public async listAllPayments(): Promise<
    (AffidavitPaymentRecord & { userFullName?: string; userEmail?: string })[]
  > {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          `SELECT p.*, s.title AS affidavit_title, u.full_name AS user_full_name, u.email AS user_email
           FROM affidavit_payments p
           LEFT JOIN affidavit_services s ON s.id = p.affidavit_service_id
           LEFT JOIN user_profiles u ON u.id = p.user_id
           ORDER BY p.created_at DESC`
        );
        return res.rows.map((r) => ({
          ...this.mapPaymentRow(r),
          userFullName: r.user_full_name || '',
          userEmail: r.user_email || ''
        }));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    return [...this.store.payments]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => {
        const svc = this.store.services.find((s) => s.id === p.affidavitServiceId);
        return {
          ...p,
          affidavitTitle: p.affidavitTitle || svc?.title,
          userFullName: '',
          userEmail: ''
        };
      });
  }

  public async deletePayment(id: string): Promise<{ deleted: boolean; code?: string; message: string }> {
    const existing = await this.findPaymentById(id);
    if (!existing) {
      return { deleted: false, code: 'NOT_FOUND', message: 'Affidavit payment record not found.' };
    }
    if (existing.status === 'verified') {
      return { deleted: false, code: 'VERIFIED', message: 'Verified payment records cannot be deleted.' };
    }
    if (existing.applicationId) {
      return { deleted: false, code: 'LINKED', message: 'Payment is linked to a submitted affidavit application.' };
    }
    if (this.pool) {
      try {
        await this.pool.query('DELETE FROM affidavit_payments WHERE id = $1', [id]);
        return { deleted: true, message: `Payment ${existing.reference} removed.` };
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    this.store.payments = this.store.payments.filter((p) => p.id !== id);
    this.saveLocalStore();
    return { deleted: true, message: `Payment ${existing.reference} removed.` };
  }

  public async createApplication(params: {
    userId: string;
    service: AffidavitServiceRecord;
    customerInfoSnapshot: Partial<CustomerAffidavitProfile>;
    answers: { fieldKey: string; fieldLabel: string; fieldValue: string }[];
    documentIds: string[];
    declarationConfirmed: boolean;
    actorName: string;
    paymentId?: string | null;
    paymentReference?: string | null;
  }): Promise<AffidavitApplicationRecord> {
    const id = `aff-app-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const year = new Date().getFullYear();
    const referenceNumber = `AFF-${year}-${String(Math.floor(100000 + Math.random() * 900000))}`;
    const now = new Date().toISOString();
    const initialStatus: AffidavitStatus = 'Pending Review';

    const answerRecords: AffidavitAnswerRecord[] = params.answers.map((a, idx) => ({
      id: `${id}-ans-${idx + 1}`,
      applicationId: id,
      fieldKey: a.fieldKey,
      fieldLabel: a.fieldLabel,
      fieldValue: String(a.fieldValue ?? '').trim()
    }));

    const historyEntry: AffidavitStatusHistoryRecord = {
      id: `${id}-hist-1`,
      applicationId: id,
      status: initialStatus,
      changedById: params.userId,
      changedByName: params.actorName,
      note: 'Application submitted by customer.',
      createdAt: now
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO affidavit_applications (
            id, reference_number, user_id, affidavit_service_id, affidavit_title_snapshot,
            status, customer_info_snapshot, declaration_confirmed, admin_notes,
            payment_id, payment_reference, submitted_at, created_at, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'',$9,$10,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
          [
            id,
            referenceNumber,
            params.userId,
            params.service.id,
            params.service.title,
            initialStatus,
            JSON.stringify(params.customerInfoSnapshot),
            params.declarationConfirmed,
            params.paymentId || null,
            params.paymentReference || null
          ]
        );

        for (const ans of answerRecords) {
          await this.pool.query(
            `INSERT INTO affidavit_application_answers (id, application_id, field_key, field_label, field_value)
             VALUES ($1,$2,$3,$4,$5)`,
            [ans.id, id, ans.fieldKey, ans.fieldLabel, ans.fieldValue]
          );
        }

        await this.linkDocumentsToApplication(params.documentIds, id, params.userId);
        if (params.paymentId) {
          await this.linkPaymentToApplication(params.paymentId, id);
        }

        await this.pool.query(
          `INSERT INTO affidavit_status_history (id, application_id, status, changed_by_id, changed_by_name, note)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [historyEntry.id, id, historyEntry.status, historyEntry.changedById, historyEntry.changedByName, historyEntry.note]
        );

        const created = await this.getApplicationById(id);
        if (created) return created;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const appRecord: AffidavitApplicationRecord = {
      id,
      referenceNumber,
      userId: params.userId,
      affidavitServiceId: params.service.id,
      affidavitTitleSnapshot: params.service.title,
      status: initialStatus,
      paymentId: params.paymentId || null,
      paymentReference: params.paymentReference || null,
      customerInfoSnapshot: params.customerInfoSnapshot,
      declarationConfirmed: params.declarationConfirmed,
      adminNotes: '',
      correctionNote: null,
      rejectionReason: null,
      finalDocumentId: null,
      submittedAt: now,
      createdAt: now,
      updatedAt: now
    };

    this.store.applications.unshift(appRecord);
    this.store.answers.push(...answerRecords);
    await this.linkDocumentsToApplication(params.documentIds, id, params.userId);
    if (params.paymentId) {
      await this.linkPaymentToApplication(params.paymentId, id);
    }
    this.store.statusHistory.unshift(historyEntry);
    this.saveLocalStore();

    return (await this.getApplicationById(id))!;
  }

  public async updateApplicationByCustomer(
    applicationId: string,
    userId: string,
    params: {
      customerInfoSnapshot: Partial<CustomerAffidavitProfile>;
      answers: { fieldKey: string; fieldLabel: string; fieldValue: string }[];
      documentIds: string[];
      declarationConfirmed: boolean;
      actorName: string;
    }
  ): Promise<AffidavitApplicationRecord | null> {
    const existing = await this.getApplicationById(applicationId);
    if (!existing || existing.userId !== userId) return null;

    const now = new Date().toISOString();
    const answerRecords: AffidavitAnswerRecord[] = params.answers.map((a, idx) => ({
      id: `${applicationId}-ans-${Date.now()}-${idx + 1}`,
      applicationId,
      fieldKey: a.fieldKey,
      fieldLabel: a.fieldLabel,
      fieldValue: String(a.fieldValue ?? '').trim()
    }));

    const historyEntry: AffidavitStatusHistoryRecord = {
      id: `${applicationId}-hist-${Date.now()}`,
      applicationId,
      status: 'Pending Review',
      changedById: userId,
      changedByName: params.actorName,
      note: 'Updated and resubmitted by customer.',
      createdAt: now
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE affidavit_applications SET
            status = 'Pending Review',
            customer_info_snapshot = $2,
            declaration_confirmed = $3,
            correction_note = NULL,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
          [applicationId, JSON.stringify(params.customerInfoSnapshot), params.declarationConfirmed]
        );

        await this.pool.query('DELETE FROM affidavit_application_answers WHERE application_id = $1', [applicationId]);
        for (const ans of answerRecords) {
          await this.pool.query(
            `INSERT INTO affidavit_application_answers (id, application_id, field_key, field_label, field_value)
             VALUES ($1,$2,$3,$4,$5)`,
            [ans.id, applicationId, ans.fieldKey, ans.fieldLabel, ans.fieldValue]
          );
        }

        await this.linkDocumentsToApplication(params.documentIds, applicationId, userId);

        await this.pool.query(
          `INSERT INTO affidavit_status_history (id, application_id, status, changed_by_id, changed_by_name, note)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [historyEntry.id, applicationId, historyEntry.status, historyEntry.changedById, historyEntry.changedByName, historyEntry.note]
        );

        return await this.getApplicationById(applicationId);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.store.applications.findIndex((a) => a.id === applicationId);
    if (idx !== -1) {
      this.store.applications[idx] = {
        ...this.store.applications[idx],
        status: 'Pending Review',
        customerInfoSnapshot: params.customerInfoSnapshot,
        declarationConfirmed: params.declarationConfirmed,
        correctionNote: null,
        updatedAt: now
      };
    }
    this.store.answers = [...this.store.answers.filter((a) => a.applicationId !== applicationId), ...answerRecords];
    await this.linkDocumentsToApplication(params.documentIds, applicationId, userId);
    this.store.statusHistory.unshift(historyEntry);
    this.saveLocalStore();
    return await this.getApplicationById(applicationId);
  }

  private async hydrateApplication(row: any, includeHistoryAndAnswers = true): Promise<AffidavitApplicationRecord> {
    const base: AffidavitApplicationRecord = {
      id: row.id,
      referenceNumber: row.reference_number ?? row.referenceNumber,
      userId: row.user_id ?? row.userId,
      affidavitServiceId: row.affidavit_service_id ?? row.affidavitServiceId,
      affidavitTitleSnapshot: row.affidavit_title_snapshot ?? row.affidavitTitleSnapshot,
      status: row.status,
      paymentId: row.payment_id ?? row.paymentId ?? null,
      paymentReference: row.payment_reference ?? row.paymentReference ?? null,
      customerInfoSnapshot: row.customer_info_snapshot ?? row.customerInfoSnapshot ?? {},
      declarationConfirmed: Boolean(row.declaration_confirmed ?? row.declarationConfirmed),
      adminNotes: row.admin_notes ?? row.adminNotes ?? '',
      correctionNote: row.correction_note ?? row.correctionNote ?? null,
      rejectionReason: row.rejection_reason ?? row.rejectionReason ?? null,
      finalDocumentId: row.final_document_id ?? row.finalDocumentId ?? null,
      submittedAt:
        row.submitted_at instanceof Date ? row.submitted_at.toISOString() : (row.submitted_at ?? row.submittedAt ?? null),
      createdAt:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? row.createdAt ?? ''),
      updatedAt:
        row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at ?? row.updatedAt ?? ''),
      userFullName: row.user_full_name ?? row.userFullName,
      userEmail: row.user_email ?? row.userEmail,
      userPhone: row.user_phone ?? row.userPhone
    };

    if (!includeHistoryAndAnswers) {
      return base;
    }

    if (this.pool) {
      const [ansRes, docRes, histRes] = await Promise.all([
        this.pool.query('SELECT * FROM affidavit_application_answers WHERE application_id = $1 ORDER BY id ASC', [base.id]),
        this.pool.query('SELECT * FROM affidavit_documents WHERE application_id = $1 ORDER BY created_at DESC', [base.id]),
        this.pool.query('SELECT * FROM affidavit_status_history WHERE application_id = $1 ORDER BY created_at DESC', [base.id])
      ]);

      base.answers = ansRes.rows.map((a) => ({
        id: a.id,
        applicationId: a.application_id,
        fieldKey: a.field_key,
        fieldLabel: a.field_label,
        fieldValue: a.field_value
      }));
      base.documents = docRes.rows.map((d) => {
        const mapped = this.mapDocumentRow(d);
        delete mapped.storedRelativePath;
        return mapped;
      });
      base.finalDocument =
        (base.finalDocumentId && base.documents.find((d) => d.id === base.finalDocumentId)) ||
        base.documents.find((d) => d.isFinalProcessed) ||
        null;
      base.statusHistory = histRes.rows.map((h) => ({
        id: h.id,
        applicationId: h.application_id,
        status: h.status,
        changedById: h.changed_by_id,
        changedByName: h.changed_by_name,
        note: h.note,
        createdAt: h.created_at instanceof Date ? h.created_at.toISOString() : String(h.created_at || '')
      }));
      return base;
    }

    base.answers = this.store.answers.filter((a) => a.applicationId === base.id);
    base.documents = this.store.documents
      .filter((d) => d.applicationId === base.id)
      .map((d) => {
        const clone = { ...d };
        delete clone.storedRelativePath;
        return clone;
      });
    base.finalDocument =
      (base.finalDocumentId && base.documents.find((d) => d.id === base.finalDocumentId)) ||
      base.documents.find((d) => d.isFinalProcessed) ||
      null;
    base.statusHistory = this.store.statusHistory
      .filter((h) => h.applicationId === base.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return base;
  }

  public async getApplicationById(id: string): Promise<AffidavitApplicationRecord | null> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          `SELECT a.*, u.full_name AS user_full_name, u.email AS user_email, u.phone_number AS user_phone
           FROM affidavit_applications a
           LEFT JOIN user_profiles u ON u.id = a.user_id
           WHERE a.id = $1 LIMIT 1`,
          [id]
        );
        if (res.rows.length === 0) return null;
        return await this.hydrateApplication(res.rows[0], true);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const app = this.store.applications.find((a) => a.id === id);
    if (!app) return null;
    return await this.hydrateApplication(app, true);
  }

  public async listApplicationsByUser(userId: string): Promise<AffidavitApplicationRecord[]> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          `SELECT a.*, u.full_name AS user_full_name, u.email AS user_email, u.phone_number AS user_phone
           FROM affidavit_applications a
           LEFT JOIN user_profiles u ON u.id = a.user_id
           WHERE a.user_id = $1
           ORDER BY a.created_at DESC`,
          [userId]
        );
        return await Promise.all(res.rows.map((r) => this.hydrateApplication(r, true)));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const apps = this.store.applications.filter((a) => a.userId === userId);
    return await Promise.all(apps.map((a) => this.hydrateApplication(a, true)));
  }

  public async listAllApplicationsForAdmin(filters?: {
    search?: string;
    serviceId?: string;
    status?: string;
  }): Promise<AffidavitApplicationRecord[]> {
    let list: AffidavitApplicationRecord[] = [];

    if (this.pool) {
      try {
        const conditions: string[] = [];
        const params: any[] = [];
        if (filters?.serviceId) {
          params.push(filters.serviceId);
          conditions.push(`a.affidavit_service_id = $${params.length}`);
        }
        if (filters?.status && filters.status !== 'All') {
          params.push(filters.status);
          conditions.push(`a.status = $${params.length}`);
        }
        const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const res = await this.pool.query(
          `SELECT a.*, u.full_name AS user_full_name, u.email AS user_email, u.phone_number AS user_phone
           FROM affidavit_applications a
           LEFT JOIN user_profiles u ON u.id = a.user_id
           ${whereSql}
           ORDER BY a.created_at DESC`,
          params
        );
        list = await Promise.all(res.rows.map((r) => this.hydrateApplication(r, true)));
      } catch (err) {
        this.handlePgFailure(err);
      }
    } else {
      let rawList = this.store.applications;
      if (filters?.serviceId) rawList = rawList.filter((a) => a.affidavitServiceId === filters.serviceId);
      if (filters?.status && filters.status !== 'All') rawList = rawList.filter((a) => a.status === filters.status);
      list = await Promise.all(rawList.map((a) => this.hydrateApplication(a, true)));
    }

    const q = (filters?.search || '').trim().toLowerCase();
    if (q) {
      list = list.filter((item) => {
        const snap = item.customerInfoSnapshot || {};
        const customerName = `${snap.firstName || ''} ${snap.middleName || ''} ${snap.surname || ''}`.toLowerCase();
        return (
          item.referenceNumber.toLowerCase().includes(q) ||
          customerName.includes(q) ||
          (item.userFullName || '').toLowerCase().includes(q) ||
          (item.userEmail || '').toLowerCase().includes(q) ||
          item.affidavitTitleSnapshot.toLowerCase().includes(q)
        );
      });
    }

    return list;
  }

  public async updateApplicationByAdmin(
    applicationId: string,
    params: {
      status?: AffidavitStatus;
      adminNotes?: string;
      correctionNote?: string | null;
      rejectionReason?: string | null;
      finalDocumentId?: string | null;
      adminId: string;
      adminName: string;
      historyNote?: string;
    }
  ): Promise<AffidavitApplicationRecord | null> {
    const existing = await this.getApplicationById(applicationId);
    if (!existing) return null;

    const nextStatus = params.status || existing.status;
    const nextAdminNotes = params.adminNotes !== undefined ? params.adminNotes : existing.adminNotes;
    const nextCorrection = params.correctionNote !== undefined ? params.correctionNote : existing.correctionNote;
    const nextRejection = params.rejectionReason !== undefined ? params.rejectionReason : existing.rejectionReason;
    const nextFinalDocId = params.finalDocumentId !== undefined ? params.finalDocumentId : existing.finalDocumentId;
    const now = new Date().toISOString();

    const shouldRecordHistory = Boolean(params.status || params.historyNote || params.finalDocumentId);
    const historyEntry: AffidavitStatusHistoryRecord | null = shouldRecordHistory
      ? {
          id: `${applicationId}-hist-${Date.now()}`,
          applicationId,
          status: nextStatus,
          changedById: params.adminId,
          changedByName: params.adminName,
          note:
            params.historyNote ||
            (params.correctionNote
              ? `Correction requested: ${params.correctionNote}`
              : params.rejectionReason
              ? `Rejected: ${params.rejectionReason}`
              : `Status updated to ${nextStatus}`),
          createdAt: now
        }
      : null;

    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE affidavit_applications SET
            status = $2,
            admin_notes = $3,
            correction_note = $4,
            rejection_reason = $5,
            final_document_id = $6,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
          [applicationId, nextStatus, nextAdminNotes, nextCorrection || null, nextRejection || null, nextFinalDocId || null]
        );
        if (historyEntry) {
          await this.pool.query(
            `INSERT INTO affidavit_status_history (id, application_id, status, changed_by_id, changed_by_name, note)
             VALUES ($1,$2,$3,$4,$5,$6)`,
            [historyEntry.id, applicationId, historyEntry.status, historyEntry.changedById, historyEntry.changedByName, historyEntry.note]
          );
        }
        return await this.getApplicationById(applicationId);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.store.applications.findIndex((a) => a.id === applicationId);
    if (idx !== -1) {
      this.store.applications[idx] = {
        ...this.store.applications[idx],
        status: nextStatus,
        adminNotes: nextAdminNotes,
        correctionNote: nextCorrection || null,
        rejectionReason: nextRejection || null,
        finalDocumentId: nextFinalDocId || null,
        updatedAt: now
      };
    }
    if (historyEntry) {
      this.store.statusHistory.unshift(historyEntry);
    }
    this.saveLocalStore();
    return await this.getApplicationById(applicationId);
  }
}
