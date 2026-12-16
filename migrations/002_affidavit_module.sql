-- Affidavit Services Module Migration (PostgreSQL)
-- Non-destructive extension linked cleanly to existing user_profiles(id).

CREATE TABLE IF NOT EXISTS affidavit_customer_profiles (
  user_id TEXT PRIMARY KEY REFERENCES user_profiles(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL DEFAULT '',
  middle_name TEXT NOT NULL DEFAULT '',
  surname TEXT NOT NULL DEFAULT '',
  date_of_birth TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT '',
  marital_status TEXT NOT NULL DEFAULT '',
  occupation TEXT NOT NULL DEFAULT '',
  phone_number TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  residential_address TEXT NOT NULL DEFAULT '',
  nationality TEXT NOT NULL DEFAULT 'Nigerian',
  state_of_origin TEXT NOT NULL DEFAULT '',
  lga TEXT NOT NULL DEFAULT '',
  town_of_origin TEXT NOT NULL DEFAULT '',
  id_type TEXT NOT NULL DEFAULT 'NIN',
  id_number TEXT NOT NULL DEFAULT '',
  passport_photo_doc_id TEXT,
  signature_doc_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS affidavit_services (
  id TEXT PRIMARY KEY,
  number_order INTEGER NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  instructions TEXT NOT NULL,
  category_group TEXT NOT NULL DEFAULT 'General & Personal',
  required_customer_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_document_types JSONB NOT NULL DEFAULT '[]'::jsonb,
  requires_passport_photo BOOLEAN NOT NULL DEFAULT FALSE,
  requires_signature BOOLEAN NOT NULL DEFAULT FALSE,
  fee_ngn INTEGER NOT NULL DEFAULT 0 CHECK (fee_ngn >= 0),
  payment_required BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_affidavit_services_order ON affidavit_services (number_order);
CREATE INDEX IF NOT EXISTS idx_affidavit_services_active ON affidavit_services (is_active);

CREATE TABLE IF NOT EXISTS affidavit_field_configs (
  id TEXT PRIMARY KEY,
  affidavit_service_id TEXT NOT NULL REFERENCES affidavit_services(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  label TEXT NOT NULL,
  field_type TEXT NOT NULL CHECK (field_type IN ('text', 'textarea', 'date', 'select', 'tel', 'number')),
  placeholder TEXT DEFAULT '',
  help_text TEXT DEFAULT '',
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 1,
  UNIQUE (affidavit_service_id, field_key)
);

CREATE INDEX IF NOT EXISTS idx_affidavit_fields_service ON affidavit_field_configs (affidavit_service_id, sort_order);

CREATE TABLE IF NOT EXISTS affidavit_applications (
  id TEXT PRIMARY KEY,
  reference_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE RESTRICT,
  affidavit_service_id TEXT NOT NULL REFERENCES affidavit_services(id) ON DELETE RESTRICT,
  affidavit_title_snapshot TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Review' CHECK (
    status IN (
      'Pending Review',
      'Under Review',
      'Correction Required',
      'Awaiting Payment',
      'Processing',
      'Ready for Collection',
      'Completed',
      'Rejected'
    )
  ),
  customer_info_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  declaration_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  admin_notes TEXT NOT NULL DEFAULT '',
  correction_note TEXT,
  rejection_reason TEXT,
  final_document_id TEXT,
  payment_id TEXT,
  payment_reference TEXT,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE affidavit_applications ADD COLUMN IF NOT EXISTS payment_id TEXT;
ALTER TABLE affidavit_applications ADD COLUMN IF NOT EXISTS payment_reference TEXT;

CREATE INDEX IF NOT EXISTS idx_affidavit_apps_user ON affidavit_applications (user_id);
CREATE INDEX IF NOT EXISTS idx_affidavit_apps_service ON affidavit_applications (affidavit_service_id);
CREATE INDEX IF NOT EXISTS idx_affidavit_apps_status ON affidavit_applications (status);
CREATE INDEX IF NOT EXISTS idx_affidavit_apps_ref ON affidavit_applications (reference_number);

CREATE TABLE IF NOT EXISTS affidavit_payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  affidavit_service_id TEXT NOT NULL REFERENCES affidavit_services(id) ON DELETE CASCADE,
  reference TEXT NOT NULL UNIQUE,
  gateway TEXT NOT NULL DEFAULT 'paystack',
  amount_kobo INTEGER NOT NULL CHECK (amount_kobo >= 0),
  amount_ngn INTEGER NOT NULL CHECK (amount_ngn >= 0),
  currency TEXT NOT NULL DEFAULT 'NGN',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'failed')),
  application_id TEXT REFERENCES affidavit_applications(id) ON DELETE SET NULL,
  gateway_response JSONB,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_affidavit_payments_user ON affidavit_payments (user_id);
CREATE INDEX IF NOT EXISTS idx_affidavit_payments_service ON affidavit_payments (affidavit_service_id);
CREATE INDEX IF NOT EXISTS idx_affidavit_payments_ref ON affidavit_payments (reference);

CREATE TABLE IF NOT EXISTS affidavit_application_answers (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES affidavit_applications(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  field_label TEXT NOT NULL,
  field_value TEXT NOT NULL DEFAULT '',
  UNIQUE (application_id, field_key)
);

CREATE INDEX IF NOT EXISTS idx_affidavit_answers_app ON affidavit_application_answers (application_id);

CREATE TABLE IF NOT EXISTS affidavit_documents (
  id TEXT PRIMARY KEY,
  application_id TEXT REFERENCES affidavit_applications(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  document_category TEXT NOT NULL,
  original_file_name TEXT NOT NULL,
  stored_relative_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL CHECK (file_size > 0),
  sha256_checksum TEXT NOT NULL,
  uploaded_by_role TEXT NOT NULL DEFAULT 'student' CHECK (uploaded_by_role IN ('student', 'admin')),
  is_final_processed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_affidavit_docs_app ON affidavit_documents (application_id);
CREATE INDEX IF NOT EXISTS idx_affidavit_docs_user ON affidavit_documents (user_id);

CREATE TABLE IF NOT EXISTS affidavit_status_history (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES affidavit_applications(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  changed_by_id TEXT NOT NULL,
  changed_by_name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_affidavit_history_app ON affidavit_status_history (application_id, created_at DESC);
