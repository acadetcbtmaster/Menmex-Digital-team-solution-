import fs from 'fs';
import path from 'path';
import type pg from 'pg';
import { AFFIDAVIT_CATALOG_SEED } from './affidavitCatalogSeed.ts';
import {
  buildLgaIdentificationServiceSeed,
  buildLgaIdentificationTemplateSeed,
  LGA_IDENTIFICATION_SERVICE_ID,
  LGA_IDENTIFICATION_SERVICE_SLUG,
  LGA_IDENTIFICATION_TEMPLATE_ID
} from './lgaIdentificationSeed.ts';
import {
  ACADEMIC_CLEARANCE_CATEGORY_ID,
  BIRTH_CERTIFICATE_SERVICE_ID,
  BIRTH_CERTIFICATE_SERVICE_SLUG,
  buildBirthCertificateServiceSeed
} from './birthCertificateSeed.ts';
import {
  buildNimcNinServiceSeed,
  NIMC_NIN_SERVICE_ID,
  NIMC_NIN_SERVICE_SLUG
} from './nimcNinSeed.ts';
import {
  buildNinInfoSummaryServiceSeed,
  buildNinInfoSummaryTemplateSeed,
  NIN_INFO_SUMMARY_SERVICE_ID,
  NIN_INFO_SUMMARY_SERVICE_SLUG,
  NIN_INFO_SUMMARY_TEMPLATE_ID
} from './ninInfoSummarySeed.ts';
import { sanitizeDependentConfig, wouldCreateCycle } from '../src/utils/dependentFields.ts';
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
  ApplicationNoteExchange,
  CustomerAffidavitProfile,
  DeliveryFieldConfig,
  DocumentTemplateRecord,
  DynamicFieldType,
  FulfilmentMethod,
  FulfilmentPayload,
  ManualDeliveryRecord,
  ServiceGeneratedDocumentRecord
} from '../src/types/affidavit.ts';

const VALID_FIELD_TYPES: DynamicFieldType[] = [
  'text',
  'textarea',
  'number',
  'date',
  'select',
  'radio',
  'checkbox_group',
  'yes_no',
  'file',
  'image',
  'document',
  'signature',
  'tel'
];

const VALID_FULFILMENT_METHODS: FulfilmentMethod[] = [
  'automatic_pdf',
  'manual_digital_delivery',
  'admin_processing',
  'digital_product',
  'external_service'
];

interface LocalAffidavitStore {
  customerProfiles: CustomerAffidavitProfile[];
  services: AffidavitServiceRecord[];
  fieldConfigs: AffidavitFieldConfig[];
  templates: DocumentTemplateRecord[];
  generatedDocuments: ServiceGeneratedDocumentRecord[];
  manualDeliveries: ManualDeliveryRecord[];
  applications: AffidavitApplicationRecord[];
  answers: AffidavitAnswerRecord[];
  documents: AffidavitDocumentRecord[];
  statusHistory: AffidavitStatusHistoryRecord[];
  payments: AffidavitPaymentRecord[];
  serviceImages?: Record<string, { imageUrl: string; imageMime: string; imagePath: string }>;
  pricingMigratedV2?: boolean;
  catalogSeeded?: boolean;
}

export class AffidavitRepository {
  private pool: pg.Pool | null;
  private localFile: string;
  private store: LocalAffidavitStore;
  private lastInitError: string | null = null;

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

  public getLastInitError(): string | null {
    return this.lastInitError;
  }

  private createEmptySeededStore(): LocalAffidavitStore {
    const services: AffidavitServiceRecord[] = AFFIDAVIT_CATALOG_SEED.map(({ fields: _f, ...svc }) => ({
      ...svc,
      categoryId: svc.categoryId || 'cat-affidavits-attestations',
      fulfilmentMethod: svc.fulfilmentMethod || 'admin_processing',
      estimatedMinutes: svc.estimatedMinutes ?? 15,
      iconName: svc.iconName || 'FileText'
    }));
    const fieldConfigs: AffidavitFieldConfig[] = AFFIDAVIT_CATALOG_SEED.flatMap((svc) => svc.fields || []);
    const lgaSeed = buildLgaIdentificationServiceSeed();
    const academicCatId = this.resolveLocalAcademicCategoryId();
    const birthSeed = buildBirthCertificateServiceSeed(academicCatId);
    const nimcSeed = buildNimcNinServiceSeed(academicCatId);
    const ninInfoSeed = buildNinInfoSummaryServiceSeed(academicCatId);
    return {
      customerProfiles: [],
      services: [...services, lgaSeed.service, birthSeed.service, nimcSeed.service, ninInfoSeed.service],
      fieldConfigs: [
        ...fieldConfigs,
        ...lgaSeed.fields,
        ...birthSeed.fields,
        ...nimcSeed.fields,
        ...ninInfoSeed.fields
      ],
      templates: [buildLgaIdentificationTemplateSeed(), buildNinInfoSummaryTemplateSeed()],
      generatedDocuments: [],
      manualDeliveries: [],
      applications: [],
      answers: [],
      documents: [],
      statusHistory: [],
      payments: [],
      pricingMigratedV2: true,
      catalogSeeded: true
    };
  }

