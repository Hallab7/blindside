CREATE TABLE library_views (
  owner_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE, id uuid PRIMARY KEY,
  name text NOT NULL, filters jsonb NOT NULL
);
CREATE TABLE practice_playlists (
  owner_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,id uuid PRIMARY KEY,
  name text NOT NULL,lessons uuid[] NOT NULL,updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE source_preparations (
  owner_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,source_id uuid NOT NULL,mark_id uuid REFERENCES sideline_marks ON DELETE CASCADE,
  id uuid PRIMARY KEY, start_ms integer NOT NULL, end_ms integer NOT NULL,source_revision text NOT NULL,rejected boolean NOT NULL DEFAULT false,
  UNIQUE(owner_id,source_id,mark_id,source_revision)
);
