CREATE TABLE session_edit_receipts (
  owner_id text NOT NULL,
  operation_id text NOT NULL,
  session_id uuid NOT NULL REFERENCES sessions,
  command jsonb NOT NULL,
  receipt jsonb NOT NULL,
  PRIMARY KEY(owner_id, operation_id)
);
CREATE TABLE session_sources (
  id uuid PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions,
  owner_id text NOT NULL,
  operation_id text NOT NULL,
  digest text NOT NULL,
  content_type text NOT NULL,
  byte_count bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, operation_id)
);
