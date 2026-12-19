-- 007_sms_outbox.sql
-- SMS sending is decoupled from the request that triggers it — a payment
-- confirmation should never fail just because the SMS provider is down.
-- The outbox is a durable queue: rows survive restarts and are retried.

CREATE TABLE sms_outbox (
  outbox_id BIGSERIAL PRIMARY KEY,
  phone TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) <= 160),
  template_name TEXT NOT NULL,
  context_json JSONB,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','SENT','FAILED','SKIPPED')),
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  provider_message_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_attempt_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ
);

CREATE INDEX idx_sms_outbox_status ON sms_outbox(status, created_at);