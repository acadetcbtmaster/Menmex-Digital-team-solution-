-- Parent/Guardian Attestation Letter Module Migration
-- Non-destructive migration: preserves all existing tables and data.

CREATE TABLE IF NOT EXISTS user_profiles (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone_number TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  email_verification_token TEXT,
  profile_photo_url TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_email ON user_profiles (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_user_profiles_role ON user_profiles (role);

CREATE TABLE IF NOT EXISTS document_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  icon_name TEXT NOT NULL DEFAULT 'FileCheck2',
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category_id TEXT DEFAULT 'cat-affidavits-attestations',
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  requirements JSONB NOT NULL DEFAULT '[]'::jsonb,
  processing_info TEXT NOT NULL,
  estimated_minutes INTEGER NOT NULL DEFAULT 5 CHECK (estimated_minutes >= 1),
  fee_ngn INTEGER NOT NULL DEFAULT 5000 CHECK (fee_ngn >= 0),
  currency TEXT NOT NULL DEFAULT 'NGN',
  icon_name TEXT NOT NULL DEFAULT 'FileText',
  availability_status TEXT NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'coming_soon', 'unavailable')),
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE services ADD COLUMN IF NOT EXISTS category_id TEXT DEFAULT 'cat-affidavits-attestations';
ALTER TABLE services ADD COLUMN IF NOT EXISTS icon_name TEXT NOT NULL DEFAULT 'FileText';
ALTER TABLE services ADD COLUMN IF NOT EXISTS availability_status TEXT NOT NULL DEFAULT 'available';
ALTER TABLE services ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS service_payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE RESTRICT,
  service_id TEXT NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  reference TEXT NOT NULL UNIQUE,
  gateway TEXT NOT NULL DEFAULT 'paystack',
  amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
  amount_ngn INTEGER NOT NULL CHECK (amount_ngn > 0),
  currency TEXT NOT NULL DEFAULT 'NGN',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'failed')),
  gateway_response JSONB,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_service_payments_user_id ON service_payments (user_id);
CREATE INDEX IF NOT EXISTS idx_service_payments_status ON service_payments (status);
CREATE INDEX IF NOT EXISTS idx_service_payments_reference ON service_payments (reference);

CREATE TABLE IF NOT EXISTS attestation_applications (
  id TEXT PRIMARY KEY,
  reference_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE RESTRICT,
  service_id TEXT NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  payment_id TEXT NOT NULL UNIQUE REFERENCES service_payments(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'Payment Confirmed' CHECK (
    status IN (
      'Awaiting Payment',
      'Payment Confirmed',
      'Form Incomplete',
      'Submitted',
      'Processing',
      'Under Review',
      'Correction Required',
      'Approved',
      'Document Ready',
      'Rejected'
    )
  ),
  institution_name TEXT NOT NULL DEFAULT '',
  recipient_designation TEXT NOT NULL DEFAULT '',
  institution_address TEXT NOT NULL DEFAULT '',
  institution_city TEXT NOT NULL DEFAULT '',
  institution_state TEXT NOT NULL DEFAULT '',
  student_full_name TEXT NOT NULL DEFAULT '',
  registration_number TEXT NOT NULL DEFAULT '',
  parent_full_name TEXT NOT NULL DEFAULT '',
  relationship_type TEXT NOT NULL DEFAULT 'Biological Father' CHECK (
    relationship_type IN ('Biological Father', 'Biological Mother', 'Guardian')
  ),
  parent_phone TEXT NOT NULL DEFAULT '',
  parent_address TEXT NOT NULL DEFAULT '',
  declaration_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  validation_report JSONB,
  correction_note TEXT,
  rejection_reason TEXT,
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_attestation_apps_user_id ON attestation_applications (user_id);
CREATE INDEX IF NOT EXISTS idx_attestation_apps_status ON attestation_applications (status);
CREATE INDEX IF NOT EXISTS idx_attestation_apps_ref ON attestation_applications (reference_number);
CREATE INDEX IF NOT EXISTS idx_attestation_apps_student_name ON attestation_applications (LOWER(student_full_name));

CREATE TABLE IF NOT EXISTS attestation_templates (
  id TEXT PRIMARY KEY,
  template_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  banner_top_text TEXT NOT NULL,
  banner_second_text TEXT NOT NULL,
  paragraph_one TEXT NOT NULL,
  paragraph_two TEXT NOT NULL,
  paragraph_three TEXT NOT NULL,
  closing_text TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS application_reviews (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES attestation_applications(id) ON DELETE CASCADE,
  reviewer_id TEXT NOT NULL,
  reviewer_name TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('approved', 'correction_requested', 'rejected')),
  reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_application_reviews_app_id ON application_reviews (application_id);

CREATE TABLE IF NOT EXISTS generated_documents (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES attestation_applications(id) ON DELETE CASCADE,
  document_reference TEXT NOT NULL UNIQUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  pdf_base64 TEXT NOT NULL,
  sha256_checksum TEXT NOT NULL,
  generated_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (application_id, version)
);

CREATE INDEX IF NOT EXISTS idx_generated_documents_app_id ON generated_documents (application_id);

CREATE TABLE IF NOT EXISTS application_audit_logs (
  id TEXT PRIMARY KEY,
  application_id TEXT REFERENCES attestation_applications(id) ON DELETE SET NULL,
  user_id TEXT,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_app_id ON application_audit_logs (application_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON application_audit_logs (created_at DESC);
