-- Universal Manual Processing & Digital Delivery Engine Migration (PostgreSQL)
-- Non-destructive extension: adds configurable delivery_fields on services, persistent file_bytes on documents,
-- manual processing statuses on applications, and manual_deliveries audit/revision table.

ALTER TABLE affidavit_services
  ADD COLUMN IF NOT EXISTS delivery_fields JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE affidavit_documents
  ADD COLUMN IF NOT EXISTS file_bytes BYTEA;

ALTER TABLE affidavit_applications
  ADD COLUMN IF NOT EXISTS active_manual_delivery_id TEXT;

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

CREATE TABLE IF NOT EXISTS manual_deliveries (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES affidavit_applications(id) ON DELETE CASCADE,
  service_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  delivery_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  delivery_fields_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  instructions TEXT NOT NULL DEFAULT '',
  admin_note TEXT NOT NULL DEFAULT '',
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by TEXT,
  approved_by_name TEXT,
  approved_at TIMESTAMPTZ,
  pdf_document_id TEXT REFERENCES affidavit_documents(id) ON DELETE SET NULL,
  email_status TEXT NOT NULL DEFAULT 'not_sent',
  email_recipient TEXT,
  email_sent_at TIMESTAMPTZ,
  email_error TEXT,
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE manual_deliveries
  ADD COLUMN IF NOT EXISTS instructions TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_manual_deliveries_app ON manual_deliveries (application_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_manual_deliveries_user ON manual_deliveries (user_id, is_approved);

-- Allow application_audit_logs to log events for both Attestation Applications and Universal Service / Affidavit Applications
DO $$
DECLARE
  fk RECORD;
BEGIN
  IF to_regclass('public.application_audit_logs') IS NOT NULL THEN
    FOR fk IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'application_audit_logs'::regclass
        AND contype = 'f'
    LOOP
      EXECUTE format('ALTER TABLE application_audit_logs DROP CONSTRAINT IF EXISTS %I', fk.conname);
    END LOOP;
  END IF;
END $$;

