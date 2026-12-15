-- 001_org.sql
-- Organizational foundation: schools, terms, grade levels, staff, students, guardians.
-- Run first. Everything else references these tables.

-- Schools: the tenant unit. One row per school.
CREATE TABLE schools (
  school_id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  paybill_shortcode TEXT,           -- the M-Pesa Paybill number (e.g. "123456")
  county TEXT,
  sub_county TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Academic terms: "Term 1 2026", "Term 2 2026", etc.
CREATE TABLE academic_terms (
  term_id BIGSERIAL PRIMARY KEY,
  school_id BIGINT NOT NULL REFERENCES schools(school_id),
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT term_dates_valid CHECK (end_date > start_date),
  UNIQUE (school_id, name)
);

-- Grade levels: ECDE, LOWER_PRIMARY, UPPER_PRIMARY, JUNIOR
-- These are global (national standard) so no school_id.
CREATE TABLE grade_levels (
  grade_level_id BIGSERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sort_order INT NOT NULL
);

-- Staff users: bursar, supervisor, admin.
-- Passwords will be added when we build authentication; for now, name+role+school.
CREATE TABLE users (
  user_id BIGSERIAL PRIMARY KEY,
  school_id BIGINT NOT NULL REFERENCES schools(school_id),
  role TEXT NOT NULL CHECK (role IN ('BURSAR', 'SUPERVISOR', 'ADMIN')),
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  password_hash TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, phone)
);

-- Students: the learners.
-- admission_no is the account reference parents type into M-Pesa.
-- It must be unique within a school.
CREATE TABLE students (
  student_id BIGSERIAL PRIMARY KEY,
  school_id BIGINT NOT NULL REFERENCES schools(school_id),
  admission_no TEXT NOT NULL,
  name TEXT NOT NULL,
  grade_level_id BIGINT REFERENCES grade_levels(grade_level_id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, admission_no)
);

-- Guardians: parents/payers. Identified by phone (the number they pay from).
CREATE TABLE guardians (
  guardian_id BIGSERIAL PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Link students to guardians (many-to-many).
CREATE TABLE student_guardians (
  student_id BIGINT NOT NULL REFERENCES students(student_id),
  guardian_id BIGINT NOT NULL REFERENCES guardians(guardian_id),
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, guardian_id)
);