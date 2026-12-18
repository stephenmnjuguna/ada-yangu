-- 006_statement_tokens.sql
-- Opaque, expiring, revocable bearer tokens for the parent statement page.
-- The raw token lives only in the SMS link; the database stores SHA-256.

CREATE TABLE statement_tokens (
  token_id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
  school_id BIGINT NOT NULL REFERENCES schools(school_id),
  token_hash TEXT NOT NULL UNIQUE,
  created_by BIGINT REFERENCES users(user_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_accessed_at TIMESTAMPTZ,
  access_count INT NOT NULL DEFAULT 0
);

CREATE INDEX idx_statement_tokens_student ON statement_tokens(student_id);
CREATE INDEX idx_statement_tokens_expires ON statement_tokens(expires_at);