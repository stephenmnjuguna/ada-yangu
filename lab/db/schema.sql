DROP TABLE IF EXISTS entries;

CREATE TABLE entries (
  id            BIGSERIAL PRIMARY KEY,
  account_id    BIGINT    NOT NULL,
  amount_minor  BIGINT    NOT NULL CHECK (amount_minor <> 0),
  kind          TEXT      NOT NULL CHECK (kind IN ('DEPOSIT','REVERSAL')),
  external_ref  TEXT      UNIQUE,
  reverses_id   BIGINT    REFERENCES entries(id),
  reason        TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT deposit_positive CHECK (
    (kind = 'DEPOSIT'  AND amount_minor > 0) OR
    (kind = 'REVERSAL' AND amount_minor < 0)
  ),
  CONSTRAINT reversal_has_original CHECK (
    (kind = 'REVERSAL' AND reverses_id IS NOT NULL) OR
    (kind = 'DEPOSIT'  AND reverses_id IS NULL)
  )
);

CREATE UNIQUE INDEX one_reversal_per_original
  ON entries (reverses_id)
  WHERE reverses_id IS NOT NULL;

CREATE OR REPLACE FUNCTION entries_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'entries is append-only: % is not permitted', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS entries_no_update ON entries;
CREATE TRIGGER entries_no_update
  BEFORE UPDATE ON entries
  FOR EACH ROW EXECUTE FUNCTION entries_immutable();

DROP TRIGGER IF EXISTS entries_no_delete ON entries;
CREATE TRIGGER entries_no_delete
  BEFORE DELETE ON entries
  FOR EACH ROW EXECUTE FUNCTION entries_immutable();
