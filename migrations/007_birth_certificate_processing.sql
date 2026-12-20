-- 007_birth_certificate_processing.sql
-- Non-destructive upgrade adding optional_customer_fields support to Universal Service Builder
-- so services (like Birth Certificate Processing) can include reusable profile fields as optional.

ALTER TABLE affidavit_services
  ADD COLUMN IF NOT EXISTS optional_customer_fields JSONB NOT NULL DEFAULT '[]'::jsonb;
