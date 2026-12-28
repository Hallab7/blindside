CREATE TABLE sessions (
  id uuid PRIMARY KEY,
  owner_id text NOT NULL,
  revision bigint NOT NULL CHECK (revision >= 1),
  draft jsonb NOT NULL
);

-- Lock one owner's head through commit so its change cursor follows commit order.
CREATE TABLE change_heads (
  owner_id text PRIMARY KEY,
  last_cursor bigint NOT NULL DEFAULT 0
);

CREATE TABLE session_changes (
  owner_id text NOT NULL REFERENCES change_heads,
  cursor bigint NOT NULL,
  session_id uuid NOT NULL REFERENCES sessions,
  revision bigint NOT NULL,
  PRIMARY KEY (owner_id, cursor)
);

CREATE TABLE session_create_receipts (
  owner_id text NOT NULL,
  operation_id text NOT NULL,
  command jsonb NOT NULL,
  receipt jsonb NOT NULL,
  PRIMARY KEY (owner_id, operation_id)
);
