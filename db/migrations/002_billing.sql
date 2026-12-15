-- 002_billing.sql
-- What is owed: fee structures (config), fee bills (per-student obligations), adjustments.

-- Fee structure: the termly amount per (school, term, grade level).
-- The amount lives here, not on the student. KES 2,000 for the pilot is seeded here later.
CREATE TABLE fee_structures (
  fee_structure_id BIGSERIAL PRIMARY KEY,
  school_id BIGINT NOT NULL REFERENCES schools(school_id),
  term_id BIGINT NOT NULL REFERENCES academic_terms(term_id),
  grade_level_id BIGINT NOT NULL REFERENCES grade_levels(grade_level_id),
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  version INT NOT NULL DEFAULT 1,
  description TEXT,
  created_by BIGINT REFERENCES users(user_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, term_id, grade_level_id, version)
);

-- Fee bill: the frozen obligation for one student in one term.
-- Copy of the fee_structure amount at the time the bill is created.
-- If the school later changes the fee_structure, this bill does NOT change.
CREATE TABLE fee_bills (
  fee_bill_id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(student_id),
  term_id BIGINT NOT NULL REFERENCES academic_terms(term_id),
  fee_structure_id BIGINT REFERENCES fee_structures(fee_structure_id),
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  created_by BIGINT REFERENCES users(user_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, term_id)
);

-- Fee adjustments: waivers, corrections, bursaries. Append-only.
-- A negative adjustment reduces the obligation (a waiver); positive adds.
CREATE TABLE fee_adjustments (
  adjustment_id BIGSERIAL PRIMARY KEY,
  fee_bill_id BIGINT NOT NULL REFERENCES fee_bills(fee_bill_id),
  amount_minor BIGINT NOT NULL CHECK (amount_minor <> 0),
  reason TEXT NOT NULL,
  created_by BIGINT REFERENCES users(user_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);