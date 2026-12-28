CREATE TABLE original_uploads (
  id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES accounts, session_id uuid NOT NULL REFERENCES sessions,
  operation_id uuid NOT NULL, name text NOT NULL, total_bytes bigint NOT NULL CHECK(total_bytes BETWEEN 1 AND 21474836480),
  updated_at timestamptz NOT NULL DEFAULT now(), source_id uuid REFERENCES session_sources,
  UNIQUE(owner_id,operation_id)
);
CREATE TABLE original_parts (
  upload_id uuid NOT NULL REFERENCES original_uploads ON DELETE CASCADE, ordinal integer NOT NULL,
  digest text NOT NULL, bytes integer NOT NULL, PRIMARY KEY(upload_id,ordinal)
);
CREATE TABLE original_metadata (
  source_id uuid PRIMARY KEY REFERENCES session_sources, data jsonb NOT NULL
);
CREATE TABLE match_periods (
  id uuid PRIMARY KEY,session_id uuid NOT NULL REFERENCES sessions, name text NOT NULL,
  direction text NOT NULL CHECK(direction IN ('left','right')), sequence integer NOT NULL,
  UNIQUE(session_id,sequence)
);
CREATE TABLE sideline_marks (
  id uuid PRIMARY KEY,period_id uuid NOT NULL REFERENCES match_periods,offset_ms integer NOT NULL CHECK(offset_ms>=0),
  label text NOT NULL,pressure text NOT NULL,role text NOT NULL,withdrawn boolean NOT NULL DEFAULT false
);