  private resolveLocalAcademicCategoryId(): string {
    try {
      const attFile = path.resolve(process.cwd(), 'data', 'attestation_db.json');
      if (fs.existsSync(attFile)) {
        const parsed = JSON.parse(fs.readFileSync(attFile, 'utf-8'));
        const cats = Array.isArray(parsed?.documentCategories) ? parsed.documentCategories : [];
        const match = cats.find(
          (c: any) =>
            /academic\s*&?\s*clearance/i.test(String(c?.title || '')) ||
            /academic.*clearance/i.test(String(c?.slug || ''))
        );
        if (match?.id) return String(match.id);
      }
    } catch {
      // fall through to default category id
    }
    return ACADEMIC_CLEARANCE_CATEGORY_ID;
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

        const existingTemplates: DocumentTemplateRecord[] = Array.isArray(raw.templates) ? raw.templates : [];
        let templatesMutated = false;
        const freshLgaTpl = buildLgaIdentificationTemplateSeed();
        const existingLgaTplIdx = existingTemplates.findIndex((t) => t.id === LGA_IDENTIFICATION_TEMPLATE_ID);
        if (existingLgaTplIdx === -1) {
          existingTemplates.unshift(freshLgaTpl);
          templatesMutated = true;
        } else if (existingTemplates[existingLgaTplIdx].name === 'Letter of Identification (Igbo Etiti LGA Exact)') {
          existingTemplates[existingLgaTplIdx] = {
            ...existingTemplates[existingLgaTplIdx],
            ...freshLgaTpl,
            createdAt: existingTemplates[existingLgaTplIdx].createdAt || freshLgaTpl.createdAt
          };
          templatesMutated = true;
        }

        const freshNinInfoTpl = buildNinInfoSummaryTemplateSeed();
        const existingNinInfoTplIdx = existingTemplates.findIndex((t) => t.id === NIN_INFO_SUMMARY_TEMPLATE_ID);
        if (existingNinInfoTplIdx === -1) {
          existingTemplates.push(freshNinInfoTpl);
          templatesMutated = true;
        } else {
          const curTpl = existingTemplates[existingNinInfoTplIdx];
          if (
            curTpl.name === 'NIN Information Summary (Compact Horizontal Card)' ||
            curTpl.headerBannerText === 'MenMex Digital Solution Team' ||
            !curTpl.fieldMappings?.configuredIssueDate
          ) {
            existingTemplates[existingNinInfoTplIdx] = {
              ...curTpl,
              ...freshNinInfoTpl,
              fieldMappings: {
                ...freshNinInfoTpl.fieldMappings,
                ...(curTpl.fieldMappings?.configuredIssueDate
                  ? { configuredIssueDate: curTpl.fieldMappings.configuredIssueDate }
                  : {})
              },
              createdAt: curTpl.createdAt || freshNinInfoTpl.createdAt
            };
            templatesMutated = true;
          }
        }

        const lgaSeed = buildLgaIdentificationServiceSeed();
        const hasLgaService = Array.from(svcMap.values()).some(
          (s) =>
            s.id === LGA_IDENTIFICATION_SERVICE_ID ||
            s.slug === LGA_IDENTIFICATION_SERVICE_SLUG ||
            s.title.toLowerCase() === lgaSeed.service.title.toLowerCase()
        );
        let lgaSvcAdded = false;
        if (!hasLgaService) {
          svcMap.set(lgaSeed.service.id, lgaSeed.service);
          for (const f of lgaSeed.fields) {
            if (!fldMap.has(f.id)) fldMap.set(f.id, f);
          }
          lgaSvcAdded = true;
        } else if (svcMap.has(LGA_IDENTIFICATION_SERVICE_ID)) {
          const existingSvc = svcMap.get(LGA_IDENTIFICATION_SERVICE_ID)!;
          if (
            Array.isArray(existingSvc.requiredCustomerFields) &&
            existingSvc.requiredCustomerFields.includes('townOfOrigin') &&
            existingSvc.templateId === LGA_IDENTIFICATION_TEMPLATE_ID
          ) {
            svcMap.set(LGA_IDENTIFICATION_SERVICE_ID, {
              ...existingSvc,
              description: lgaSeed.service.description,
              instructions: lgaSeed.service.instructions,
              requiredCustomerFields: existingSvc.requiredCustomerFields.filter((k) => k !== 'townOfOrigin')
            });
            lgaSvcAdded = true;
          }
          for (const f of lgaSeed.fields) {
            if (!fldMap.has(f.id)) {
              fldMap.set(f.id, f);
              lgaSvcAdded = true;
            } else {
              const existingFld = fldMap.get(f.id)!;
              if (f.id === 'fld-lga-id-community' && existingFld.placeholder === 'e.g., Ukehe Community') {
                fldMap.set(f.id, {
                  ...existingFld,
                  placeholder: f.placeholder,
                  helpText: f.helpText
                });
                lgaSvcAdded = true;
              }
            }
          }
        }

        const birthCategoryId = this.resolveLocalAcademicCategoryId();
        const birthSeed = buildBirthCertificateServiceSeed(birthCategoryId);
        const existingBirthSvc = Array.from(svcMap.values()).find(
          (s) =>
            s.id === BIRTH_CERTIFICATE_SERVICE_ID ||
            s.slug === BIRTH_CERTIFICATE_SERVICE_SLUG ||
            s.title.toLowerCase() === birthSeed.service.title.toLowerCase()
        );
        let birthSvcMutated = false;
        if (!existingBirthSvc) {
          svcMap.set(birthSeed.service.id, birthSeed.service);
          for (const f of birthSeed.fields) {
            if (!fldMap.has(f.id)) fldMap.set(f.id, f);
          }
          birthSvcMutated = true;
        }

        const nimcSeed = buildNimcNinServiceSeed(birthCategoryId);
        const existingNimcSvc = Array.from(svcMap.values()).find(
          (s) =>
            s.id === NIMC_NIN_SERVICE_ID ||
            s.slug === NIMC_NIN_SERVICE_SLUG ||
            s.title.toLowerCase() === nimcSeed.service.title.toLowerCase()
        );
        let nimcSvcMutated = false;
        if (!existingNimcSvc) {
          svcMap.set(nimcSeed.service.id, nimcSeed.service);
          for (const f of nimcSeed.fields) {
            if (!fldMap.has(f.id)) fldMap.set(f.id, f);
          }
          nimcSvcMutated = true;
        }

        const ninInfoSeed = buildNinInfoSummaryServiceSeed(birthCategoryId);
        const existingNinInfoSvc = Array.from(svcMap.values()).find(
          (s) =>
            s.id === NIN_INFO_SUMMARY_SERVICE_ID ||
            s.slug === NIN_INFO_SUMMARY_SERVICE_SLUG ||
            s.title.toLowerCase() === ninInfoSeed.service.title.toLowerCase()
        );
        let ninInfoSvcMutated = false;
        if (!existingNinInfoSvc) {
          svcMap.set(ninInfoSeed.service.id, ninInfoSeed.service);
          for (const f of ninInfoSeed.fields) {
            if (!fldMap.has(f.id)) fldMap.set(f.id, f);
          }
          ninInfoSvcMutated = true;
        } else if (existingNinInfoSvc.id === NIN_INFO_SUMMARY_SERVICE_ID) {
          const obsoleteFieldKeys = new Set(['tax_id_ref', 'issue_date', 'additional_notes']);
          const hasObsoleteFields = Array.from(fldMap.values()).some(
            (f) => f.affidavitServiceId === NIN_INFO_SUMMARY_SERVICE_ID && obsoleteFieldKeys.has(f.fieldKey)
          );
          const hasLegacyCustomerFields =
            Array.isArray(existingNinInfoSvc.requiredCustomerFields) &&
            (existingNinInfoSvc.requiredCustomerFields.includes('dateOfBirth') ||
              existingNinInfoSvc.requiredCustomerFields.includes('phoneNumber') ||
              existingNinInfoSvc.requiredCustomerFields.includes('email'));
          const existingNinField = fldMap.get('fld-nin-info-nin');
          const needsNinValidationUpgrade = Boolean(existingNinField && !existingNinField.isRequired);

          if (hasObsoleteFields || hasLegacyCustomerFields || needsNinValidationUpgrade || !existingNinInfoSvc.configuredIssueDate) {
            svcMap.set(NIN_INFO_SUMMARY_SERVICE_ID, {
              ...existingNinInfoSvc,
              description: ninInfoSeed.service.description,
              instructions: ninInfoSeed.service.instructions,
              processingInfo: ninInfoSeed.service.processingInfo,
              configuredIssueDate:
                existingNinInfoSvc.configuredIssueDate || ninInfoSeed.service.configuredIssueDate,
              requiredCustomerFields: ninInfoSeed.service.requiredCustomerFields,
              optionalCustomerFields: ninInfoSeed.service.optionalCustomerFields,
              requiresPassportPhoto: true
            });
            for (const [k, f] of Array.from(fldMap.entries())) {
              if (f.affidavitServiceId === NIN_INFO_SUMMARY_SERVICE_ID && obsoleteFieldKeys.has(f.fieldKey)) {
                fldMap.delete(k);
              }
            }
            for (const seedFld of ninInfoSeed.fields) {
              fldMap.set(seedFld.id, seedFld);
            }
            ninInfoSvcMutated = true;
          }
        }

        const migrated: LocalAffidavitStore = {
          customerProfiles: Array.isArray(raw.customerProfiles) ? raw.customerProfiles : [],
          services: Array.from(svcMap.values()).sort((a, b) => a.numberOrder - b.numberOrder),
          fieldConfigs: Array.from(fldMap.values()).sort((a, b) => a.sortOrder - b.sortOrder),
          templates: existingTemplates,
          generatedDocuments: Array.isArray(raw.generatedDocuments) ? raw.generatedDocuments : [],
          manualDeliveries: Array.isArray(raw.manualDeliveries) ? raw.manualDeliveries : [],
          applications: Array.isArray(raw.applications) ? raw.applications : [],
          answers: Array.isArray(raw.answers) ? raw.answers : [],
          documents: Array.isArray(raw.documents) ? raw.documents : [],
          statusHistory: Array.isArray(raw.statusHistory) ? raw.statusHistory : [],
          payments: Array.isArray(raw.payments) ? raw.payments : [],
          serviceImages: raw.serviceImages && typeof raw.serviceImages === 'object' ? raw.serviceImages : {},
          pricingMigratedV2: true,
          catalogSeeded: true
        };
        if (
          shouldUpgradeSeedPricing ||
          !raw.catalogSeeded ||
          templatesMutated ||
          lgaSvcAdded ||
          birthSvcMutated ||
          nimcSvcMutated ||
          ninInfoSvcMutated
        ) {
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

      const migration003Path = path.resolve(process.cwd(), 'migrations', '003_universal_document_engine.sql');
      if (fs.existsSync(migration003Path)) {
        const sql003 = fs.readFileSync(migration003Path, 'utf-8');
        await this.pool.query(sql003);
      }

      const migration004Path = path.resolve(process.cwd(), 'migrations', '004_manual_digital_delivery.sql');
      if (fs.existsSync(migration004Path)) {
        const sql004 = fs.readFileSync(migration004Path, 'utf-8');
        await this.pool.query(sql004);
      }

      const migration005Path = path.resolve(process.cwd(), 'migrations', '005_service_images.sql');
      if (fs.existsSync(migration005Path)) {
        const sql005 = fs.readFileSync(migration005Path, 'utf-8');
        await this.pool.query(sql005);
      }

      const migration007Path = path.resolve(process.cwd(), 'migrations', '007_birth_certificate_processing.sql');
      if (fs.existsSync(migration007Path)) {
        const sql007 = fs.readFileSync(migration007Path, 'utf-8');
        await this.pool.query(sql007);
      } else {
        await this.pool.query(
          `ALTER TABLE affidavit_services
             ADD COLUMN IF NOT EXISTS optional_customer_fields JSONB NOT NULL DEFAULT '[]'::jsonb;`
        );
      }

      // Idempotently seed the dynamic LGA Letter of Identification template & service (never overwrites admin edits)
      const lgaTpl = buildLgaIdentificationTemplateSeed();
      await this.pool.query(
        `INSERT INTO document_templates (
          id, name, description, header_banner_text, sub_header_text, recipient_block,
          document_title, body_blocks, footer_signature_text, font_family,
          title_font_size, body_font_size, line_gap,
          margin_top, margin_right, margin_bottom, margin_left,
          show_reference_header, show_submission_date, field_mappings,
          sample_file_name, sample_file_mime, sample_file_path, is_active
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,$21,$22,$23,$24)
        ON CONFLICT (id) DO NOTHING`,
        [
          lgaTpl.id,
          lgaTpl.name,
          lgaTpl.description,
          lgaTpl.headerBannerText,
          lgaTpl.subHeaderText,
          lgaTpl.recipientBlock,
          lgaTpl.documentTitle,
          JSON.stringify(lgaTpl.bodyBlocks),
          lgaTpl.footerSignatureText,
          lgaTpl.fontFamily,
          lgaTpl.titleFontSize,
          lgaTpl.bodyFontSize,
          lgaTpl.lineGap,
          lgaTpl.marginTop,
          lgaTpl.marginRight,
          lgaTpl.marginBottom,
          lgaTpl.marginLeft,
          lgaTpl.showReferenceHeader,
          lgaTpl.showSubmissionDate,
          JSON.stringify(lgaTpl.fieldMappings),
          lgaTpl.sampleFileName,
          lgaTpl.sampleFileMime,
          lgaTpl.sampleFilePath,
          lgaTpl.isActive
        ]
      );

      // Upgrade previous unmodified seed row from hardcoded Igbo Etiti display text to dynamic placeholders
      await this.pool.query(
        `UPDATE document_templates SET
          name = $2,
          description = $3,
          header_banner_text = $4,
          sub_header_text = $5,
          body_blocks = $6::jsonb,
          footer_signature_text = $7,
          field_mappings = $8::jsonb,
          updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND name = 'Letter of Identification (Igbo Etiti LGA Exact)'`,
        [
          lgaTpl.id,
          lgaTpl.name,
          lgaTpl.description,
          lgaTpl.headerBannerText,
          lgaTpl.subHeaderText,
          JSON.stringify(lgaTpl.bodyBlocks),
          lgaTpl.footerSignatureText,
          JSON.stringify(lgaTpl.fieldMappings)
        ]
      );

      const { service: lgaSvc, fields: lgaFields } = buildLgaIdentificationServiceSeed();
      const existingLgaSvc = await this.pool.query(
        `SELECT id FROM affidavit_services
         WHERE id = $1 OR slug = $2 OR LOWER(title) = LOWER($3)
         LIMIT 1`,
        [lgaSvc.id, lgaSvc.slug, lgaSvc.title]
      );
      if (existingLgaSvc.rows.length === 0) {
        await this.pool.query(
          `INSERT INTO affidavit_services (
            id, number_order, slug, title, description, instructions, category_group,
            category_id, fulfilment_method, template_id, estimated_minutes, processing_info,
            icon_name, external_url, external_instructions,
            required_customer_fields, required_document_types,
            requires_passport_photo, requires_signature, fee_ngn, payment_required, is_active
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,$20,$21,$22)
          ON CONFLICT (id) DO NOTHING`,
          [
            lgaSvc.id,
            lgaSvc.numberOrder,
            lgaSvc.slug,
            lgaSvc.title,
            lgaSvc.description,
            lgaSvc.instructions,
            lgaSvc.categoryGroup,
            lgaSvc.categoryId || 'cat-affidavits-attestations',
            lgaSvc.fulfilmentMethod || 'automatic_pdf',
            lgaSvc.templateId || null,
            lgaSvc.estimatedMinutes ?? 15,
            lgaSvc.processingInfo || '',
            lgaSvc.iconName || 'FileText',
            lgaSvc.externalUrl || '',
            lgaSvc.externalInstructions || '',
            JSON.stringify(lgaSvc.requiredCustomerFields),
            JSON.stringify(lgaSvc.requiredDocumentTypes),
            lgaSvc.requiresPassportPhoto,
            lgaSvc.requiresSignature,
            lgaSvc.feeNgn,
            lgaSvc.paymentRequired,
            lgaSvc.isActive
          ]
        );
      }
      if (existingLgaSvc.rows.length === 0 || existingLgaSvc.rows[0].id === lgaSvc.id) {
        await this.pool.query(
          `UPDATE affidavit_services SET
            description = $2,
            instructions = $3,
            required_customer_fields = $4::jsonb
           WHERE id = $1
             AND template_id = $5
             AND required_customer_fields ? 'townOfOrigin'`,
          [
            lgaSvc.id,
            lgaSvc.description,
            lgaSvc.instructions,
            JSON.stringify(lgaSvc.requiredCustomerFields),
            lgaTpl.id
          ]
        );
        for (const fld of lgaFields) {
          await this.pool.query(
            `INSERT INTO affidavit_field_configs (
              id, affidavit_service_id, field_key, label, field_type,
              placeholder, help_text, options, is_required, sort_order
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10)
            ON CONFLICT (affidavit_service_id, field_key) DO NOTHING`,
            [
              fld.id,
              lgaSvc.id,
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
        await this.pool.query(
          `UPDATE affidavit_field_configs SET
            placeholder = $2,
            help_text = $3
           WHERE id = $1 AND placeholder = 'e.g., Ukehe Community'`,
          [
            'fld-lga-id-community',
            lgaFields[0].placeholder || '',
            lgaFields[0].helpText || ''
          ]
        );
      }

      // Resolve existing ACADEMIC & CLEARANCE DOCUMENTS category (or ensure default exists)
      let academicCategoryId = ACADEMIC_CLEARANCE_CATEGORY_ID;
      try {
        const catCheck = await this.pool.query(
          `SELECT id FROM document_categories
           WHERE id = $1
              OR slug = 'academic-clearance-documents'
              OR LOWER(title) LIKE '%academic%clearance%'
           ORDER BY sort_order ASC
           LIMIT 1`,
          [ACADEMIC_CLEARANCE_CATEGORY_ID]
        );
        if (catCheck.rows.length > 0) {
          academicCategoryId = String(catCheck.rows[0].id);
        } else {
          await this.pool.query(
            `INSERT INTO document_categories (id, slug, title, description, icon_name, sort_order, is_active, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, 2, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
             ON CONFLICT (slug) DO NOTHING`,
            [
              ACADEMIC_CLEARANCE_CATEGORY_ID,
              'academic-clearance-documents',
              'ACADEMIC & CLEARANCE DOCUMENTS',
              'Official academic, civil registration, clearance, and personal identification document processing services.',
              'GraduationCap'
            ]
          );
        }
      } catch {
        // fallback to default id if document_categories table isn't created yet
      }

      // Idempotently seed Birth Certificate Processing service (never overwrites admin edits once created)
      const { service: birthSvc, fields: birthFields } = buildBirthCertificateServiceSeed(academicCategoryId);
      const existingBirth = await this.pool.query(
        `SELECT id FROM affidavit_services
         WHERE id = $1 OR slug = $2 OR LOWER(title) = LOWER($3)
         LIMIT 1`,
        [birthSvc.id, birthSvc.slug, birthSvc.title]
      );
      if (existingBirth.rows.length === 0) {
        const maxOrderRes = await this.pool.query('SELECT COALESCE(MAX(number_order), 42)::int AS max_order FROM affidavit_services');
        const nextNum = Math.max(birthSvc.numberOrder, Number(maxOrderRes.rows[0]?.max_order || 42) + 1);
        await this.pool.query(
          `INSERT INTO affidavit_services (
            id, number_order, slug, title, description, instructions, category_group,
            category_id, fulfilment_method, template_id, estimated_minutes, processing_info,
            icon_name, external_url, external_instructions,
            required_customer_fields, optional_customer_fields, required_document_types,
            requires_passport_photo, requires_signature, fee_ngn, payment_required, is_active
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18::jsonb,$19,$20,$21,$22,$23)
          ON CONFLICT (id) DO NOTHING`,
          [
            birthSvc.id,
            nextNum,
            birthSvc.slug,
            birthSvc.title,
            birthSvc.description,
            birthSvc.instructions,
            birthSvc.categoryGroup,
            academicCategoryId,
            birthSvc.fulfilmentMethod || 'admin_processing',
            null,
            birthSvc.estimatedMinutes ?? 60,
            birthSvc.processingInfo || '',
            birthSvc.iconName || 'FileCheck2',
            '',
            '',
            JSON.stringify(birthSvc.requiredCustomerFields),
            JSON.stringify(birthSvc.optionalCustomerFields || []),
            JSON.stringify(birthSvc.requiredDocumentTypes),
            false,
            false,
            birthSvc.feeNgn,
            birthSvc.paymentRequired,
            birthSvc.isActive
          ]
        );
        for (const fld of birthFields) {
          await this.pool.query(
            `INSERT INTO affidavit_field_configs (
              id, affidavit_service_id, field_key, label, field_type,
              placeholder, help_text, options, is_required, sort_order
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10)
            ON CONFLICT (affidavit_service_id, field_key) DO NOTHING`,
            [
              fld.id,
              birthSvc.id,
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

      // Ensure private admin_tax_id column exists on affidavit_applications (self-healing + migration 009)
      const migration009Path = path.resolve(process.cwd(), 'migrations', '009_nimc_nin_slip_processing.sql');
      if (fs.existsSync(migration009Path)) {
        const sql009 = fs.readFileSync(migration009Path, 'utf-8');
        await this.pool.query(sql009);
      } else {
        await this.pool.query(
          `ALTER TABLE affidavit_applications
             ADD COLUMN IF NOT EXISTS admin_tax_id TEXT NOT NULL DEFAULT '';`
        );
      }

      // Idempotently seed NIMC NIN Slip Processing service (never overwrites admin edits once created)
      const { service: nimcSvc, fields: nimcFields } = buildNimcNinServiceSeed(academicCategoryId);
      const existingNimc = await this.pool.query(
        `SELECT id FROM affidavit_services
         WHERE id = $1 OR slug = $2 OR LOWER(title) = LOWER($3)
         LIMIT 1`,
        [nimcSvc.id, nimcSvc.slug, nimcSvc.title]
      );
      if (existingNimc.rows.length === 0) {
        const maxOrderRes = await this.pool.query('SELECT COALESCE(MAX(number_order), 43)::int AS max_order FROM affidavit_services');
        const nextNum = Math.max(nimcSvc.numberOrder, Number(maxOrderRes.rows[0]?.max_order || 43) + 1);
        await this.pool.query(
          `INSERT INTO affidavit_services (
            id, number_order, slug, title, description, instructions, category_group,
            category_id, fulfilment_method, template_id, estimated_minutes, processing_info,
            icon_name, external_url, external_instructions,
            required_customer_fields, optional_customer_fields, required_document_types,
            requires_passport_photo, requires_signature, fee_ngn, payment_required, is_active
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18::jsonb,$19,$20,$21,$22,$23)
          ON CONFLICT (id) DO NOTHING`,
          [
            nimcSvc.id,
            nextNum,
            nimcSvc.slug,
            nimcSvc.title,
            nimcSvc.description,
            nimcSvc.instructions,
            nimcSvc.categoryGroup,
            academicCategoryId,
            nimcSvc.fulfilmentMethod || 'admin_processing',
            null,
            nimcSvc.estimatedMinutes ?? 45,
            nimcSvc.processingInfo || '',
            nimcSvc.iconName || 'BadgeCheck',
            '',
            '',
            JSON.stringify(nimcSvc.requiredCustomerFields),
            JSON.stringify(nimcSvc.optionalCustomerFields || []),
            JSON.stringify(nimcSvc.requiredDocumentTypes),
            true,
            false,
            nimcSvc.feeNgn,
            nimcSvc.paymentRequired,
            nimcSvc.isActive
          ]
        );
        for (const fld of nimcFields) {
          await this.pool.query(
            `INSERT INTO affidavit_field_configs (
              id, affidavit_service_id, field_key, label, field_type,
              placeholder, help_text, options, is_required, sort_order
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10)
            ON CONFLICT (affidavit_service_id, field_key) DO NOTHING`,
            [
              fld.id,
              nimcSvc.id,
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

      // Ensure configured_issue_date and revision-note columns exist on affidavit_services
      await this.pool.query(
        `ALTER TABLE affidavit_services
           ADD COLUMN IF NOT EXISTS configured_issue_date TEXT NOT NULL DEFAULT '';`
      );
      await this.pool.query(
        `ALTER TABLE affidavit_services
           ADD COLUMN IF NOT EXISTS allow_applicant_revision_notes BOOLEAN NOT NULL DEFAULT TRUE;`
      );
      await this.pool.query(
        `ALTER TABLE affidavit_services
           ADD COLUMN IF NOT EXISTS revision_note_label TEXT NOT NULL DEFAULT 'Information / Note for Applicant to Review & Edit';`
      );
      await this.pool.query(
        `ALTER TABLE affidavit_applications
           ADD COLUMN IF NOT EXISTS note_exchanges JSONB NOT NULL DEFAULT '[]'::jsonb;`
      );
      // Dedicated global WhatsApp Contact system field (non-destructive, preserves all existing services & records)
      await this.pool.query(
        `ALTER TABLE affidavit_services
           ADD COLUMN IF NOT EXISTS whatsapp_contact_enabled BOOLEAN NOT NULL DEFAULT TRUE;`
      );
      await this.pool.query(
        `ALTER TABLE affidavit_services
           ADD COLUMN IF NOT EXISTS whatsapp_contact_required BOOLEAN NOT NULL DEFAULT FALSE;`
      );
      await this.pool.query(
        `ALTER TABLE affidavit_applications
           ADD COLUMN IF NOT EXISTS whatsapp_number TEXT NOT NULL DEFAULT '';`
      );
      await this.pool.query(
        `ALTER TABLE affidavit_customer_profiles
           ADD COLUMN IF NOT EXISTS whatsapp_number TEXT NOT NULL DEFAULT '';`
      );
      // Admin processing attribution (non-blocking: tracks who started and who completed each request)
      await this.pool.query(
        `ALTER TABLE affidavit_applications
           ADD COLUMN IF NOT EXISTS started_by_admin_id TEXT,
           ADD COLUMN IF NOT EXISTS started_by_admin_name TEXT,
           ADD COLUMN IF NOT EXISTS started_by_admin_role TEXT,
           ADD COLUMN IF NOT EXISTS started_by_admin_code TEXT,
           ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
           ADD COLUMN IF NOT EXISTS completed_by_admin_id TEXT,
           ADD COLUMN IF NOT EXISTS completed_by_admin_name TEXT,
           ADD COLUMN IF NOT EXISTS completed_by_admin_role TEXT,
           ADD COLUMN IF NOT EXISTS completed_by_admin_code TEXT,
           ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;`
      );

      // Idempotently seed NIN Information Summary template & automated PDF service
      const ninInfoTpl = buildNinInfoSummaryTemplateSeed();
      await this.pool.query(
        `INSERT INTO document_templates (
          id, name, description, header_banner_text, sub_header_text, recipient_block,
          document_title, body_blocks, footer_signature_text, font_family,
          title_font_size, body_font_size, line_gap,
          margin_top, margin_right, margin_bottom, margin_left,
          show_reference_header, show_submission_date, field_mappings,
          sample_file_name, sample_file_mime, sample_file_path, is_active
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,$21,$22,$23,$24)
        ON CONFLICT (id) DO NOTHING`,
        [
          ninInfoTpl.id,
          ninInfoTpl.name,
          ninInfoTpl.description,
          ninInfoTpl.headerBannerText,
          ninInfoTpl.subHeaderText,
          ninInfoTpl.recipientBlock,
          ninInfoTpl.documentTitle,
          JSON.stringify(ninInfoTpl.bodyBlocks),
          ninInfoTpl.footerSignatureText,
          ninInfoTpl.fontFamily,
          ninInfoTpl.titleFontSize,
          ninInfoTpl.bodyFontSize,
          ninInfoTpl.lineGap,
          ninInfoTpl.marginTop,
          ninInfoTpl.marginRight,
          ninInfoTpl.marginBottom,
          ninInfoTpl.marginLeft,
          ninInfoTpl.showReferenceHeader,
          ninInfoTpl.showSubmissionDate,
          JSON.stringify(ninInfoTpl.fieldMappings),
          ninInfoTpl.sampleFileName,
          ninInfoTpl.sampleFileMime,
          ninInfoTpl.sampleFilePath,
          ninInfoTpl.isActive
        ]
      );

      // Upgrade previous unmodified NIN Information Summary template seed to MenMex-free A4 portrait two-panel layout
      await this.pool.query(
        `UPDATE document_templates SET
          name = $2,
          description = $3,
          header_banner_text = $4,
          sub_header_text = $5,
          body_blocks = $6::jsonb,
          footer_signature_text = $7,
          margin_top = $8,
          margin_right = $9,
          margin_bottom = $10,
          margin_left = $11,
          show_submission_date = $12,
          field_mappings = $13::jsonb,
          updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
           AND (name = 'NIN Information Summary (Compact Horizontal Card)' OR header_banner_text = 'MenMex Digital Solution Team')`,
        [
          ninInfoTpl.id,
          ninInfoTpl.name,
          ninInfoTpl.description,
          ninInfoTpl.headerBannerText,
          ninInfoTpl.subHeaderText,
          JSON.stringify(ninInfoTpl.bodyBlocks),
          ninInfoTpl.footerSignatureText,
          ninInfoTpl.marginTop,
          ninInfoTpl.marginRight,
          ninInfoTpl.marginBottom,
          ninInfoTpl.marginLeft,
          ninInfoTpl.showSubmissionDate,
          JSON.stringify(ninInfoTpl.fieldMappings)
        ]
      );

      const { service: ninInfoSvc, fields: ninInfoFields } = buildNinInfoSummaryServiceSeed(academicCategoryId);
      const existingNinInfo = await this.pool.query(
        `SELECT id FROM affidavit_services
         WHERE id = $1 OR slug = $2 OR LOWER(title) = LOWER($3)
         LIMIT 1`,
        [ninInfoSvc.id, ninInfoSvc.slug, ninInfoSvc.title]
      );
      if (existingNinInfo.rows.length === 0) {
        const maxOrderRes = await this.pool.query('SELECT COALESCE(MAX(number_order), 44)::int AS max_order FROM affidavit_services');
        const nextNum = Math.max(ninInfoSvc.numberOrder, Number(maxOrderRes.rows[0]?.max_order || 44) + 1);
        await this.pool.query(
          `INSERT INTO affidavit_services (
            id, number_order, slug, title, description, instructions, category_group,
            category_id, fulfilment_method, template_id, configured_issue_date, estimated_minutes, processing_info,
            icon_name, external_url, external_instructions,
            required_customer_fields, optional_customer_fields, required_document_types,
            requires_passport_photo, requires_signature, fee_ngn, payment_required, is_active
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18::jsonb,$19::jsonb,$20,$21,$22,$23,$24)
          ON CONFLICT (id) DO NOTHING`,
          [
            ninInfoSvc.id,
            nextNum,
            ninInfoSvc.slug,
            ninInfoSvc.title,
            ninInfoSvc.description,
            ninInfoSvc.instructions,
            ninInfoSvc.categoryGroup,
            academicCategoryId,
            ninInfoSvc.fulfilmentMethod,
            ninInfoTpl.id,
            ninInfoSvc.configuredIssueDate || '',
            ninInfoSvc.estimatedMinutes ?? 30,
            ninInfoSvc.processingInfo || '',
            ninInfoSvc.iconName || 'FileCheck2',
            '',
            '',
            JSON.stringify(ninInfoSvc.requiredCustomerFields),
            JSON.stringify(ninInfoSvc.optionalCustomerFields || []),
            JSON.stringify(ninInfoSvc.requiredDocumentTypes),
            true,
            false,
            ninInfoSvc.feeNgn,
            ninInfoSvc.paymentRequired,
            ninInfoSvc.isActive
          ]
        );
        for (const fld of ninInfoFields) {
          await this.pool.query(
            `INSERT INTO affidavit_field_configs (
              id, affidavit_service_id, field_key, label, field_type,
              placeholder, help_text, options, validation_rules, is_required, sort_order
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11)
            ON CONFLICT (affidavit_service_id, field_key) DO NOTHING`,
            [
              fld.id,
              ninInfoSvc.id,
              fld.fieldKey,
              fld.label,
              fld.fieldType,
              fld.placeholder || '',
              fld.helpText || '',
              JSON.stringify(fld.options || []),
              JSON.stringify(fld.validationRules || {}),
              fld.isRequired,
              fld.sortOrder
            ]
          );
        }
      } else if (existingNinInfo.rows[0].id === ninInfoSvc.id) {
        // Idempotent schema cleanup for existing svc-nin-information-summary rows
        await this.pool.query(
          `UPDATE affidavit_services SET
            configured_issue_date = CASE WHEN COALESCE(configured_issue_date, '') = '' THEN $2 ELSE configured_issue_date END,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [ninInfoSvc.id, ninInfoSvc.configuredIssueDate || '2026-12-20']
        );
        await this.pool.query(
          `UPDATE affidavit_services SET
            description = $2,
            instructions = $3,
            processing_info = $4,
            required_customer_fields = $5::jsonb,
            optional_customer_fields = $6::jsonb,
            requires_passport_photo = TRUE,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
             AND (required_customer_fields ? 'dateOfBirth' OR required_customer_fields ? 'phoneNumber' OR required_customer_fields ? 'email')`,
          [
            ninInfoSvc.id,
            ninInfoSvc.description,
            ninInfoSvc.instructions,
            ninInfoSvc.processingInfo || '',
            JSON.stringify(ninInfoSvc.requiredCustomerFields),
            JSON.stringify(ninInfoSvc.optionalCustomerFields || [])
          ]
        );
        await this.pool.query(
          `DELETE FROM affidavit_field_configs
           WHERE affidavit_service_id = $1
             AND field_key IN ('tax_id_ref', 'issue_date', 'additional_notes')`,
          [ninInfoSvc.id]
        );
        for (const fld of ninInfoFields) {
          await this.pool.query(
            `INSERT INTO affidavit_field_configs (
              id, affidavit_service_id, field_key, label, field_type,
              placeholder, help_text, options, validation_rules, is_required, sort_order
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11)
            ON CONFLICT (affidavit_service_id, field_key) DO UPDATE SET
              placeholder = EXCLUDED.placeholder,
              help_text = EXCLUDED.help_text,
              validation_rules = EXCLUDED.validation_rules,
              is_required = EXCLUDED.is_required,
              sort_order = EXCLUDED.sort_order`,
            [
              fld.id,
              ninInfoSvc.id,
              fld.fieldKey,
              fld.label,
              fld.fieldType,
              fld.placeholder || '',
              fld.helpText || '',
              JSON.stringify(fld.options || []),
              JSON.stringify(fld.validationRules || {}),
              fld.isRequired,
              fld.sortOrder
            ]
          );
        }
      }

      this.lastInitError = null;
      console.log('[AFFIDAVIT_DB] PostgreSQL tables, Universal Engine & Manual Digital Delivery initialized.');
    } catch (err: any) {
      const code = String(err?.code || '');
      const msg = String(err?.message || err).slice(0, 220);
      this.lastInitError = code ? `${code}: ${msg}` : msg;
      const isConnectionLoss = ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET'].includes(code);
      if (isConnectionLoss) {
        console.warn('[AFFIDAVIT_DB] PostgreSQL unreachable during init, engaging local JSON fallback:', this.lastInitError);
        this.pool = null;
        this.saveLocalStore();
      } else {
        // Keep the live PostgreSQL pool active so a single migration/seed error never masks real live services & images with local fallback defaults.
        console.error('[AFFIDAVIT_DB] Non-fatal PostgreSQL init warning (keeping live PostgreSQL pool active):', this.lastInitError);
      }
    }
  }

  private normalizeDeliveryFields(rawList: unknown): DeliveryFieldConfig[] {
    if (!Array.isArray(rawList)) return [];
    const validTypes = new Set(['text', 'textarea', 'number', 'date', 'select', 'url']);
    const validPlacements = new Set(['left', 'right', 'footer']);
    return rawList
      .map((item: any, idx) => {
        const label = String(item?.label || '').trim();
        const keyBase = String(item?.fieldKey || label)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '');
        if (!label || !keyBase) return null;
        return {
          id: String(item?.id || `dlv-${idx + 1}-${keyBase}`).slice(0, 80),
          fieldKey: keyBase.slice(0, 64),
          label: label.slice(0, 120),
          fieldType: validTypes.has(String(item?.fieldType)) ? item.fieldType : 'text',
          placeholder: String(item?.placeholder || '').slice(0, 180),
          options: Array.isArray(item?.options) ? item.options.map((o: any) => String(o).trim()).filter(Boolean) : [],
          isRequired: item?.isRequired !== false,
          isSensitive: Boolean(item?.isSensitive),
          placement: validPlacements.has(String(item?.placement)) ? item.placement : 'right',
          sortOrder: Number(item?.sortOrder ?? idx + 1)
        } as DeliveryFieldConfig;
      })
      .filter((x): x is DeliveryFieldConfig => Boolean(x))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  private evaluateServiceReadiness(
    svc: Omit<AffidavitServiceRecord, 'isReady' | 'readinessReason'>,
    templatesMap?: Map<string, DocumentTemplateRecord>
  ): { isReady: boolean; readinessReason: string | null } {
    if (!svc.isActive) {
      return { isReady: false, readinessReason: 'Service is currently hidden/inactive.' };
    }
    const method: FulfilmentMethod = VALID_FULFILMENT_METHODS.includes(svc.fulfilmentMethod as FulfilmentMethod)
      ? (svc.fulfilmentMethod as FulfilmentMethod)
      : 'admin_processing';

    if (method === 'automatic_pdf') {
      if (!svc.templateId) {
        return {
          isReady: false,
          readinessReason: 'Automatic PDF generation requires a selected Document Template.'
        };
      }
      if (templatesMap) {
        const tpl = templatesMap.get(svc.templateId);
        if (!tpl || !tpl.isActive) {
          return {
            isReady: false,
            readinessReason: 'Assigned Document Template is missing or inactive.'
          };
        }
      }
    }

    if (method === 'manual_digital_delivery') {
      const dlvFields = this.normalizeDeliveryFields(svc.deliveryFields);
      if (dlvFields.length === 0) {
        return {
          isReady: false,
          readinessReason: 'Manual Processing & Digital Delivery requires at least one configured delivery field.'
        };
      }
    }

    const hasInputs =
      (svc.fields && svc.fields.length > 0) ||
      (svc.requiredCustomerFields && svc.requiredCustomerFields.length > 0) ||
      (svc.requiredDocumentTypes && svc.requiredDocumentTypes.length > 0) ||
      (method === 'external_service' && Boolean(svc.externalInstructions || svc.externalUrl));

    if (!hasInputs) {
      return {
        isReady: false,
        readinessReason: 'Configure at least one customer field, question, document slot, or instructions.'
      };
    }

    return { isReady: true, readinessReason: null };
  }

  private mapServiceRow(
    row: any,
    fields: AffidavitFieldConfig[],
    templatesMap?: Map<string, DocumentTemplateRecord>
  ): AffidavitServiceRecord {
    const base: AffidavitServiceRecord = {
      id: row.id,
      numberOrder: Number(row.number_order),
      slug: row.slug,
      title: row.title,
      description: row.description,
      instructions: row.instructions,
      categoryGroup: row.category_group || 'General & Personal',
      categoryId: row.category_id || 'cat-affidavits-attestations',
      fulfilmentMethod: VALID_FULFILMENT_METHODS.includes(row.fulfilment_method)
        ? row.fulfilment_method
        : 'admin_processing',
      templateId: row.template_id || null,
      configuredIssueDate: row.configured_issue_date || '',
      estimatedMinutes: Number(row.estimated_minutes ?? 15),
      processingInfo: row.processing_info || '',
      iconName: row.icon_name || 'FileText',
      imageUrl: row.image_url || null,
      externalUrl: row.external_url || '',
      externalInstructions: row.external_instructions || '',
      requiredCustomerFields: Array.isArray(row.required_customer_fields) ? row.required_customer_fields : [],
      optionalCustomerFields: Array.isArray(row.optional_customer_fields) ? row.optional_customer_fields : [],
      requiredDocumentTypes: Array.isArray(row.required_document_types) ? row.required_document_types : [],
      deliveryFields: this.normalizeDeliveryFields(row.delivery_fields),
      requiresPassportPhoto: Boolean(row.requires_passport_photo),
      requiresSignature: Boolean(row.requires_signature),
      feeNgn: Number(row.fee_ngn || 0),
      paymentRequired: Boolean(row.payment_required),
      isActive: Boolean(row.is_active),
      allowApplicantRevisionNotes:
        row.allow_applicant_revision_notes === undefined && row.allowApplicantRevisionNotes === undefined
          ? true
          : Boolean(row.allow_applicant_revision_notes ?? row.allowApplicantRevisionNotes),
      revisionNoteLabel: String(
        row.revision_note_label ??
          row.revisionNoteLabel ??
          'Information / Note for Applicant to Review & Edit'
      ),
      whatsappContactEnabled:
        row.whatsapp_contact_enabled === undefined && row.whatsappContactEnabled === undefined
          ? true
          : Boolean(row.whatsapp_contact_enabled ?? row.whatsappContactEnabled),
      whatsappContactRequired:
        row.whatsapp_contact_required === undefined && row.whatsappContactRequired === undefined
          ? false
          : Boolean(row.whatsapp_contact_required ?? row.whatsappContactRequired),
      updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at || ''),
      fields
    };
    const readiness = this.evaluateServiceReadiness(base, templatesMap);
    return {
      ...base,
      isReady: readiness.isReady,
      readinessReason: readiness.readinessReason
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
      validationRules:
        row.validation_rules && typeof row.validation_rules === 'object' ? row.validation_rules : {},
      isRequired: Boolean(row.is_required),
      sortOrder: Number(row.sort_order || 1)
    };
  }

  private mapTemplateRow(row: any): DocumentTemplateRecord {
    return {
      id: row.id,
      name: row.name,
      description: row.description || '',
      headerBannerText: row.header_banner_text ?? row.headerBannerText ?? '',
      subHeaderText: row.sub_header_text ?? row.subHeaderText ?? '',
      recipientBlock: row.recipient_block ?? row.recipientBlock ?? '',
      documentTitle: row.document_title ?? row.documentTitle ?? '',
      bodyBlocks: Array.isArray(row.body_blocks ?? row.bodyBlocks) ? (row.body_blocks ?? row.bodyBlocks) : [],
      footerSignatureText: row.footer_signature_text ?? row.footerSignatureText ?? '',
      fontFamily: (row.font_family ?? row.fontFamily) === 'Helvetica' ? 'Helvetica' : 'Times',
      titleFontSize: Number(row.title_font_size ?? row.titleFontSize ?? 15),
      bodyFontSize: Number(row.body_font_size ?? row.bodyFontSize ?? 11),
      lineGap: Number(row.line_gap ?? row.lineGap ?? 4),
      marginTop: Number(row.margin_top ?? row.marginTop ?? 56),
      marginRight: Number(row.margin_right ?? row.marginRight ?? 56),
      marginBottom: Number(row.margin_bottom ?? row.marginBottom ?? 56),
      marginLeft: Number(row.margin_left ?? row.marginLeft ?? 56),
      showReferenceHeader: Boolean(row.show_reference_header ?? row.showReferenceHeader ?? true),
      showSubmissionDate: Boolean(row.show_submission_date ?? row.showSubmissionDate ?? true),
      fieldMappings:
        (row.field_mappings ?? row.fieldMappings) && typeof (row.field_mappings ?? row.fieldMappings) === 'object'
          ? (row.field_mappings ?? row.fieldMappings)
          : {},
      sampleFileName: row.sample_file_name ?? row.sampleFileName ?? null,
      sampleFileMime: row.sample_file_mime ?? row.sampleFileMime ?? null,
      sampleFilePath: row.sample_file_path ?? row.sampleFilePath ?? null,
      isActive: Boolean(row.is_active ?? row.isActive ?? true),
      createdAt:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? row.createdAt ?? ''),
      updatedAt:
        row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at ?? row.updatedAt ?? '')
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
      whatsappNumber: row.whatsapp_number || '',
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

  // ==================== DOCUMENT TEMPLATES CRUD ====================

  public async listTemplates(includeInactive = false): Promise<DocumentTemplateRecord[]> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          includeInactive
            ? 'SELECT * FROM document_templates ORDER BY updated_at DESC, name ASC'
            : 'SELECT * FROM document_templates WHERE is_active = TRUE ORDER BY updated_at DESC, name ASC'
        );
        return res.rows.map((r) => this.mapTemplateRow(r));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return (this.store.templates || [])
      .filter((t) => includeInactive || t.isActive)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public async getTemplateById(id: string): Promise<DocumentTemplateRecord | null> {
    if (!id) return null;
    if (this.pool) {
      try {
        const res = await this.pool.query('SELECT * FROM document_templates WHERE id = $1 LIMIT 1', [id]);
        if (res.rows.length === 0) return null;
        return this.mapTemplateRow(res.rows[0]);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return (this.store.templates || []).find((t) => t.id === id) || null;
  }

  public async createTemplate(
    input: Partial<DocumentTemplateRecord>
  ): Promise<DocumentTemplateRecord> {
    const now = new Date().toISOString();
    const id = `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const cleanName = String(input.name || '').trim() || 'Untitled Document Template';
    const record: DocumentTemplateRecord = {
      id,
      name: cleanName,
      description: String(input.description || '').trim(),
      headerBannerText: String(input.headerBannerText ?? 'MENMEX DIGITAL SOLUTION TEAM').trim(),
      subHeaderText: String(input.subHeaderText ?? '').trim(),
      recipientBlock: String(input.recipientBlock ?? '').trim(),
      documentTitle: String(input.documentTitle || cleanName.toUpperCase()).trim(),
      bodyBlocks: Array.isArray(input.bodyBlocks) && input.bodyBlocks.length > 0
        ? input.bodyBlocks
        : [
            {
              id: 'blk-1',
              text: 'I, {{full_name}}, hereby declare and affirm on {{submission_date}} that the particulars provided in this application ({{reference_number}}) are true and correct.',
              align: 'justify',
              bold: false
            }
          ],
      footerSignatureText: String(input.footerSignatureText ?? 'Deponent Signature / Date').trim(),
      fontFamily: input.fontFamily === 'Helvetica' ? 'Helvetica' : 'Times',
      titleFontSize: Math.max(10, Math.min(28, Number(input.titleFontSize ?? 15) || 15)),
      bodyFontSize: Math.max(8, Math.min(18, Number(input.bodyFontSize ?? 11) || 11)),
      lineGap: Math.max(0, Math.min(16, Number(input.lineGap ?? 4) || 4)),
      marginTop: Math.max(24, Math.min(120, Number(input.marginTop ?? 56) || 56)),
      marginRight: Math.max(24, Math.min(120, Number(input.marginRight ?? 56) || 56)),
      marginBottom: Math.max(24, Math.min(120, Number(input.marginBottom ?? 56) || 56)),
      marginLeft: Math.max(24, Math.min(120, Number(input.marginLeft ?? 56) || 56)),
      showReferenceHeader: input.showReferenceHeader !== false,
      showSubmissionDate: input.showSubmissionDate !== false,
      fieldMappings: input.fieldMappings && typeof input.fieldMappings === 'object' ? input.fieldMappings : {},
      sampleFileName: input.sampleFileName || null,
      sampleFileMime: input.sampleFileMime || null,
      sampleFilePath: input.sampleFilePath || null,
      isActive: input.isActive !== false,
      createdAt: now,
      updatedAt: now
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO document_templates (
            id, name, description, header_banner_text, sub_header_text, recipient_block,
            document_title, body_blocks, footer_signature_text, font_family,
            title_font_size, body_font_size, line_gap,
            margin_top, margin_right, margin_bottom, margin_left,
            show_reference_header, show_submission_date, field_mappings,
            sample_file_name, sample_file_mime, sample_file_path, is_active
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,$21,$22,$23,$24)`,
          [
            record.id,
            record.name,
            record.description,
            record.headerBannerText,
            record.subHeaderText,
            record.recipientBlock,
            record.documentTitle,
            JSON.stringify(record.bodyBlocks),
            record.footerSignatureText,
            record.fontFamily,
            record.titleFontSize,
            record.bodyFontSize,
            record.lineGap,
            record.marginTop,
            record.marginRight,
            record.marginBottom,
            record.marginLeft,
            record.showReferenceHeader,
            record.showSubmissionDate,
            JSON.stringify(record.fieldMappings),
            record.sampleFileName,
            record.sampleFileMime,
            record.sampleFilePath,
            record.isActive
          ]
        );
        return (await this.getTemplateById(record.id)) || record;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    if (!Array.isArray(this.store.templates)) this.store.templates = [];
    this.store.templates.unshift(record);
    this.saveLocalStore();
    return record;
  }

  public async updateTemplate(
    id: string,
    updates: Partial<DocumentTemplateRecord>
  ): Promise<DocumentTemplateRecord | null> {
    const existing = await this.getTemplateById(id);
    if (!existing) return null;

    const merged: DocumentTemplateRecord = {
      ...existing,
      name: updates.name !== undefined ? String(updates.name).trim() || existing.name : existing.name,
      description: updates.description !== undefined ? String(updates.description).trim() : existing.description,
      headerBannerText:
        updates.headerBannerText !== undefined ? String(updates.headerBannerText) : existing.headerBannerText,
      subHeaderText: updates.subHeaderText !== undefined ? String(updates.subHeaderText) : existing.subHeaderText,
      recipientBlock: updates.recipientBlock !== undefined ? String(updates.recipientBlock) : existing.recipientBlock,
      documentTitle:
        updates.documentTitle !== undefined ? String(updates.documentTitle).trim() : existing.documentTitle,
      bodyBlocks: Array.isArray(updates.bodyBlocks) ? updates.bodyBlocks : existing.bodyBlocks,
      footerSignatureText:
        updates.footerSignatureText !== undefined ? String(updates.footerSignatureText) : existing.footerSignatureText,
      fontFamily:
        updates.fontFamily !== undefined
          ? updates.fontFamily === 'Helvetica'
            ? 'Helvetica'
            : 'Times'
          : existing.fontFamily,
      titleFontSize:
        updates.titleFontSize !== undefined
          ? Math.max(10, Math.min(28, Number(updates.titleFontSize) || 15))
          : existing.titleFontSize,
      bodyFontSize:
        updates.bodyFontSize !== undefined
          ? Math.max(8, Math.min(18, Number(updates.bodyFontSize) || 11))
          : existing.bodyFontSize,
      lineGap:
        updates.lineGap !== undefined ? Math.max(0, Math.min(16, Number(updates.lineGap) || 0)) : existing.lineGap,
      marginTop:
        updates.marginTop !== undefined
          ? Math.max(24, Math.min(120, Number(updates.marginTop) || 56))
          : existing.marginTop,
      marginRight:
        updates.marginRight !== undefined
          ? Math.max(24, Math.min(120, Number(updates.marginRight) || 56))
          : existing.marginRight,
      marginBottom:
        updates.marginBottom !== undefined
          ? Math.max(24, Math.min(120, Number(updates.marginBottom) || 56))
          : existing.marginBottom,
      marginLeft:
        updates.marginLeft !== undefined
          ? Math.max(24, Math.min(120, Number(updates.marginLeft) || 56))
          : existing.marginLeft,
      showReferenceHeader:
        updates.showReferenceHeader !== undefined ? Boolean(updates.showReferenceHeader) : existing.showReferenceHeader,
      showSubmissionDate:
        updates.showSubmissionDate !== undefined ? Boolean(updates.showSubmissionDate) : existing.showSubmissionDate,
      fieldMappings:
        updates.fieldMappings !== undefined && typeof updates.fieldMappings === 'object'
          ? updates.fieldMappings
          : existing.fieldMappings,
      sampleFileName: updates.sampleFileName !== undefined ? updates.sampleFileName : existing.sampleFileName,
      sampleFileMime: updates.sampleFileMime !== undefined ? updates.sampleFileMime : existing.sampleFileMime,
      sampleFilePath: updates.sampleFilePath !== undefined ? updates.sampleFilePath : existing.sampleFilePath,
      isActive: updates.isActive !== undefined ? Boolean(updates.isActive) : existing.isActive,
      updatedAt: new Date().toISOString()
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE document_templates SET
            name = $2, description = $3, header_banner_text = $4, sub_header_text = $5,
            recipient_block = $6, document_title = $7, body_blocks = $8::jsonb,
            footer_signature_text = $9, font_family = $10, title_font_size = $11,
            body_font_size = $12, line_gap = $13, margin_top = $14, margin_right = $15,
            margin_bottom = $16, margin_left = $17, show_reference_header = $18,
            show_submission_date = $19, field_mappings = $20::jsonb,
            sample_file_name = $21, sample_file_mime = $22, sample_file_path = $23,
            is_active = $24, updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
          [
            id,
            merged.name,
            merged.description,
            merged.headerBannerText,
            merged.subHeaderText,
            merged.recipientBlock,
            merged.documentTitle,
            JSON.stringify(merged.bodyBlocks),
            merged.footerSignatureText,
            merged.fontFamily,
            merged.titleFontSize,
            merged.bodyFontSize,
            merged.lineGap,
            merged.marginTop,
            merged.marginRight,
            merged.marginBottom,
            merged.marginLeft,
            merged.showReferenceHeader,
            merged.showSubmissionDate,
            JSON.stringify(merged.fieldMappings),
            merged.sampleFileName,
            merged.sampleFileMime,
            merged.sampleFilePath,
            merged.isActive
          ]
        );
        return await this.getTemplateById(id);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = (this.store.templates || []).findIndex((t) => t.id === id);
    if (idx !== -1) {
      this.store.templates[idx] = merged;
      this.saveLocalStore();
    }
    return merged;
  }

  public async deleteTemplate(
    id: string
  ): Promise<{ deleted: boolean; code?: 'NOT_FOUND' | 'IN_USE'; message: string }> {
    const existing = await this.getTemplateById(id);
    if (!existing) {
      return { deleted: false, code: 'NOT_FOUND', message: 'Document template not found.' };
    }
    const allServices = await this.listServices(true);
    const attached = allServices.filter((s) => s.templateId === id);
    if (attached.length > 0) {
      return {
        deleted: false,
        code: 'IN_USE',
        message: `Cannot delete "${existing.name}" because ${attached.length} service(s) (${attached.map((a) => a.title).join(', ')}) use it.`
      };
    }

    if (this.pool) {
      try {
        await this.pool.query('DELETE FROM document_templates WHERE id = $1', [id]);
        return { deleted: true, message: `Template "${existing.name}" deleted cleanly.` };
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    this.store.templates = (this.store.templates || []).filter((t) => t.id !== id);
    this.saveLocalStore();
    return { deleted: true, message: `Template "${existing.name}" deleted cleanly.` };
  }

  public async recordGeneratedDocument(
    entry: Omit<ServiceGeneratedDocumentRecord, 'id' | 'createdAt'>
  ): Promise<ServiceGeneratedDocumentRecord> {
    const rec: ServiceGeneratedDocumentRecord = {
      id: `sgd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      applicationId: entry.applicationId,
      templateId: entry.templateId,
      documentId: entry.documentId,
      submittedDateUsed: entry.submittedDateUsed,
      createdAt: new Date().toISOString()
    };
    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO service_generated_documents (id, application_id, template_id, document_id, submitted_date_used)
           VALUES ($1,$2,$3,$4,$5)`,
          [rec.id, rec.applicationId, rec.templateId, rec.documentId, rec.submittedDateUsed]
        );
        return rec;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    if (!Array.isArray(this.store.generatedDocuments)) this.store.generatedDocuments = [];
    this.store.generatedDocuments.unshift(rec);
    this.saveLocalStore();
    return rec;
  }

  // ==================== UNIVERSAL SERVICES CATALOG ====================

  public async listServices(includeInactive = false): Promise<AffidavitServiceRecord[]> {
    const allTemplates = await this.listTemplates(true);
    const templatesMap = new Map(allTemplates.map((t) => [t.id, t]));

    if (this.pool) {
      try {
        const svcRes = await this.pool.query(
          includeInactive
            ? `SELECT id, number_order, slug, title, description, instructions, category_group,
                      category_id, fulfilment_method, template_id, configured_issue_date, estimated_minutes, processing_info,
                      icon_name, image_url, external_url, external_instructions,
                      required_customer_fields, optional_customer_fields, required_document_types, delivery_fields,
                      requires_passport_photo, requires_signature, fee_ngn, payment_required,
                      allow_applicant_revision_notes, revision_note_label,
                      whatsapp_contact_enabled, whatsapp_contact_required,
                      is_active, updated_at
               FROM affidavit_services ORDER BY number_order ASC`
            : `SELECT id, number_order, slug, title, description, instructions, category_group,
                      category_id, fulfilment_method, template_id, configured_issue_date, estimated_minutes, processing_info,
                      icon_name, image_url, external_url, external_instructions,
                      required_customer_fields, optional_customer_fields, required_document_types, delivery_fields,
                      requires_passport_photo, requires_signature, fee_ngn, payment_required,
                      allow_applicant_revision_notes, revision_note_label,
                      whatsapp_contact_enabled, whatsapp_contact_required,
                      is_active, updated_at
               FROM affidavit_services WHERE is_active = TRUE ORDER BY number_order ASC`
        );
        const fldRes = await this.pool.query('SELECT * FROM affidavit_field_configs ORDER BY sort_order ASC');
        const fieldsByService = new Map<string, AffidavitFieldConfig[]>();
        for (const r of fldRes.rows) {
          const fld = this.mapFieldRow(r);
          const list = fieldsByService.get(fld.affidavitServiceId) || [];
          list.push(fld);
          fieldsByService.set(fld.affidavitServiceId, list);
        }
        return svcRes.rows.map((r) => this.mapServiceRow(r, fieldsByService.get(r.id) || [], templatesMap));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    return this.store.services
      .filter((s) => includeInactive || s.isActive)
      .sort((a, b) => a.numberOrder - b.numberOrder)
      .map((s) => {
        const fields = this.store.fieldConfigs
          .filter((f) => f.affidavitServiceId === s.id)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const base: AffidavitServiceRecord = {
          ...s,
          categoryId: s.categoryId || 'cat-affidavits-attestations',
          fulfilmentMethod: s.fulfilmentMethod || 'admin_processing',
          estimatedMinutes: s.estimatedMinutes ?? 15,
          iconName: s.iconName || 'FileText',
          imageUrl: this.store.serviceImages?.[s.id]?.imageUrl || s.imageUrl || null,
          deliveryFields: this.normalizeDeliveryFields(s.deliveryFields),
          whatsappContactEnabled: s.whatsappContactEnabled ?? true,
          whatsappContactRequired: Boolean(s.whatsappContactRequired),
          fields
        };
        const readiness = this.evaluateServiceReadiness(base, templatesMap);
        return {
          ...base,
          isReady: readiness.isReady,
          readinessReason: readiness.readinessReason
        };
      });
  }

  public async getServiceByIdOrSlug(idOrSlug: string): Promise<AffidavitServiceRecord | null> {
    const clean = idOrSlug.trim();
    const allTemplates = await this.listTemplates(true);
    const templatesMap = new Map(allTemplates.map((t) => [t.id, t]));

    if (this.pool) {
      try {
        const svcRes = await this.pool.query(
          `SELECT id, number_order, slug, title, description, instructions, category_group,
                  category_id, fulfilment_method, template_id, configured_issue_date, estimated_minutes, processing_info,
                  icon_name, image_url, external_url, external_instructions,
                  required_customer_fields, optional_customer_fields, required_document_types, delivery_fields,
                  requires_passport_photo, requires_signature, fee_ngn, payment_required,
                  allow_applicant_revision_notes, revision_note_label,
                  whatsapp_contact_enabled, whatsapp_contact_required,
                  is_active, updated_at
           FROM affidavit_services WHERE id = $1 OR slug = $1 LIMIT 1`,
          [clean]
        );
        if (svcRes.rows.length === 0) return null;
        const svcRow = svcRes.rows[0];
        const fldRes = await this.pool.query(
          'SELECT * FROM affidavit_field_configs WHERE affidavit_service_id = $1 ORDER BY sort_order ASC',
          [svcRow.id]
        );
        return this.mapServiceRow(svcRow, fldRes.rows.map((r) => this.mapFieldRow(r)), templatesMap);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const svc = this.store.services.find((s) => s.id === clean || s.slug === clean);
    if (!svc) return null;
    const fields = this.store.fieldConfigs
      .filter((f) => f.affidavitServiceId === svc.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const base: AffidavitServiceRecord = {
      ...svc,
      categoryId: svc.categoryId || 'cat-affidavits-attestations',
      fulfilmentMethod: svc.fulfilmentMethod || 'admin_processing',
      estimatedMinutes: svc.estimatedMinutes ?? 15,
      iconName: svc.iconName || 'FileText',
      imageUrl: this.store.serviceImages?.[svc.id]?.imageUrl || svc.imageUrl || null,
      deliveryFields: this.normalizeDeliveryFields(svc.deliveryFields),
      whatsappContactEnabled: svc.whatsappContactEnabled ?? true,
      whatsappContactRequired: Boolean(svc.whatsappContactRequired),
      fields
    };
    const readiness = this.evaluateServiceReadiness(base, templatesMap);
    return {
      ...base,
      isReady: readiness.isReady,
      readinessReason: readiness.readinessReason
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
      categoryId: updates.categoryId !== undefined ? String(updates.categoryId).trim() || 'cat-affidavits-attestations' : (existing.categoryId || 'cat-affidavits-attestations'),
      fulfilmentMethod:
        updates.fulfilmentMethod !== undefined && VALID_FULFILMENT_METHODS.includes(updates.fulfilmentMethod)
          ? updates.fulfilmentMethod
          : (existing.fulfilmentMethod || 'admin_processing'),
      templateId: updates.templateId !== undefined ? (updates.templateId || null) : (existing.templateId || null),
      configuredIssueDate:
        updates.configuredIssueDate !== undefined
          ? String(updates.configuredIssueDate || '').trim().slice(0, 60)
          : (existing.configuredIssueDate || ''),
      estimatedMinutes:
        updates.estimatedMinutes !== undefined
          ? Math.max(1, Math.round(Number(updates.estimatedMinutes) || 15))
          : (existing.estimatedMinutes ?? 15),
      processingInfo:
        updates.processingInfo !== undefined ? String(updates.processingInfo).trim() : (existing.processingInfo || ''),
      iconName: updates.iconName !== undefined ? String(updates.iconName).trim() || 'FileText' : (existing.iconName || 'FileText'),
      externalUrl: updates.externalUrl !== undefined ? String(updates.externalUrl || '').trim() : (existing.externalUrl || ''),
      externalInstructions:
        updates.externalInstructions !== undefined
          ? String(updates.externalInstructions || '').trim()
          : (existing.externalInstructions || ''),
      requiredCustomerFields: Array.isArray(updates.requiredCustomerFields)
        ? updates.requiredCustomerFields
        : existing.requiredCustomerFields,
      optionalCustomerFields: Array.isArray(updates.optionalCustomerFields)
        ? updates.optionalCustomerFields
        : (existing.optionalCustomerFields || []),
      requiredDocumentTypes: Array.isArray(updates.requiredDocumentTypes)
        ? updates.requiredDocumentTypes
        : existing.requiredDocumentTypes,
      deliveryFields:
        updates.deliveryFields !== undefined
          ? this.normalizeDeliveryFields(updates.deliveryFields)
          : this.normalizeDeliveryFields(existing.deliveryFields),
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
      allowApplicantRevisionNotes:
        updates.allowApplicantRevisionNotes !== undefined
          ? Boolean(updates.allowApplicantRevisionNotes)
          : (existing.allowApplicantRevisionNotes ?? true),
      revisionNoteLabel:
        updates.revisionNoteLabel !== undefined
          ? String(updates.revisionNoteLabel || '').trim().slice(0, 140) ||
            'Information / Note for Applicant to Review & Edit'
          : (existing.revisionNoteLabel || 'Information / Note for Applicant to Review & Edit'),
      whatsappContactEnabled:
        updates.whatsappContactEnabled !== undefined
          ? Boolean(updates.whatsappContactEnabled)
          : (existing.whatsappContactEnabled ?? true),
      whatsappContactRequired:
        updates.whatsappContactRequired !== undefined
          ? Boolean(updates.whatsappContactRequired)
          : Boolean(existing.whatsappContactRequired),
      updatedAt: new Date().toISOString()
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE affidavit_services SET
            title = $2, description = $3, instructions = $4, category_group = $5,
            required_customer_fields = $6, required_document_types = $7,
            requires_passport_photo = $8, requires_signature = $9,
            fee_ngn = $10, payment_required = $11, is_active = $12,
            category_id = $13, fulfilment_method = $14, template_id = $15,
            estimated_minutes = $16, processing_info = $17, icon_name = $18,
            external_url = $19, external_instructions = $20, delivery_fields = $21::jsonb,
            optional_customer_fields = $22::jsonb, configured_issue_date = $23,
            allow_applicant_revision_notes = $24, revision_note_label = $25,
            whatsapp_contact_enabled = $26, whatsapp_contact_required = $27,
            updated_at = CURRENT_TIMESTAMP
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
            merged.isActive,
            merged.categoryId,
            merged.fulfilmentMethod,
            merged.templateId || null,
            merged.estimatedMinutes,
            merged.processingInfo || '',
            merged.iconName || 'FileText',
            merged.externalUrl || '',
            merged.externalInstructions || '',
            JSON.stringify(merged.deliveryFields || []),
            JSON.stringify(merged.optionalCustomerFields || []),
            merged.configuredIssueDate || '',
            merged.allowApplicantRevisionNotes ?? true,
            merged.revisionNoteLabel || 'Information / Note for Applicant to Review & Edit',
            merged.whatsappContactEnabled ?? true,
            Boolean(merged.whatsappContactRequired)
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

  public async getServiceImage(idOrSlug: string): Promise<{
    id: string;
    imageUrl: string | null;
    imageMime: string | null;
    imagePath: string | null;
    imageData: string | null;
  } | null> {
    const clean = idOrSlug.trim();
    if (this.pool) {
      try {
        const res = await this.pool.query(
          'SELECT id, image_url, image_mime, image_path, image_data FROM affidavit_services WHERE id = $1 OR slug = $1 LIMIT 1',
          [clean]
        );
        if (res.rows.length === 0) return null;
        const r = res.rows[0];
        return {
          id: r.id,
          imageUrl: r.image_url || null,
          imageMime: r.image_mime || null,
          imagePath: r.image_path || null,
          imageData: r.image_data || null
        };
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    const svc = this.store.services.find((s) => s.id === clean || s.slug === clean);
    if (!svc) return null;
    const img = this.store.serviceImages?.[svc.id];
    return {
      id: svc.id,
      imageUrl: img?.imageUrl || svc.imageUrl || null,
      imageMime: img?.imageMime || null,
      imagePath: img?.imagePath || null,
      imageData: null
    };
  }

  public async updateServiceImage(
    id: string,
    payload: {
      imageUrl: string | null;
      imageMime: string | null;
      imagePath: string | null;
      imageData: string | null;
    }
  ): Promise<{ previousPath: string | null; service: AffidavitServiceRecord | null }> {
    const current = await this.getServiceImage(id);
    if (!current) {
      return { previousPath: null, service: null };
    }
    const previousPath = current.imagePath || null;

    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE affidavit_services
           SET image_url = $2, image_mime = $3, image_path = $4, image_data = $5, updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [current.id, payload.imageUrl, payload.imageMime, payload.imagePath, payload.imageData]
        );
        return { previousPath, service: await this.getServiceByIdOrSlug(current.id) };
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    if (!this.store.serviceImages) {
      this.store.serviceImages = {};
    }
    if (payload.imageUrl && payload.imageMime && payload.imagePath) {
      this.store.serviceImages[current.id] = {
        imageUrl: payload.imageUrl,
        imageMime: payload.imageMime,
        imagePath: payload.imagePath
      };
    } else {
      delete this.store.serviceImages[current.id];
    }
    const idx = this.store.services.findIndex((s) => s.id === current.id);
    if (idx !== -1) {
      this.store.services[idx] = {
        ...this.store.services[idx],
        imageUrl: payload.imageUrl,
        updatedAt: new Date().toISOString()
      };
    }
    this.saveLocalStore();
    return { previousPath, service: await this.getServiceByIdOrSlug(current.id) };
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
        .slice(0, 64) || `service-${Date.now()}`;

    const existingList = await this.listServices(true);
    const maxOrder = existingList.reduce((max, s) => Math.max(max, Number(s.numberOrder || 0)), 0);
    const slugExists = (candidate: string) => existingList.some((s) => s.slug === candidate);
    let uniqueSlug = baseSlug;
    if (slugExists(uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const id = `svc-dyn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const now = new Date().toISOString();
    const cleanFee = Math.max(0, Math.round(Number(input.feeNgn ?? 5000) || 0));
    const reqCustomer = Array.isArray(input.requiredCustomerFields)
      ? input.requiredCustomerFields
      : (['firstName', 'surname', 'phoneNumber', 'email', 'residentialAddress'] as AffidavitServiceRecord['requiredCustomerFields']);
    const reqDocs = Array.isArray(input.requiredDocumentTypes) ? input.requiredDocumentTypes : [];
    const method: FulfilmentMethod = VALID_FULFILMENT_METHODS.includes(input.fulfilmentMethod as FulfilmentMethod)
      ? (input.fulfilmentMethod as FulfilmentMethod)
      : 'admin_processing';

    const newService: AffidavitServiceRecord = {
      id,
      numberOrder: input.numberOrder ? Math.max(1, Math.round(Number(input.numberOrder))) : maxOrder + 1,
      slug: uniqueSlug,
      title: cleanTitle,
      description: String(input.description || `${cleanTitle} service processing.`).trim(),
      instructions: String(
        input.instructions || 'Complete your customer profile, fill all required details, and upload any supporting document.'
      ).trim(),
      categoryGroup: String(input.categoryGroup || 'General & Personal').trim() || 'General & Personal',
      categoryId: String(input.categoryId || 'cat-affidavits-attestations').trim() || 'cat-affidavits-attestations',
      fulfilmentMethod: method,
      templateId: input.templateId || null,
      configuredIssueDate: String(input.configuredIssueDate || '').trim().slice(0, 60),
      estimatedMinutes: Math.max(1, Math.round(Number(input.estimatedMinutes ?? 15) || 15)),
      processingInfo: String(input.processingInfo || '').trim(),
      iconName: String(input.iconName || 'FileText').trim() || 'FileText',
      externalUrl: String(input.externalUrl || '').trim(),
      externalInstructions: String(input.externalInstructions || '').trim(),
      requiredCustomerFields: reqCustomer,
      optionalCustomerFields: Array.isArray(input.optionalCustomerFields) ? input.optionalCustomerFields : [],
      requiredDocumentTypes: reqDocs,
      deliveryFields: this.normalizeDeliveryFields(input.deliveryFields),
      requiresPassportPhoto: Boolean(input.requiresPassportPhoto),
      requiresSignature: Boolean(input.requiresSignature),
      feeNgn: cleanFee,
      paymentRequired: input.paymentRequired !== undefined ? Boolean(input.paymentRequired) && cleanFee > 0 : cleanFee > 0,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      allowApplicantRevisionNotes:
        input.allowApplicantRevisionNotes !== undefined ? Boolean(input.allowApplicantRevisionNotes) : true,
      revisionNoteLabel:
        String(input.revisionNoteLabel || '').trim().slice(0, 140) ||
        'Information / Note for Applicant to Review & Edit',
      whatsappContactEnabled:
        input.whatsappContactEnabled !== undefined ? Boolean(input.whatsappContactEnabled) : true,
      whatsappContactRequired:
        input.whatsappContactRequired !== undefined ? Boolean(input.whatsappContactRequired) : false,
      updatedAt: now
    };

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO affidavit_services (
            id, number_order, slug, title, description, instructions, category_group,
            required_customer_fields, optional_customer_fields, required_document_types,
            requires_passport_photo, requires_signature, fee_ngn, payment_required, is_active,
            category_id, fulfilment_method, template_id, configured_issue_date, estimated_minutes, processing_info,
            icon_name, external_url, external_instructions, delivery_fields,
            allow_applicant_revision_notes, revision_note_label,
            whatsapp_contact_enabled, whatsapp_contact_required
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25::jsonb,$26,$27,$28,$29)`,
          [
            newService.id,
            newService.numberOrder,
            newService.slug,
            newService.title,
            newService.description,
            newService.instructions,
            newService.categoryGroup,
            JSON.stringify(newService.requiredCustomerFields),
            JSON.stringify(newService.optionalCustomerFields || []),
            JSON.stringify(newService.requiredDocumentTypes),
            newService.requiresPassportPhoto,
            newService.requiresSignature,
            newService.feeNgn,
            newService.paymentRequired,
            newService.isActive,
            newService.categoryId,
            newService.fulfilmentMethod,
            newService.templateId || null,
            newService.configuredIssueDate || '',
            newService.estimatedMinutes,
            newService.processingInfo || '',
            newService.iconName || 'FileText',
            newService.externalUrl || '',
            newService.externalInstructions || '',
            JSON.stringify(newService.deliveryFields || []),
            newService.allowApplicantRevisionNotes ?? true,
            newService.revisionNoteLabel || 'Information / Note for Applicant to Review & Edit',
            newService.whatsappContactEnabled ?? true,
            Boolean(newService.whatsappContactRequired)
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
      return { deleted: false, code: 'NOT_FOUND', message: 'Service not found.' };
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
    const cleanFields: AffidavitFieldConfig[] = fields.map((f, index) => {
      const rawRules = f.validationRules && typeof f.validationRules === 'object' ? { ...f.validationRules } : {};
      const cleanDep = sanitizeDependentConfig(rawRules.dependentConfig);
      if (cleanDep) {
        rawRules.dependentConfig = cleanDep;
      } else {
        delete rawRules.dependentConfig;
      }
      return {
        id: f.id && f.id.trim() ? f.id.trim() : `${serviceId}-fld-${Date.now()}-${index + 1}`,
        affidavitServiceId: serviceId,
        fieldKey:
          (f.fieldKey || f.label || `field_${index + 1}`)
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, '_')
            .replace(/^_+|_+$/g, '') || `field_${index + 1}`,
        label: String(f.label || `Field ${index + 1}`).trim(),
        fieldType: VALID_FIELD_TYPES.includes(f.fieldType) ? f.fieldType : 'text',
        placeholder: f.placeholder || '',
        helpText: f.helpText || '',
        options: Array.isArray(f.options) ? f.options : [],
        validationRules: rawRules,
        isRequired: Boolean(f.isRequired),
        sortOrder: index + 1
      };
    });

    // Guard against circular links saved via API or editor
    for (const fld of cleanFields) {
      const dep = fld.validationRules?.dependentConfig;
      if (dep?.enabled && dep.parentFieldKey && wouldCreateCycle(cleanFields, fld.fieldKey, dep.parentFieldKey)) {
        fld.validationRules = {
          ...fld.validationRules,
          dependentConfig: { ...dep, enabled: false }
        };
      }
    }

    if (this.pool) {
      try {
        await this.pool.query('DELETE FROM affidavit_field_configs WHERE affidavit_service_id = $1', [serviceId]);
        for (const fld of cleanFields) {
          await this.pool.query(
            `INSERT INTO affidavit_field_configs (
              id, affidavit_service_id, field_key, label, field_type,
              placeholder, help_text, options, validation_rules, is_required, sort_order
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)`,
            [
              fld.id,
              serviceId,
              fld.fieldKey,
              fld.label,
              fld.fieldType,
              fld.placeholder || '',
              fld.helpText || '',
              JSON.stringify(fld.options || []),
              JSON.stringify(fld.validationRules || {}),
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
      whatsappNumber: '',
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
      whatsappNumber:
        incoming.whatsappNumber !== undefined
          ? String(incoming.whatsappNumber).trim()
          : (existing.whatsappNumber || ''),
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
            occupation, phone_number, whatsapp_number, email, residential_address, nationality, state_of_origin,
            lga, town_of_origin, id_type, id_number, passport_photo_doc_id, signature_doc_id, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,CURRENT_TIMESTAMP)
          ON CONFLICT (user_id) DO UPDATE SET
            first_name = EXCLUDED.first_name,
            middle_name = EXCLUDED.middle_name,
            surname = EXCLUDED.surname,
            date_of_birth = EXCLUDED.date_of_birth,
            gender = EXCLUDED.gender,
            marital_status = EXCLUDED.marital_status,
            occupation = EXCLUDED.occupation,
            phone_number = EXCLUDED.phone_number,
            whatsapp_number = EXCLUDED.whatsapp_number,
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
            merged.whatsappNumber || '',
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

  public async saveDocumentRecord(
    doc: AffidavitDocumentRecord,
    fileBytes?: Buffer
  ): Promise<AffidavitDocumentRecord> {
    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO affidavit_documents (
            id, application_id, user_id, document_category, original_file_name,
            stored_relative_path, mime_type, file_size, sha256_checksum,
            uploaded_by_role, is_final_processed, file_bytes
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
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
            doc.isFinalProcessed,
            fileBytes || null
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

  public async getDocumentFileBytes(docId: string): Promise<Buffer | null> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          'SELECT file_bytes FROM affidavit_documents WHERE id = $1 LIMIT 1',
          [docId]
        );
        const raw = res.rows?.[0]?.file_bytes;
        if (raw && Buffer.isBuffer(raw)) return raw;
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return null;
  }

  public async getDocumentById(docId: string): Promise<AffidavitDocumentRecord | null> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          `SELECT id, application_id, user_id, document_category, original_file_name,
                  stored_relative_path, mime_type, file_size, sha256_checksum,
                  uploaded_by_role, is_final_processed, created_at
           FROM affidavit_documents WHERE id = $1 LIMIT 1`,
          [docId]
        );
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
    if (this.pool) {
      try {
        // Safely unlink any application reference so FK stays clean
        await this.pool.query('UPDATE affidavit_applications SET payment_id = NULL WHERE payment_id = $1', [id]).catch(() => {});
        await this.pool.query('DELETE FROM affidavit_payments WHERE id = $1', [id]);
        return { deleted: true, message: `Payment ${existing.reference} deleted.` };
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    this.store.applications = this.store.applications.map((a) =>
      a.paymentId === id ? { ...a, paymentId: null } : a
    );
    this.store.payments = this.store.payments.filter((p) => p.id !== id);
    this.saveLocalStore();
    return { deleted: true, message: `Payment ${existing.reference} deleted.` };
  }

  public async deleteApplication(id: string): Promise<{ deleted: boolean; referenceNumber?: string; message: string }> {
    if (this.pool) {
      try {
        const res = await this.pool.query('SELECT id, reference_number FROM affidavit_applications WHERE id = $1', [id]);
        if (res.rows.length === 0) {
          return { deleted: false, message: 'Service application not found.' };
        }
        const ref = res.rows[0].reference_number;
        await this.pool.query('UPDATE affidavit_payments SET application_id = NULL WHERE application_id = $1', [id]).catch(() => {});
        await this.pool.query('DELETE FROM affidavit_manual_deliveries WHERE application_id = $1', [id]).catch(() => {});
        await this.pool.query('DELETE FROM affidavit_documents WHERE application_id = $1', [id]).catch(() => {});
        await this.pool.query('DELETE FROM affidavit_application_answers WHERE application_id = $1', [id]).catch(() => {});
        await this.pool.query('DELETE FROM affidavit_applications WHERE id = $1', [id]);
        return {
          deleted: true,
          referenceNumber: ref,
          message: `Application ${ref} deleted permanently.`
        };
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const existing = this.store.applications.find((a) => a.id === id);
    if (!existing) {
      return { deleted: false, message: 'Service application not found.' };
    }
    this.store.payments = this.store.payments.map((p) =>
      p.applicationId === id ? { ...p, applicationId: null } : p
    );
    this.store.manualDeliveries = (this.store.manualDeliveries || []).filter((d) => d.applicationId !== id);
    this.store.documents = this.store.documents.filter((d) => d.applicationId !== id);
    this.store.generatedDocuments = (this.store.generatedDocuments || []).filter((g) => g.applicationId !== id);
    this.store.applications = this.store.applications.filter((a) => a.id !== id);
    this.saveLocalStore();
    return {
      deleted: true,
      referenceNumber: existing.referenceNumber,
      message: `Application ${existing.referenceNumber} deleted permanently.`
    };
  }

  public purgeUserLocalRecords(userId: string): void {
    const appIds = new Set(this.store.applications.filter((a) => a.userId === userId).map((a) => a.id));
    this.store.applications = this.store.applications.filter((a) => a.userId !== userId);
    this.store.payments = this.store.payments.filter((p) => p.userId !== userId);
    this.store.documents = this.store.documents.filter((d) => d.userId !== userId && !appIds.has(d.applicationId || ''));
    this.store.manualDeliveries = (this.store.manualDeliveries || []).filter((d) => d.userId !== userId && !appIds.has(d.applicationId));
    this.store.generatedDocuments = (this.store.generatedDocuments || []).filter((g) => !appIds.has(g.applicationId));
    this.store.customerProfiles = this.store.customerProfiles.filter((p) => p.userId !== userId);
    this.saveLocalStore();
  }

  public async createApplication(params: {
    userId: string;
    service: AffidavitServiceRecord;
    categoryName?: string | null;
    customerInfoSnapshot: Partial<CustomerAffidavitProfile>;
    answers: { fieldKey: string; fieldLabel: string; fieldValue: string }[];
    documentIds: string[];
    declarationConfirmed: boolean;
    actorName: string;
    paymentId?: string | null;
    paymentReference?: string | null;
    whatsappNumber?: string | null;
  }): Promise<AffidavitApplicationRecord> {
    const id = `aff-app-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const year = new Date().getFullYear();
    const referenceNumber = `DOC-${year}-${String(Math.floor(100000 + Math.random() * 900000))}`;
    const now = new Date().toISOString();
    const fulfilmentMethod: FulfilmentMethod = params.service.fulfilmentMethod || 'admin_processing';
    const initialStatus: AffidavitStatus =
      fulfilmentMethod === 'manual_digital_delivery' ? 'Awaiting Processing' : 'Submitted';
    const catId = params.service.categoryId || 'cat-affidavits-attestations';
    const catName = params.categoryName || params.service.categoryGroup || 'Documents & Affidavits';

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

    const savedWhatsapp = String(
      params.whatsappNumber ?? params.customerInfoSnapshot?.whatsappNumber ?? ''
    ).trim();

    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO affidavit_applications (
            id, reference_number, user_id, affidavit_service_id, affidavit_title_snapshot,
            category_id_snapshot, category_name_snapshot, fulfilment_method_snapshot,
            status, customer_info_snapshot, declaration_confirmed, admin_notes,
            payment_id, payment_reference, whatsapp_number, submitted_at, created_at, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'',$12,$13,$14,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
          [
            id,
            referenceNumber,
            params.userId,
            params.service.id,
            params.service.title,
            catId,
            catName,
            fulfilmentMethod,
            initialStatus,
            JSON.stringify(params.customerInfoSnapshot),
            params.declarationConfirmed,
            params.paymentId || null,
            params.paymentReference || null,
            savedWhatsapp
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

        const created = await this.getApplicationById(id, { forCustomer: true });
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
      categoryIdSnapshot: catId,
      categoryNameSnapshot: catName,
      fulfilmentMethodSnapshot: fulfilmentMethod,
      status: initialStatus,
      paymentId: params.paymentId || null,
      paymentReference: params.paymentReference || null,
      customerInfoSnapshot: params.customerInfoSnapshot,
      whatsappNumber: savedWhatsapp || null,
      declarationConfirmed: params.declarationConfirmed,
      adminNotes: '',
      adminTaxId: '',
      correctionNote: null,
      rejectionReason: null,
      finalDocumentId: null,
      fulfilmentPayload: null,
      fulfilledAt: null,
      fulfilledBy: null,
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

    return (await this.getApplicationById(id, { forCustomer: true }))!;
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
      whatsappNumber?: string | null;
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

    const updatedWhatsapp =
      params.whatsappNumber !== undefined
        ? String(params.whatsappNumber || '').trim()
        : String(params.customerInfoSnapshot?.whatsappNumber ?? existing.whatsappNumber ?? '').trim();

    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE affidavit_applications SET
            status = 'Pending Review',
            customer_info_snapshot = $2,
            declaration_confirmed = $3,
            whatsapp_number = $4,
            correction_note = NULL,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
          [applicationId, JSON.stringify(params.customerInfoSnapshot), params.declarationConfirmed, updatedWhatsapp]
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

        return await this.getApplicationById(applicationId, { forCustomer: true });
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
        whatsappNumber: updatedWhatsapp || null,
        declarationConfirmed: params.declarationConfirmed,
        correctionNote: null,
        updatedAt: now
      };
    }
    this.store.answers = [...this.store.answers.filter((a) => a.applicationId !== applicationId), ...answerRecords];
    await this.linkDocumentsToApplication(params.documentIds, applicationId, userId);
    this.store.statusHistory.unshift(historyEntry);
    this.saveLocalStore();
    return await this.getApplicationById(applicationId, { forCustomer: true });
  }

  private mapManualDeliveryRow(row: any): ManualDeliveryRecord {
    const rawData = row.delivery_data ?? row.deliveryData ?? row.delivery_values ?? row.deliveryValues;
    const rawSnap = row.delivery_fields_snapshot ?? row.deliveryFieldsSnapshot;
    return {
      id: row.id,
      applicationId: row.application_id ?? row.applicationId,
      serviceId: String(row.service_id ?? row.serviceId ?? ''),
      userId: String(row.user_id ?? row.userId ?? ''),
      version: Number(row.version || 1),
      deliveryData: rawData && typeof rawData === 'object' ? rawData : {},
      deliveryFieldsSnapshot: Array.isArray(rawSnap) ? rawSnap : [],
      instructions: String(row.instructions ?? ''),
      adminNote: String(row.admin_note ?? row.adminNote ?? ''),
      isApproved: Boolean(row.is_approved ?? row.isApproved),
      approvedBy: row.approved_by ?? row.approvedBy ?? null,
      approvedByName: row.approved_by_name ?? row.approvedByName ?? null,
      approvedAt:
        row.approved_at instanceof Date ? row.approved_at.toISOString() : (row.approved_at ?? row.approvedAt ?? null),
      pdfDocumentId: row.pdf_document_id ?? row.pdfDocumentId ?? null,
      emailStatus: (row.email_status ?? row.emailStatus ?? 'not_sent') as ManualDeliveryRecord['emailStatus'],
      emailRecipient: row.email_recipient ?? row.emailRecipient ?? null,
      emailSentAt:
        row.email_sent_at instanceof Date
          ? row.email_sent_at.toISOString()
          : (row.email_sent_at ?? row.emailSentAt ?? null),
      emailError: row.email_error ?? row.emailError ?? null,
      createdBy: String(row.created_by ?? row.createdBy ?? ''),
      createdByName: String(row.created_by_name ?? row.createdByName ?? ''),
      createdAt:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? row.createdAt ?? ''),
      updatedAt:
        row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at ?? row.updatedAt ?? '')
    };
  }

  private async hydrateApplication(
    row: any,
    includeHistoryAndAnswers = true,
    forCustomer = false
  ): Promise<AffidavitApplicationRecord> {
    const base: AffidavitApplicationRecord = {
      id: row.id,
      referenceNumber: row.reference_number ?? row.referenceNumber,
      userId: row.user_id ?? row.userId,
      affidavitServiceId: row.affidavit_service_id ?? row.affidavitServiceId,
      affidavitTitleSnapshot: row.affidavit_title_snapshot ?? row.affidavitTitleSnapshot,
      categoryIdSnapshot: row.category_id_snapshot ?? row.categoryIdSnapshot ?? null,
      categoryNameSnapshot: row.category_name_snapshot ?? row.categoryNameSnapshot ?? null,
      fulfilmentMethodSnapshot:
        row.fulfilment_method_snapshot ?? row.fulfilmentMethodSnapshot ?? 'admin_processing',
      status: row.status,
      paymentId: row.payment_id ?? row.paymentId ?? null,
      paymentReference: row.payment_reference ?? row.paymentReference ?? null,
      customerInfoSnapshot: row.customer_info_snapshot ?? row.customerInfoSnapshot ?? {},
      whatsappNumber:
        String(
          row.whatsapp_number ??
            row.whatsappNumber ??
            (row.customer_info_snapshot ?? row.customerInfoSnapshot)?.whatsappNumber ??
            ''
        ).trim() || null,
      declarationConfirmed: Boolean(row.declaration_confirmed ?? row.declarationConfirmed),
      adminNotes: forCustomer ? '' : (row.admin_notes ?? row.adminNotes ?? ''),
      adminTaxId: forCustomer ? undefined : (row.admin_tax_id ?? row.adminTaxId ?? ''),
      correctionNote: row.correction_note ?? row.correctionNote ?? null,
      noteExchanges: Array.isArray(row.note_exchanges ?? row.noteExchanges)
        ? (row.note_exchanges ?? row.noteExchanges)
        : [],
      rejectionReason: row.rejection_reason ?? row.rejectionReason ?? null,
      finalDocumentId: row.final_document_id ?? row.finalDocumentId ?? null,
      activeManualDeliveryId: row.active_manual_delivery_id ?? row.activeManualDeliveryId ?? null,
      fulfilmentPayload:
        forCustomer && row.status !== 'Completed'
          ? null
          : (row.fulfilment_payload ?? row.fulfilmentPayload ?? null),
      fulfilledAt:
        row.fulfilled_at instanceof Date ? row.fulfilled_at.toISOString() : (row.fulfilled_at ?? row.fulfilledAt ?? null),
      fulfilledBy: row.fulfilled_by ?? row.fulfilledBy ?? null,
      submittedAt:
        row.submitted_at instanceof Date ? row.submitted_at.toISOString() : (row.submitted_at ?? row.submittedAt ?? null),
      createdAt:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? row.createdAt ?? ''),
      updatedAt:
        row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at ?? row.updatedAt ?? ''),
      userFullName: row.user_full_name ?? row.userFullName,
      userEmail: row.user_email ?? row.userEmail,
      userPhone: row.user_phone ?? row.userPhone,
      startedByAdminId: row.started_by_admin_id ?? row.startedByAdminId ?? null,
      startedByAdminName: row.started_by_admin_name ?? row.startedByAdminName ?? null,
      startedByAdminRole: row.started_by_admin_role ?? row.startedByAdminRole ?? null,
      startedByAdminCode: row.started_by_admin_code ?? row.startedByAdminCode ?? null,
      startedAt:
        row.started_at instanceof Date ? row.started_at.toISOString() : (row.started_at ?? row.startedAt ?? null),
      completedByAdminId: row.completed_by_admin_id ?? row.completedByAdminId ?? null,
      completedByAdminName: row.completed_by_admin_name ?? row.completedByAdminName ?? null,
      completedByAdminRole: row.completed_by_admin_role ?? row.completedByAdminRole ?? null,
      completedByAdminCode: row.completed_by_admin_code ?? row.completedByAdminCode ?? null,
      completedAt:
        row.completed_at instanceof Date ? row.completed_at.toISOString() : (row.completed_at ?? row.completedAt ?? null)
    };

    if (!includeHistoryAndAnswers) {
      return base;
    }

    let rawDeliveries: ManualDeliveryRecord[] = [];

    if (this.pool) {
      const [ansRes, docRes, histRes, dlvRes] = await Promise.all([
        this.pool.query('SELECT * FROM affidavit_application_answers WHERE application_id = $1 ORDER BY id ASC', [base.id]),
        this.pool.query(
          `SELECT id, application_id, user_id, document_category, original_file_name,
                  stored_relative_path, mime_type, file_size, sha256_checksum,
                  uploaded_by_role, is_final_processed, created_at
           FROM affidavit_documents WHERE application_id = $1 ORDER BY created_at DESC`,
          [base.id]
        ),
        this.pool.query('SELECT * FROM affidavit_status_history WHERE application_id = $1 ORDER BY created_at DESC', [base.id]),
        this.pool.query('SELECT * FROM manual_deliveries WHERE application_id = $1 ORDER BY version DESC', [base.id])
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
      base.statusHistory = histRes.rows.map((h) => ({
        id: h.id,
        applicationId: h.application_id,
        status: h.status,
        changedById: h.changed_by_id,
        changedByName: h.changed_by_name,
        note: h.note,
        createdAt: h.created_at instanceof Date ? h.created_at.toISOString() : String(h.created_at || '')
      }));
      rawDeliveries = dlvRes.rows.map((d) => this.mapManualDeliveryRow(d));
    } else {
      base.answers = this.store.answers.filter((a) => a.applicationId === base.id);
      base.documents = this.store.documents
        .filter((d) => d.applicationId === base.id)
        .map((d) => {
          const clone = { ...d };
          delete clone.storedRelativePath;
          return clone;
        });
      base.statusHistory = this.store.statusHistory
        .filter((h) => h.applicationId === base.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      rawDeliveries = (this.store.manualDeliveries || [])
        .filter((d) => d.applicationId === base.id)
        .sort((a, b) => b.version - a.version);
    }

    // Strict customer redaction gate: NEVER leak draft delivery credentials/instructions before approval
    if (forCustomer) {
      const approvedDeliveries = rawDeliveries.filter((d) => d.isApproved);
      base.manualDeliveries = approvedDeliveries;
      const activeApproved =
        (base.activeManualDeliveryId && approvedDeliveries.find((d) => d.id === base.activeManualDeliveryId)) ||
        approvedDeliveries[0] ||
        null;
      base.manualDelivery = base.status === 'Completed' ? activeApproved : null;
      if (base.status !== 'Completed') {
        base.finalDocumentId = null;
        base.finalDocument = null;
        base.documents = (base.documents || []).filter((d) => !d.isFinalProcessed);
      } else {
        base.finalDocument =
          (base.finalDocumentId && base.documents.find((d) => d.id === base.finalDocumentId)) ||
          base.documents.find((d) => d.isFinalProcessed) ||
          null;
      }
    } else {
      base.manualDeliveries = rawDeliveries;
      base.manualDelivery =
        (base.activeManualDeliveryId && rawDeliveries.find((d) => d.id === base.activeManualDeliveryId)) ||
        rawDeliveries[0] ||
        null;
      base.finalDocument =
        (base.finalDocumentId && base.documents.find((d) => d.id === base.finalDocumentId)) ||
        base.documents.find((d) => d.isFinalProcessed) ||
        null;
    }

    return base;
  }

  public async getApplicationById(
    id: string,
    options?: { forCustomer?: boolean }
  ): Promise<AffidavitApplicationRecord | null> {
    const forCustomer = Boolean(options?.forCustomer);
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
        return await this.hydrateApplication(res.rows[0], true, forCustomer);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const app = this.store.applications.find((a) => a.id === id);
    if (!app) return null;
    return await this.hydrateApplication(app, true, forCustomer);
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
        return await Promise.all(res.rows.map((r) => this.hydrateApplication(r, true, true)));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const apps = this.store.applications.filter((a) => a.userId === userId);
    return await Promise.all(apps.map((a) => this.hydrateApplication(a, true, true)));
  }

  public async listAllApplicationsForAdmin(filters?: {
    search?: string;
    serviceId?: string;
    categoryId?: string;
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
        if (filters?.categoryId) {
          params.push(filters.categoryId);
          conditions.push(`a.category_id_snapshot = $${params.length}`);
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
      if (filters?.categoryId) {
        rawList = rawList.filter(
          (a) => (a.categoryIdSnapshot || 'cat-affidavits-attestations') === filters.categoryId
        );
      }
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
          (snap.phoneNumber || item.userPhone || '').toLowerCase().includes(q) ||
          item.affidavitTitleSnapshot.toLowerCase().includes(q)
        );
      });
    }

    return list;
  }

  public async recordApplicationStartedByAdmin(
    applicationId: string,
    actor: { id: string; name: string; role: string; code: string }
  ): Promise<AffidavitApplicationRecord | null> {
    const existing = await this.getApplicationById(applicationId);
    if (!existing) return null;
    if (existing.startedByAdminId || existing.startedByAdminName) {
      return existing; // Never overwrite the original starter
    }
    const now = new Date().toISOString();
    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE affidavit_applications SET
            started_by_admin_id = COALESCE(started_by_admin_id, $2),
            started_by_admin_name = COALESCE(started_by_admin_name, $3),
            started_by_admin_role = COALESCE(started_by_admin_role, $4),
            started_by_admin_code = COALESCE(started_by_admin_code, $5),
            started_at = COALESCE(started_at, $6::timestamptz)
           WHERE id = $1 AND started_by_admin_id IS NULL`,
          [applicationId, actor.id, actor.name, actor.role, actor.code, now]
        );
        return await this.getApplicationById(applicationId);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    const idx = this.store.applications.findIndex((a) => a.id === applicationId);
    if (idx !== -1 && !this.store.applications[idx].startedByAdminId) {
      this.store.applications[idx] = {
        ...this.store.applications[idx],
        startedByAdminId: actor.id,
        startedByAdminName: actor.name,
        startedByAdminRole: actor.role,
        startedByAdminCode: actor.code,
        startedAt: now
      };
      this.saveLocalStore();
    }
    return await this.getApplicationById(applicationId);
  }

  public async updateApplicationByAdmin(
    applicationId: string,
    params: {
      status?: AffidavitStatus;
      adminNotes?: string;
      adminTaxId?: string;
      correctionNote?: string | null;
      rejectionReason?: string | null;
      finalDocumentId?: string | null;
      fulfilmentPayload?: FulfilmentPayload | null;
      fulfilledAt?: string | null;
      fulfilledBy?: string | null;
      adminId: string;
      adminName: string;
      adminRole?: string;
      adminCode?: string;
      historyNote?: string;
    }
  ): Promise<AffidavitApplicationRecord | null> {
    const existing = await this.getApplicationById(applicationId);
    if (!existing) return null;

    const nextStatus = params.status || existing.status;
    const nextAdminNotes = params.adminNotes !== undefined ? params.adminNotes : existing.adminNotes;
    const nextAdminTaxId = params.adminTaxId !== undefined ? String(params.adminTaxId).trim() : (existing.adminTaxId || '');
    const nextCorrection = params.correctionNote !== undefined ? params.correctionNote : existing.correctionNote;
    const nextRejection = params.rejectionReason !== undefined ? params.rejectionReason : existing.rejectionReason;
    const nextFinalDocId = params.finalDocumentId !== undefined ? params.finalDocumentId : existing.finalDocumentId;
    const nextFulfilmentPayload =
      params.fulfilmentPayload !== undefined ? params.fulfilmentPayload : existing.fulfilmentPayload;
    const nextFulfilledAt = params.fulfilledAt !== undefined ? params.fulfilledAt : existing.fulfilledAt;
    const nextFulfilledBy = params.fulfilledBy !== undefined ? params.fulfilledBy : existing.fulfilledBy;
    const now = new Date().toISOString();

    const actorRole = params.adminRole || 'Admin';
    const actorCode = params.adminCode || '';
    const hasStarter = Boolean(existing.startedByAdminId || existing.startedByAdminName);
    const nextStartedId = hasStarter ? existing.startedByAdminId : params.adminId;
    const nextStartedName = hasStarter ? existing.startedByAdminName : params.adminName;
    const nextStartedRole = hasStarter ? existing.startedByAdminRole : actorRole;
    const nextStartedCode = hasStarter ? existing.startedByAdminCode : actorCode;
    const nextStartedAt = hasStarter ? existing.startedAt : now;

    const isCompleting = ['Completed', 'Approved', 'Ready for Collection'].includes(nextStatus);
    const nextCompletedId = isCompleting ? params.adminId : existing.completedByAdminId;
    const nextCompletedName = isCompleting ? params.adminName : existing.completedByAdminName;
    const nextCompletedRole = isCompleting ? actorRole : existing.completedByAdminRole;
    const nextCompletedCode = isCompleting ? actorCode : existing.completedByAdminCode;
    const nextCompletedAt = isCompleting ? (existing.completedAt || now) : existing.completedAt;

    const shouldRecordHistory = Boolean(
      params.status || params.historyNote || params.finalDocumentId || params.fulfilmentPayload
    );
    const historyEntry: AffidavitStatusHistoryRecord | null = shouldRecordHistory
      ? {
          id: `${applicationId}-hist-${Date.now()}`,
          applicationId,
          status: nextStatus,
          changedById: params.adminId,
          changedByName: actorCode ? `${params.adminName} [${actorCode}]` : params.adminName,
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
            fulfilment_payload = COALESCE($7::jsonb, fulfilment_payload),
            fulfilled_at = COALESCE($8::timestamptz, fulfilled_at),
            fulfilled_by = COALESCE($9, fulfilled_by),
            admin_tax_id = $10,
            started_by_admin_id = COALESCE(started_by_admin_id, $11),
            started_by_admin_name = COALESCE(started_by_admin_name, $12),
            started_by_admin_role = COALESCE(started_by_admin_role, $13),
            started_by_admin_code = COALESCE(started_by_admin_code, $14),
            started_at = COALESCE(started_at, $15::timestamptz),
            completed_by_admin_id = $16,
            completed_by_admin_name = $17,
            completed_by_admin_role = $18,
            completed_by_admin_code = $19,
            completed_at = $20::timestamptz,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
          [
            applicationId,
            nextStatus,
            nextAdminNotes,
            nextCorrection || null,
            nextRejection || null,
            nextFinalDocId || null,
            params.fulfilmentPayload !== undefined && params.fulfilmentPayload
              ? JSON.stringify(params.fulfilmentPayload)
              : null,
            nextFulfilledAt || null,
            nextFulfilledBy || null,
            nextAdminTaxId,
            nextStartedId || null,
            nextStartedName || null,
            nextStartedRole || null,
            nextStartedCode || null,
            nextStartedAt || null,
            nextCompletedId || null,
            nextCompletedName || null,
            nextCompletedRole || null,
            nextCompletedCode || null,
            nextCompletedAt || null
          ]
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
        adminTaxId: nextAdminTaxId,
        correctionNote: nextCorrection || null,
        rejectionReason: nextRejection || null,
        finalDocumentId: nextFinalDocId || null,
        fulfilmentPayload: nextFulfilmentPayload || null,
        fulfilledAt: nextFulfilledAt || null,
        fulfilledBy: nextFulfilledBy || null,
        startedByAdminId: nextStartedId || null,
        startedByAdminName: nextStartedName || null,
        startedByAdminRole: nextStartedRole || null,
        startedByAdminCode: nextStartedCode || null,
        startedAt: nextStartedAt || null,
        completedByAdminId: nextCompletedId || null,
        completedByAdminName: nextCompletedName || null,
        completedByAdminRole: nextCompletedRole || null,
        completedByAdminCode: nextCompletedCode || null,
        completedAt: nextCompletedAt || null,
        updatedAt: now
      };
    }
    if (historyEntry) {
      this.store.statusHistory.unshift(historyEntry);
    }
    this.saveLocalStore();
    return await this.getApplicationById(applicationId);
  }

  // ==================== MANUAL PROCESSING & DIGITAL DELIVERY REPOSITORY ====================

  public async listManualDeliveriesByApplication(applicationId: string): Promise<ManualDeliveryRecord[]> {
    if (this.pool) {
      try {
        const res = await this.pool.query(
          'SELECT * FROM manual_deliveries WHERE application_id = $1 ORDER BY version DESC',
          [applicationId]
        );
        return res.rows.map((r) => this.mapManualDeliveryRow(r));
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return (this.store.manualDeliveries || [])
      .filter((d) => d.applicationId === applicationId)
      .sort((a, b) => b.version - a.version);
  }

  public async getManualDeliveryById(id: string): Promise<ManualDeliveryRecord | null> {
    if (this.pool) {
      try {
        const res = await this.pool.query('SELECT * FROM manual_deliveries WHERE id = $1 LIMIT 1', [id]);
        if (res.rows.length === 0) return null;
        return this.mapManualDeliveryRow(res.rows[0]);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }
    return (this.store.manualDeliveries || []).find((d) => d.id === id) || null;
  }

  public async saveManualDeliveryDraft(params: {
    applicationId: string;
    deliveryValues: Record<string, string>;
    instructions: string;
    adminNote: string;
    status: AffidavitStatus;
    correctionNote?: string | null;
    rejectionReason?: string | null;
    adminId: string;
    adminName: string;
    adminRole?: string;
    adminCode?: string;
  }): Promise<{ application: AffidavitApplicationRecord; delivery: ManualDeliveryRecord } | null> {
    const app = await this.getApplicationById(params.applicationId);
    if (!app) return null;

    const svc = await this.getServiceByIdOrSlug(app.affidavitServiceId);
    const fieldsSnapshot = svc?.deliveryFields || [];

    const existingList = await this.listManualDeliveriesByApplication(params.applicationId);
    const latestUnapproved = existingList.find((d) => !d.isApproved);
    const now = new Date().toISOString();
    let deliveryId: string;
    let version = 1;

    if (latestUnapproved) {
      deliveryId = latestUnapproved.id;
      version = latestUnapproved.version;
    } else {
      version = (existingList[0]?.version || 0) + 1;
      deliveryId = `mdlv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const record: ManualDeliveryRecord = {
      id: deliveryId,
      applicationId: params.applicationId,
      serviceId: app.affidavitServiceId,
      userId: app.userId,
      version,
      deliveryData: params.deliveryValues || {},
      deliveryFieldsSnapshot: fieldsSnapshot,
      instructions: params.instructions || '',
      adminNote: params.adminNote || '',
      isApproved: false,
      approvedBy: null,
      approvedByName: null,
      approvedAt: null,
      pdfDocumentId: null,
      emailStatus: 'not_sent',
      emailRecipient: null,
      emailSentAt: null,
      emailError: null,
      createdBy: latestUnapproved?.createdBy || params.adminId,
      createdByName: latestUnapproved?.createdByName || params.adminName,
      createdAt: latestUnapproved?.createdAt || now,
      updatedAt: now
    };

    const nextStatus = params.status;
    const historyNote = `Saved manual processing draft v${version} (Status: ${nextStatus}).`;
    const historyEntry: AffidavitStatusHistoryRecord = {
      id: `${params.applicationId}-hist-${Date.now()}`,
      applicationId: params.applicationId,
      status: nextStatus,
      changedById: params.adminId,
      changedByName: params.adminName,
      note: historyNote,
      createdAt: now
    };

    if (this.pool) {
      try {
        if (latestUnapproved) {
          await this.pool.query(
            `UPDATE manual_deliveries SET
              delivery_data = $2::jsonb,
              delivery_fields_snapshot = $3::jsonb,
              instructions = $4,
              admin_note = $5,
              updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [
              deliveryId,
              JSON.stringify(record.deliveryData),
              JSON.stringify(record.deliveryFieldsSnapshot),
              record.instructions || '',
              record.adminNote
            ]
          );
        } else {
          await this.pool.query(
            `INSERT INTO manual_deliveries (
              id, application_id, service_id, user_id, version, delivery_data, delivery_fields_snapshot,
              instructions, admin_note, is_approved, email_status, created_by, created_by_name
            ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,FALSE,'not_sent',$10,$11)`,
            [
              record.id,
              record.applicationId,
              record.serviceId,
              record.userId,
              record.version,
              JSON.stringify(record.deliveryData),
              JSON.stringify(record.deliveryFieldsSnapshot),
              record.instructions || '',
              record.adminNote,
              params.adminId,
              params.adminName
            ]
          );
        }

        await this.pool.query(
          `UPDATE affidavit_applications SET
            status = $2,
            admin_notes = $3,
            correction_note = $4,
            rejection_reason = $5,
            active_manual_delivery_id = COALESCE(active_manual_delivery_id, $6),
            started_by_admin_id = COALESCE(started_by_admin_id, $7),
            started_by_admin_name = COALESCE(started_by_admin_name, $8),
            started_by_admin_role = COALESCE(started_by_admin_role, $9),
            started_by_admin_code = COALESCE(started_by_admin_code, $10),
            started_at = COALESCE(started_at, $11::timestamptz),
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [
            params.applicationId,
            nextStatus,
            params.adminNote,
            params.correctionNote !== undefined ? params.correctionNote : app.correctionNote,
            params.rejectionReason !== undefined ? params.rejectionReason : app.rejectionReason,
            deliveryId,
            params.adminId,
            params.adminName,
            params.adminRole || 'Admin',
            params.adminCode || '',
            now
          ]
        );

        await this.pool.query(
          `INSERT INTO affidavit_status_history (id, application_id, status, changed_by_id, changed_by_name, note)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [historyEntry.id, params.applicationId, historyEntry.status, historyEntry.changedById, historyEntry.changedByName, historyEntry.note]
        );

        const updatedApp = await this.getApplicationById(params.applicationId);
        const savedDlv = await this.getManualDeliveryById(deliveryId);
        if (updatedApp && savedDlv) return { application: updatedApp, delivery: savedDlv };
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    if (!Array.isArray(this.store.manualDeliveries)) this.store.manualDeliveries = [];
    const dlvIdx = this.store.manualDeliveries.findIndex((d) => d.id === deliveryId);
    if (dlvIdx !== -1) this.store.manualDeliveries[dlvIdx] = record;
    else this.store.manualDeliveries.unshift(record);

    const appIdx = this.store.applications.findIndex((a) => a.id === params.applicationId);
    if (appIdx !== -1) {
      this.store.applications[appIdx] = {
        ...this.store.applications[appIdx],
        status: nextStatus,
        adminNotes: params.adminNote,
        correctionNote:
          params.correctionNote !== undefined ? params.correctionNote : this.store.applications[appIdx].correctionNote,
        rejectionReason:
          params.rejectionReason !== undefined ? params.rejectionReason : this.store.applications[appIdx].rejectionReason,
        activeManualDeliveryId: this.store.applications[appIdx].activeManualDeliveryId || deliveryId,
        startedByAdminId: this.store.applications[appIdx].startedByAdminId || params.adminId,
        startedByAdminName: this.store.applications[appIdx].startedByAdminName || params.adminName,
        startedByAdminRole: this.store.applications[appIdx].startedByAdminRole || params.adminRole || 'Admin',
        startedByAdminCode: this.store.applications[appIdx].startedByAdminCode || params.adminCode || '',
        startedAt: this.store.applications[appIdx].startedAt || now,
        updatedAt: now
      };
    }
    this.store.statusHistory.unshift(historyEntry);
    this.saveLocalStore();

    const updatedApp = (await this.getApplicationById(params.applicationId))!;
    return { application: updatedApp, delivery: record };
  }

  public async approveManualDelivery(params: {
    applicationId: string;
    deliveryValues: Record<string, string>;
    instructions: string;
    adminNote: string;
    pdfDocumentId: string;
    fulfilmentPayload: FulfilmentPayload;
    adminId: string;
    adminName: string;
    adminRole?: string;
    adminCode?: string;
  }): Promise<{ application: AffidavitApplicationRecord; delivery: ManualDeliveryRecord } | null> {
    const app = await this.getApplicationById(params.applicationId);
    if (!app) return null;

    const svc = await this.getServiceByIdOrSlug(app.affidavitServiceId);
    const fieldsSnapshot = svc?.deliveryFields || [];

    const existingList = await this.listManualDeliveriesByApplication(params.applicationId);
    const latestUnapproved = existingList.find((d) => !d.isApproved);
    const now = new Date().toISOString();

    const deliveryId = latestUnapproved
      ? latestUnapproved.id
      : `mdlv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const version = latestUnapproved ? latestUnapproved.version : (existingList[0]?.version || 0) + 1;

    const approvedRecord: ManualDeliveryRecord = {
      id: deliveryId,
      applicationId: params.applicationId,
      serviceId: app.affidavitServiceId,
      userId: app.userId,
      version,
      deliveryData: params.deliveryValues,
      deliveryFieldsSnapshot: fieldsSnapshot,
      instructions: params.instructions,
      adminNote: params.adminNote,
      isApproved: true,
      approvedBy: params.adminId,
      approvedByName: params.adminName,
      approvedAt: now,
      pdfDocumentId: params.pdfDocumentId,
      emailStatus: 'not_sent',
      emailRecipient: null,
      emailSentAt: null,
      emailError: null,
      createdBy: latestUnapproved?.createdBy || params.adminId,
      createdByName: latestUnapproved?.createdByName || params.adminName,
      createdAt: latestUnapproved?.createdAt || now,
      updatedAt: now
    };

    const historyEntry: AffidavitStatusHistoryRecord = {
      id: `${params.applicationId}-hist-${Date.now()}`,
      applicationId: params.applicationId,
      status: 'Completed',
      changedById: params.adminId,
      changedByName: params.adminName,
      note: `Official MenMex Digital Delivery Card v${version} approved and released to customer.`,
      createdAt: now
    };

    if (this.pool) {
      try {
        if (latestUnapproved) {
          await this.pool.query(
            `UPDATE manual_deliveries SET
              delivery_data = $2::jsonb,
              delivery_fields_snapshot = $3::jsonb,
              instructions = $4,
              admin_note = $5,
              is_approved = TRUE,
              approved_by = $6,
              approved_by_name = $7,
              approved_at = CURRENT_TIMESTAMP,
              pdf_document_id = $8,
              email_status = 'not_sent',
              updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [
              deliveryId,
              JSON.stringify(approvedRecord.deliveryData),
              JSON.stringify(approvedRecord.deliveryFieldsSnapshot),
              approvedRecord.instructions || '',
              approvedRecord.adminNote,
              params.adminId,
              params.adminName,
              params.pdfDocumentId
            ]
          );
        } else {
          await this.pool.query(
            `INSERT INTO manual_deliveries (
              id, application_id, service_id, user_id, version, delivery_data, delivery_fields_snapshot,
              instructions, admin_note, is_approved, approved_by, approved_by_name, approved_at,
              pdf_document_id, email_status, created_by, created_by_name
            ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,TRUE,$10,$11,CURRENT_TIMESTAMP,$12,'not_sent',$10,$11)`,
            [
              approvedRecord.id,
              approvedRecord.applicationId,
              approvedRecord.serviceId,
              approvedRecord.userId,
              approvedRecord.version,
              JSON.stringify(approvedRecord.deliveryData),
              JSON.stringify(approvedRecord.deliveryFieldsSnapshot),
              approvedRecord.instructions || '',
              approvedRecord.adminNote,
              params.adminId,
              params.adminName,
              params.pdfDocumentId
            ]
          );
        }

        await this.pool.query(
          `UPDATE affidavit_applications SET
            status = 'Completed',
            admin_notes = $2,
            correction_note = NULL,
            rejection_reason = NULL,
            final_document_id = $3,
            active_manual_delivery_id = $4,
            fulfilment_payload = $5::jsonb,
            fulfilled_at = CURRENT_TIMESTAMP,
            fulfilled_by = $6,
            started_by_admin_id = COALESCE(started_by_admin_id, $7),
            started_by_admin_name = COALESCE(started_by_admin_name, $8),
            started_by_admin_role = COALESCE(started_by_admin_role, $9),
            started_by_admin_code = COALESCE(started_by_admin_code, $10),
            started_at = COALESCE(started_at, $11::timestamptz),
            completed_by_admin_id = $7,
            completed_by_admin_name = $8,
            completed_by_admin_role = $9,
            completed_by_admin_code = $10,
            completed_at = $11::timestamptz,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [
            params.applicationId,
            params.adminNote,
            params.pdfDocumentId,
            deliveryId,
            JSON.stringify(params.fulfilmentPayload),
            params.adminName,
            params.adminId,
            params.adminName,
            params.adminRole || 'Admin',
            params.adminCode || '',
            now
          ]
        );

        await this.pool.query(
          `INSERT INTO affidavit_status_history (id, application_id, status, changed_by_id, changed_by_name, note)
           VALUES ($1,$2,'Completed',$3,$4,$5)`,
          [historyEntry.id, params.applicationId, params.adminId, params.adminName, historyEntry.note]
        );

        const updatedApp = await this.getApplicationById(params.applicationId);
        const savedDlv = await this.getManualDeliveryById(deliveryId);
        if (updatedApp && savedDlv) return { application: updatedApp, delivery: savedDlv };
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    if (!Array.isArray(this.store.manualDeliveries)) this.store.manualDeliveries = [];
    const dlvIdx = this.store.manualDeliveries.findIndex((d) => d.id === deliveryId);
    if (dlvIdx !== -1) this.store.manualDeliveries[dlvIdx] = approvedRecord;
    else this.store.manualDeliveries.unshift(approvedRecord);

    const appIdx = this.store.applications.findIndex((a) => a.id === params.applicationId);
    if (appIdx !== -1) {
      this.store.applications[appIdx] = {
        ...this.store.applications[appIdx],
        status: 'Completed',
        adminNotes: params.adminNote,
        correctionNote: null,
        rejectionReason: null,
        finalDocumentId: params.pdfDocumentId,
        activeManualDeliveryId: deliveryId,
        fulfilmentPayload: params.fulfilmentPayload,
        fulfilledAt: now,
        fulfilledBy: params.adminName,
        startedByAdminId: this.store.applications[appIdx].startedByAdminId || params.adminId,
        startedByAdminName: this.store.applications[appIdx].startedByAdminName || params.adminName,
        startedByAdminRole: this.store.applications[appIdx].startedByAdminRole || params.adminRole || 'Admin',
        startedByAdminCode: this.store.applications[appIdx].startedByAdminCode || params.adminCode || '',
        startedAt: this.store.applications[appIdx].startedAt || now,
        completedByAdminId: params.adminId,
        completedByAdminName: params.adminName,
        completedByAdminRole: params.adminRole || 'Admin',
        completedByAdminCode: params.adminCode || '',
        completedAt: now,
        updatedAt: now
      };
    }
    this.store.statusHistory.unshift(historyEntry);
    this.saveLocalStore();

    const updatedApp = (await this.getApplicationById(params.applicationId))!;
    return { application: updatedApp, delivery: approvedRecord };
  }

  public async updateManualDeliveryEmailStatus(
    deliveryId: string,
    emailStatus: ManualDeliveryRecord['emailStatus'],
    emailRecipient: string | null,
    emailError?: string | null
  ): Promise<ManualDeliveryRecord | null> {
    const now = new Date().toISOString();
    const sentAt = emailStatus === 'sent' || emailStatus === 'logged' ? now : null;

    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE manual_deliveries SET
            email_status = $2,
            email_recipient = $3,
            email_sent_at = COALESCE($4::timestamptz, email_sent_at),
            email_error = $5,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [deliveryId, emailStatus, emailRecipient, sentAt, emailError || null]
        );
        return await this.getManualDeliveryById(deliveryId);
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = (this.store.manualDeliveries || []).findIndex((d) => d.id === deliveryId);
    if (idx === -1) return null;
    this.store.manualDeliveries[idx] = {
      ...this.store.manualDeliveries[idx],
      emailStatus,
      emailRecipient,
      emailSentAt: sentAt || this.store.manualDeliveries[idx].emailSentAt,
      emailError: emailError || null,
      updatedAt: now
    };
    this.saveLocalStore();
    return this.store.manualDeliveries[idx];
  }

  public async saveApplicationNoteExchanges(
    applicationId: string,
    noteExchanges: ApplicationNoteExchange[],
    options?: {
      status?: AffidavitStatus;
      actorId: string;
      actorName: string;
      historyNote?: string;
      linkDocumentIds?: string[];
      userIdForLink?: string;
      forCustomer?: boolean;
    }
  ): Promise<AffidavitApplicationRecord | null> {
    const existing = await this.getApplicationById(applicationId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextStatus = options?.status || existing.status;

    if (options?.linkDocumentIds && options.linkDocumentIds.length > 0 && options.userIdForLink) {
      await this.linkDocumentsToApplication(options.linkDocumentIds, applicationId, options.userIdForLink);
    }

    const historyEntry: AffidavitStatusHistoryRecord | null = options?.historyNote
      ? {
          id: `${applicationId}-hist-${Date.now()}-${Math.floor(Math.random() * 900)}`,
          applicationId,
          status: nextStatus,
          changedById: options.actorId,
          changedByName: options.actorName,
          note: options.historyNote,
          createdAt: now
        }
      : null;

    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE affidavit_applications SET
            note_exchanges = $2::jsonb,
            status = $3,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [applicationId, JSON.stringify(noteExchanges), nextStatus]
        );
        if (historyEntry) {
          await this.pool.query(
            `INSERT INTO affidavit_status_history (id, application_id, status, changed_by_id, changed_by_name, note)
             VALUES ($1,$2,$3,$4,$5,$6)`,
            [
              historyEntry.id,
              applicationId,
              historyEntry.status,
              historyEntry.changedById,
              historyEntry.changedByName,
              historyEntry.note
            ]
          );
        }
        return await this.getApplicationById(applicationId, { forCustomer: Boolean(options?.forCustomer) });
      } catch (err) {
        this.handlePgFailure(err);
      }
    }

    const idx = this.store.applications.findIndex((a) => a.id === applicationId);
    if (idx !== -1) {
      this.store.applications[idx] = {
        ...this.store.applications[idx],
        noteExchanges,
        status: nextStatus,
        updatedAt: now
      };
    }
    if (historyEntry) {
      this.store.statusHistory.unshift(historyEntry);
    }
    this.saveLocalStore();
    return await this.getApplicationById(applicationId, { forCustomer: Boolean(options?.forCustomer) });
  }
}
