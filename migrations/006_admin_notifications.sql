-- Migration 006: Persistent Admin Email & Android Phone Alarm Notification Engine

CREATE TABLE IF NOT EXISTS admin_notification_config (
  key VARCHAR(64) PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admin_push_subscriptions (
  id VARCHAR(120) PRIMARY KEY,
  channel VARCHAR(32) NOT NULL DEFAULT 'web_push', -- 'web_push' | 'fcm'
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT,
  auth TEXT,
  fcm_token TEXT,
  device_label VARCHAR(160) DEFAULT 'Admin Device',
  user_agent TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_admin_push_subs_active
  ON admin_push_subscriptions(is_active, channel);

CREATE TABLE IF NOT EXISTS admin_notification_dispatches (
  id VARCHAR(120) PRIMARY KEY,
  dedupe_key VARCHAR(220) NOT NULL UNIQUE,
  event_type VARCHAR(48) NOT NULL, -- 'new_application' | 'enquiry' | 'contact' | 'status_update' | 'test'
  reference_number VARCHAR(120) NOT NULL,
  service_title VARCHAR(255) NOT NULL,
  category_name VARCHAR(160),
  applicant_name VARCHAR(200) NOT NULL,
  applicant_phone VARCHAR(64),
  applicant_email VARCHAR(200),
  summary_message TEXT,
  admin_url TEXT,
  email_status VARCHAR(32) NOT NULL DEFAULT 'pending', -- 'pending' | 'sent' | 'logged' | 'failed' | 'skipped'
  email_provider VARCHAR(48),
  email_recipient VARCHAR(200),
  email_error TEXT,
  push_status VARCHAR(32) NOT NULL DEFAULT 'pending', -- 'pending' | 'sent' | 'logged' | 'failed' | 'skipped'
  push_delivered_count INTEGER NOT NULL DEFAULT 0,
  push_failed_count INTEGER NOT NULL DEFAULT 0,
  push_error TEXT,
  fcm_status VARCHAR(32) NOT NULL DEFAULT 'skipped',
  ntfy_status VARCHAR(32) NOT NULL DEFAULT 'skipped',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  next_retry_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  sent_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_admin_notif_dispatches_retry
  ON admin_notification_dispatches(next_retry_at)
  WHERE email_status = 'failed' OR push_status = 'failed';
