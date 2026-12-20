-- Add private admin-only Tax ID storage column on affidavit_applications (never exposed to customers)
ALTER TABLE affidavit_applications
  ADD COLUMN IF NOT EXISTS admin_tax_id TEXT NOT NULL DEFAULT '';
