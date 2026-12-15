-- 003_ledger.sql
-- The four-layer financial ledger. This is the heart of AdaYangu.

-- LAYER 1: provider_events
-- Raw M-Pesa callbacks as they arrive. Immutable inbox.
-- Dedup key ensures a retried callback doesn't create a second row.
CREATE TABLE provider_events (
  event_id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,                  -- 'MPESA'
  external_event_id TEXT NOT NULL,         -- the callback's own ID
  business_short_code TEXT NOT NULL,       -- which Paybill received it
  payload_hash TEXT NOT NULL,              -- SHA-256 of the raw payload
  raw_payload JSONB NOT NULL,              -- original callback (restricted access)
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processing_outcome TEXT NOT NULL DEFAULT 'PENDING',
  processed_at TIMESTAMPTZ,
  CONSTRAINT provider_events_unique UNIQUE (provider, external_event_id)
);

-- LAYER 2: incoming_payments
-- The normalised M-Pesa transaction. ONE ROW per actual payment.
-- THREE INDEPENDENT state dimensions:
--   provider_status   — did Safaricom confirm the money?
--   matching_status   — which learner?
--   allocation_status — how much to which fee obligation?
CREATE TABLE incoming_payments (
  payment_id BIGSERIAL PRIMARY KEY,
  school_id BIGINT NOT NULL REFERENCES schools(school_id),
  provider TEXT NOT NULL DEFAULT 'MPESA',
  business_short_code TEXT NOT NULL,
  external_ref TEXT NOT NULL,              -- the M-Pesa receipt code (e.g. QK47XYZ123)
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  payer_phone TEXT,
  account_reference TEXT,                  -- what the parent typed (ideally admission_no)
  provider_status TEXT NOT NULL DEFAULT 'RECEIVED'
    CHECK (provider_status IN ('RECEIVED','VERIFIED','RECONCILIATION_REQUIRED','PROVIDER_REVERSED')),
  matching_status TEXT NOT NULL DEFAULT 'UNMATCHED'
    CHECK (matching_status IN ('UNMATCHED','SUGGESTED','MATCHED','FLAGGED')),
  allocation_status TEXT NOT NULL DEFAULT 'UNALLOCATED'
    CHECK (allocation_status IN ('UNALLOCATED','PARTIALLY_ALLOCATED','FULLY_ALLOCATED')),
  matched_student_id BIGINT REFERENCES students(student_id),   -- hint only; allocations are source of truth
  raw_event_id BIGINT REFERENCES provider_events(event_id),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_by BIGINT REFERENCES users(user_id),
  reviewed_at TIMESTAMPTZ,
  CONSTRAINT incoming_payments_idem UNIQUE (provider, business_short_code, external_ref)
);

-- LAYER 3: payment_allocations
-- How much of a payment goes to which learner's fee account.
-- Enables split payments (one payment, two siblings) and partial allocations.
CREATE TABLE payment_allocations (
  allocation_id BIGSERIAL PRIMARY KEY,
  payment_id BIGINT NOT NULL REFERENCES incoming_payments(payment_id),
  student_id BIGINT NOT NULL REFERENCES students(student_id),
  fee_bill_id BIGINT REFERENCES fee_bills(fee_bill_id),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  allocated_by BIGINT REFERENCES users(user_id),
  allocated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT
);

-- LAYER 4: ledger_entries
-- Immutable accounting history. The source of truth for "what happened financially."
CREATE TABLE ledger_entries (
  entry_id BIGSERIAL PRIMARY KEY,
  school_id BIGINT NOT NULL REFERENCES schools(school_id),
  student_id BIGINT NOT NULL REFERENCES students(student_id),
  entry_type TEXT NOT NULL CHECK (entry_type IN
    ('DEPOSIT','REVERSAL','ADJUSTMENT','CARRY_FORWARD')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor <> 0),
  payment_allocation_id BIGINT REFERENCES payment_allocations(allocation_id),
  reverses_entry_id BIGINT REFERENCES ledger_entries(entry_id),
  created_by BIGINT REFERENCES users(user_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT,
  CONSTRAINT ledger_sign_check CHECK (
    (entry_type = 'DEPOSIT' AND amount_minor > 0) OR
    (entry_type = 'REVERSAL') OR
    (entry_type IN ('ADJUSTMENT','CARRY_FORWARD'))
  )
);