-- Migration 005: Service Card Pictures (replaces blue numbered badge on customer service cards)
ALTER TABLE affidavit_services
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS image_mime TEXT,
  ADD COLUMN IF NOT EXISTS image_path TEXT,
  ADD COLUMN IF NOT EXISTS image_data TEXT;
