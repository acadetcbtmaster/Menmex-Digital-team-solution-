-- Universal Dynamic Document & Affidavit Engine Migration (PostgreSQL)
-- Non-destructive upgrade extending affidavit_services, affidavit_field_configs, affidavit_applications,
-- and creating document_templates and service_generated_documents.

CREATE TABLE IF NOT EXISTS document_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  header_banner_text TEXT NOT NULL DEFAULT '',
  sub_header_text TEXT NOT NULL DEFAULT '',
  recipient_block TEXT NOT NULL DEFAULT '',
  document_title TEXT NOT NULL,
  body_blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
  footer_signature_text TEXT NOT NULL DEFAULT '',
  font_family TEXT NOT NULL DEFAULT 'Times',
  title_font_size INTEGER NOT NULL DEFAULT 15,
  body_font_size INTEGER NOT NULL DEFAULT 11,
  line_gap INTEGER NOT NULL DEFAULT 4,
  margin_top INTEGER NOT NULL DEFAULT 56,
  margin_right INTEGER NOT NULL DEFAULT 56,
  margin_bottom INTEGER NOT NULL DEFAULT 56,
  margin_left INTEGER NOT NULL DEFAULT 56,
  show_reference_header BOOLEAN NOT NULL DEFAULT TRUE,
  show_submission_date BOOLEAN NOT NULL DEFAULT TRUE,
  field_mappings JSONB NOT NULL DEFAULT '{}'::jsonb,
  sample_file_name TEXT,
  sample_file_mime TEXT,
  sample_file_path TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE affidavit_services
  ADD COLUMN IF NOT EXISTS category_id TEXT NOT NULL DEFAULT 'cat-affidavits-attestations',
  ADD COLUMN IF NOT EXISTS fulfilment_method TEXT NOT NULL DEFAULT 'admin_processing',
  ADD COLUMN IF NOT EXISTS template_id TEXT,
  ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS processing_info TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS icon_name TEXT NOT NULL DEFAULT 'FileText',
  ADD COLUMN IF NOT EXISTS external_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS external_instructions TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_affidavit_services_cat_id ON affidavit_services (category_id);

ALTER TABLE affidavit_field_configs
  ADD COLUMN IF NOT EXISTS validation_rules JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'affidavit_field_configs'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%field_type%'
  LOOP
    EXECUTE format('ALTER TABLE affidavit_field_configs DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE affidavit_field_configs
  ADD CONSTRAINT chk_affidavit_field_type CHECK (
    field_type IN (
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
    )
  );

ALTER TABLE affidavit_applications
  ADD COLUMN IF NOT EXISTS category_id_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS category_name_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS fulfilment_method_snapshot TEXT NOT NULL DEFAULT 'admin_processing',
  ADD COLUMN IF NOT EXISTS fulfilment_payload JSONB,
  ADD COLUMN IF NOT EXISTS fulfilled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fulfilled_by TEXT;

DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'affidavit_applications'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE affidavit_applications DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE affidavit_applications
  ADD CONSTRAINT chk_affidavit_application_status CHECK (
    status IN (
      'Pending Payment',
      'Awaiting Payment',
      'Awaiting Submission',
      'Awaiting Processing',
      'Submitted',
      'Pending Review',
      'Under Review',
      'Processing',
      'Ready for Approval',
      'Awaiting Additional Information',
      'Correction Required',
      'Requires Correction',
      'Approved',
      'Ready for Collection',
      'Completed',
      'Rejected'
    )
  );

CREATE TABLE IF NOT EXISTS service_generated_documents (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES affidavit_applications(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL,
  document_id TEXT NOT NULL REFERENCES affidavit_documents(id) ON DELETE CASCADE,
  submitted_date_used TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_service_gen_docs_app ON service_generated_documents (application_id);
