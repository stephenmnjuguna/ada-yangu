-- 004_constraints.sql
-- Integrity enforcement that cannot be written inline in CREATE TABLE.

-- 1. Append-only on ledger_entries. Never UPDATE, never DELETE.
CREATE OR REPLACE FUNCTION ledger_entries_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is append-only: % is not permitted', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ledger_entries_no_update ON ledger_entries;
CREATE TRIGGER ledger_entries_no_update
  BEFORE UPDATE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_entries_immutable();

DROP TRIGGER IF EXISTS ledger_entries_no_delete ON ledger_entries;
CREATE TRIGGER ledger_entries_no_delete
  BEFORE DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_entries_immutable();

-- 2. At most one reversal per original entry.
-- A partial unique index: only rows with reverses_entry_id set are indexed.
CREATE UNIQUE INDEX one_reversal_per_original
  ON ledger_entries (reverses_entry_id)
  WHERE reverses_entry_id IS NOT NULL;

-- 3. Reversal validation:
--    - must reference an existing original
--    - amount must equal negative of original
--    - original must not itself be a REVERSAL (no double reversals)
CREATE OR REPLACE FUNCTION validate_reversal() RETURNS trigger AS $$
DECLARE
  original_amount BIGINT;
  original_type TEXT;
BEGIN
  IF NEW.entry_type = 'REVERSAL' THEN
    SELECT amount_minor, entry_type INTO original_amount, original_type
    FROM ledger_entries WHERE entry_id = NEW.reverses_entry_id;

    IF original_amount IS NULL THEN
      RAISE EXCEPTION 'reversal references non-existent original %', NEW.reverses_entry_id;
    END IF;

    IF original_type = 'REVERSAL' THEN
      RAISE EXCEPTION 'a reversal cannot itself be reversed';
    END IF;

    IF NEW.amount_minor <> -original_amount THEN
      RAISE EXCEPTION 'reversal amount % must equal negative of original %',
        NEW.amount_minor, original_amount;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ledger_validate_reversal ON ledger_entries;
CREATE TRIGGER ledger_validate_reversal
  BEFORE INSERT ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION validate_reversal();

-- 4. Allocation sum must not exceed the payment amount.
-- Cross-row check: SUM(amount_minor) for a payment ≤ incoming_payments.amount_minor.
CREATE OR REPLACE FUNCTION validate_allocation_sum() RETURNS trigger AS $$
DECLARE
  payment_amount BIGINT;
  allocated_total BIGINT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  SELECT amount_minor INTO payment_amount
  FROM incoming_payments WHERE payment_id = NEW.payment_id;

  SELECT COALESCE(SUM(amount_minor), 0) INTO allocated_total
  FROM payment_allocations
  WHERE payment_id = NEW.payment_id
    AND allocation_id <> COALESCE(NEW.allocation_id, 0);

  IF allocated_total + NEW.amount_minor > payment_amount THEN
    RAISE EXCEPTION 'allocations % exceed payment amount %',
      allocated_total + NEW.amount_minor, payment_amount;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS payment_allocations_sum_check ON payment_allocations;
CREATE TRIGGER payment_allocations_sum_check
  BEFORE INSERT OR UPDATE ON payment_allocations
  FOR EACH ROW EXECUTE FUNCTION validate_allocation_sum();

-- 5. Keep incoming_payments.allocation_status in sync with allocations.
CREATE OR REPLACE FUNCTION update_allocation_status() RETURNS trigger AS $$
DECLARE
  target_payment_id BIGINT;
  payment_amount BIGINT;
  allocated_total BIGINT;
  new_status TEXT;
BEGIN
  target_payment_id := COALESCE(NEW.payment_id, OLD.payment_id);

  SELECT amount_minor INTO payment_amount
  FROM incoming_payments WHERE payment_id = target_payment_id;

  SELECT COALESCE(SUM(amount_minor), 0) INTO allocated_total
  FROM payment_allocations WHERE payment_id = target_payment_id;

  IF allocated_total = 0 THEN
    new_status := 'UNALLOCATED';
  ELSIF allocated_total < payment_amount THEN
    new_status := 'PARTIALLY_ALLOCATED';
  ELSE
    new_status := 'FULLY_ALLOCATED';
  END IF;

  UPDATE incoming_payments
  SET allocation_status = new_status
  WHERE payment_id = target_payment_id;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS payment_allocations_status_sync ON payment_allocations;
CREATE TRIGGER payment_allocations_status_sync
  AFTER INSERT OR UPDATE OR DELETE ON payment_allocations
  FOR EACH ROW EXECUTE FUNCTION update_allocation_status();

-- 6. Indexes for common queries.
CREATE INDEX idx_incoming_payments_status ON incoming_payments(school_id, allocation_status);
CREATE INDEX idx_incoming_payments_matching ON incoming_payments(school_id, matching_status);
CREATE INDEX idx_ledger_entries_student ON ledger_entries(school_id, student_id, entry_type);
CREATE INDEX idx_payment_allocations_student ON payment_allocations(student_id);
CREATE INDEX idx_payment_allocations_payment ON payment_allocations(payment_id);